import { NextResponse } from "next/server";

import { contactRateLimiter } from "@/lib/contact/rate-limit";
import {
  extractClientIp,
  formatSubmissionDate,
  generateReferenceId,
  isAllowedOrigin,
} from "@/lib/contact/security";
import { CONTACT_LIMITS, type ContactApiResponse } from "@/lib/contact/types";
import { parseAndValidateContactPayload } from "@/lib/contact/validation";
import { BRAND_CONFIG, getEmailRuntimeConfig } from "@/lib/email/config";
import {
  AppError,
  ForbiddenOriginError,
  PayloadTooLargeError,
  RateLimitError,
  UnsupportedMediaTypeError,
  ValidationError,
} from "@/lib/email/errors";
import { sendContactEmails } from "@/lib/email/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_CROSS_ORIGIN_DOMAINS = ["fidelesarl.com", "fidele.sn"];

function jsonResponse(
  body: ContactApiResponse,
  status: number,
  extraHeaders?: Record<string, string>
): NextResponse<ContactApiResponse> {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      ...extraHeaders,
    },
  });
}

async function extractRequestPayload(
  request: Request
): Promise<{ fields: Record<string, unknown>; file?: unknown }> {
  const contentType = (request.headers.get("content-type") ?? "").toLowerCase();
  const contentLengthHeader = request.headers.get("content-length");
  const declaredLength = contentLengthHeader ? Number(contentLengthHeader) : NaN;

  if (contentType.includes("application/json")) {
    if (Number.isFinite(declaredLength) && declaredLength > CONTACT_LIMITS.MAX_JSON_BODY_BYTES) {
      throw new PayloadTooLargeError("La taille de votre demande dépasse la limite autorisée.");
    }

    const rawText = await request.text();
    if (Buffer.byteLength(rawText, "utf8") > CONTACT_LIMITS.MAX_JSON_BODY_BYTES) {
      throw new PayloadTooLargeError("La taille de votre demande dépasse la limite autorisée.");
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new ValidationError("Les données envoyées ne sont pas au format JSON valide.");
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new ValidationError("Format de données invalide.");
    }

    return { fields: parsed as Record<string, unknown> };
  }

  if (contentType.includes("multipart/form-data")) {
    if (
      Number.isFinite(declaredLength) &&
      declaredLength > CONTACT_LIMITS.MAX_MULTIPART_BODY_BYTES
    ) {
      throw new PayloadTooLargeError(
        "La taille totale du formulaire (avec pièce jointe) dépasse la limite autorisée."
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      throw new ValidationError("Impossible de lire les données du formulaire.");
    }

    const fields: Record<string, unknown> = {};
    let file: unknown;

    for (const [key, value] of formData.entries()) {
      if (key === "cv" && value instanceof File) {
        file = value;
      } else if (typeof value === "string") {
        fields[key] = value;
      }
    }

    return { fields, file };
  }

  throw new UnsupportedMediaTypeError();
}

export async function POST(request: Request): Promise<NextResponse<ContactApiResponse>> {
  const submittedAt = new Date();
  const referenceId = generateReferenceId(submittedAt);
  const clientIp = extractClientIp(request.headers);

  try {
    // 1. CSRF / Origin check
    if (!isAllowedOrigin(request.headers, ALLOWED_CROSS_ORIGIN_DOMAINS)) {
      throw new ForbiddenOriginError();
    }

    // 2. Rate limiting per client IP (5 requests per 10 minutes)
    const rateLimit = contactRateLimiter.check(`contact:${clientIp}`, {
      maxRequests: 5,
      windowMs: 10 * 60 * 1000,
    });

    if (!rateLimit.allowed) {
      throw new RateLimitError(rateLimit.retryAfterSeconds);
    }

    // 3. Parse request body safely
    const { fields, file } = await extractRequestPayload(request);

    // 4. Validate fields + anti-spam signals + optional CV attachment
    const parsed = await parseAndValidateContactPayload(fields, file);

    if (parsed.isSpamBot) {
      console.warn(
        JSON.stringify({
          event: "contact_spam_blocked",
          referenceId,
          reason: parsed.spamReason ?? "unknown",
          clientIp,
        })
      );
      // Silent success response prevents bots from adapting
      return jsonResponse(
        {
          ok: true,
          status: "sent",
          referenceId,
          delivery: { client: true, admin: true },
          message: "Merci, votre message a bien été reçu.",
        },
        200
      );
    }

    if (!parsed.submission) {
      throw new ValidationError("Données du formulaire manquantes.");
    }

    // 5. Load & verify Resend server configuration (never exposes secrets)
    const config = getEmailRuntimeConfig();

    // 6. Send client confirmation & admin notification independently
    const dispatch = await sendContactEmails({
      submission: parsed.submission,
      metadata: {
        referenceId,
        submittedAt,
        submittedAtFormatted: formatSubmissionDate(submittedAt),
        clientIp,
      },
      config,
      attachment: parsed.attachment,
    });

    const delivery = {
      client: dispatch.clientEmail.status === "sent",
      admin: dispatch.adminEmail.status === "sent",
    };

    if (dispatch.overallStatus === "sent") {
      const successMessage =
        parsed.submission.mode === "general"
          ? `Merci ${parsed.submission.name}. Votre demande a bien été transmise et un e-mail de confirmation vient de vous être envoyé. Notre équipe vous répondra sous 24h ouvrées.`
          : parsed.submission.mode === "partnership"
            ? `Merci ${parsed.submission.name}. Votre proposition de partenariat pour ${parsed.submission.company} a bien été transmise et une confirmation vient de vous être envoyée.`
            : `Merci ${parsed.submission.name}. Votre candidature pour ${parsed.submission.position} (avec CV joint) a bien été transmise à notre équipe RH et une confirmation vient de vous être envoyée.`;

      return jsonResponse(
        {
          ok: true,
          status: "sent",
          referenceId,
          delivery,
          message: successMessage,
        },
        200
      );
    }

    if (dispatch.overallStatus === "partial_failure") {
      console.error(
        JSON.stringify({
          event: "contact_partial_delivery_failure",
          referenceId,
          mode: parsed.submission.mode,
          delivery,
          clientErrorCode:
            dispatch.clientEmail.status === "failed" ? dispatch.clientEmail.errorCode : undefined,
          adminErrorCode:
            dispatch.adminEmail.status === "failed" ? dispatch.adminEmail.errorCode : undefined,
        })
      );

      const partialMessage = delivery.admin
        ? `Votre demande a bien été transmise à notre équipe (réf. ${referenceId}), mais l'e-mail de confirmation automatique n'a pas pu être envoyé à votre adresse. Vérifiez votre adresse e-mail ou contactez-nous si besoin au ${BRAND_CONFIG.phone}.`
        : `Un e-mail de confirmation vous a été envoyé, mais la notification destinée à notre équipe n'a pas pu être délivrée pour le moment. Merci de réessayer ou de nous contacter directement au ${BRAND_CONFIG.phone} / ${BRAND_CONFIG.publicEmail} (réf. ${referenceId}).`;

      return jsonResponse(
        {
          ok: false,
          status: "partial_failure",
          referenceId,
          delivery,
          message: partialMessage,
        },
        207
      );
    }

    console.error(
      JSON.stringify({
        event: "contact_total_delivery_failure",
        referenceId,
        mode: parsed.submission.mode,
        clientErrorCode:
          dispatch.clientEmail.status === "failed" ? dispatch.clientEmail.errorCode : undefined,
        adminErrorCode:
          dispatch.adminEmail.status === "failed" ? dispatch.adminEmail.errorCode : undefined,
      })
    );

    return jsonResponse(
      {
        ok: false,
        status: "failed",
        referenceId,
        delivery,
        message: `L'envoi de votre demande a échoué suite à une erreur momentanée. Vos informations ont été conservées : merci de réessayer ou de nous contacter au ${BRAND_CONFIG.phone} / ${BRAND_CONFIG.publicEmail}.`,
      },
      502
    );
  } catch (error) {
    if (error instanceof AppError) {
      console.warn(
        JSON.stringify({
          event: "contact_request_rejected",
          referenceId,
          statusCode: error.statusCode,
          errorName: error.name,
          detail: error.logDetail,
        })
      );

      const extraHeaders =
        error instanceof RateLimitError
          ? { "Retry-After": String(error.retryAfterSeconds) }
          : undefined;

      return jsonResponse(
        {
          ok: false,
          status: error.apiStatus,
          referenceId,
          message: error.userMessage,
          ...(error instanceof ValidationError && Object.keys(error.fieldErrors).length > 0
            ? { fieldErrors: error.fieldErrors }
            : {}),
        },
        error.statusCode,
        extraHeaders
      );
    }

    console.error(
      JSON.stringify({
        event: "contact_unexpected_error",
        referenceId,
        errorName: error instanceof Error ? error.name : "UnknownError",
        errorMessage:
          error instanceof Error
            ? error.message.replace(/re_[A-Za-z0-9_-]+/g, "[REDACTED_KEY]").slice(0, 300)
            : "Unexpected server error",
      })
    );

    return jsonResponse(
      {
        ok: false,
        status: "failed",
        referenceId,
        message: `Une erreur inattendue est survenue. Merci de réessayer ou de nous contacter directement au ${BRAND_CONFIG.phone} / ${BRAND_CONFIG.publicEmail}.`,
      },
      500
    );
  }
}
