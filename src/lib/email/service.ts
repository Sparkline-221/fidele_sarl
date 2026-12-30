import "server-only";

import { Resend, type CreateEmailOptions, type CreateEmailRequestOptions } from "resend";

import { sanitizeHeaderValue } from "@/lib/contact/security";
import type {
  ContactSubmission,
  SubmissionMetadata,
  ValidatedAttachment,
} from "@/lib/contact/types";
import type { EmailRuntimeConfig } from "@/lib/email/config";
import { extractSafeErrorInfo } from "@/lib/email/errors";
import { buildAdminNotificationEmail } from "@/lib/email/templates/admin-notification";
import { buildClientConfirmationEmail } from "@/lib/email/templates/client-confirmation";

export interface EmailSendOutcome {
  id?: string;
  error?: {
    code: string;
    message: string;
  };
}

/**
 * Minimal provider interface so Resend can be cleanly mocked in automated tests (DIP / SOLID).
 */
export interface EmailProvider {
  send(
    payload: CreateEmailOptions,
    options?: CreateEmailRequestOptions
  ): Promise<EmailSendOutcome>;
}

export type SingleEmailDispatchResult =
  | {
      status: "sent";
      id: string;
    }
  | {
      status: "failed";
      errorCode: string;
      errorMessage: string;
    };

export interface ContactDispatchResult {
  overallStatus: "sent" | "partial_failure" | "failed";
  clientEmail: SingleEmailDispatchResult;
  adminEmail: SingleEmailDispatchResult;
}

class ResendEmailProvider implements EmailProvider {
  private readonly client: Resend;

  constructor(apiKey: string) {
    this.client = new Resend(apiKey);
  }

  async send(
    payload: CreateEmailOptions,
    options?: CreateEmailRequestOptions
  ): Promise<EmailSendOutcome> {
    const response = await this.client.emails.send(payload, options);

    if (response.error) {
      const safe = extractSafeErrorInfo(response.error);
      return { error: safe };
    }

    if (!response.data?.id) {
      return {
        error: {
          code: "EMPTY_PROVIDER_RESPONSE",
          message: "Resend returned no message identifier.",
        },
      };
    }

    return { id: response.data.id };
  }
}

export function createResendProvider(apiKey: string): EmailProvider {
  return new ResendEmailProvider(apiKey);
}

async function dispatchSingleEmail(params: {
  provider: EmailProvider;
  kind: "client" | "admin";
  payload: CreateEmailOptions;
  idempotencyKey: string;
  referenceId: string;
  mode: ContactSubmission["mode"];
}): Promise<SingleEmailDispatchResult> {
  const { provider, kind, payload, idempotencyKey, referenceId, mode } = params;

  try {
    const outcome = await provider.send(payload, { idempotencyKey });

    if (outcome.error) {
      console.error(
        JSON.stringify({
          event: "contact_email_failed",
          referenceId,
          mode,
          emailType: kind,
          errorCode: outcome.error.code,
          errorMessage: outcome.error.message,
        })
      );
      return {
        status: "failed",
        errorCode: outcome.error.code,
        errorMessage: outcome.error.message,
      };
    }

    const messageId = outcome.id ?? "unknown";
    console.info(
      JSON.stringify({
        event: "contact_email_sent",
        referenceId,
        mode,
        emailType: kind,
        messageId,
      })
    );

    return {
      status: "sent",
      id: messageId,
    };
  } catch (error) {
    const safe = extractSafeErrorInfo(error);
    console.error(
      JSON.stringify({
        event: "contact_email_exception",
        referenceId,
        mode,
        emailType: kind,
        errorCode: safe.code,
        errorMessage: safe.message,
      })
    );
    return {
      status: "failed",
      errorCode: safe.code,
      errorMessage: safe.message,
    };
  }
}

/**
 * Dispatches both client confirmation and admin notification emails independently.
 * Uses Promise.allSettled semantics so one failure never masks or aborts the other.
 */
export async function sendContactEmails(params: {
  submission: ContactSubmission;
  metadata: SubmissionMetadata;
  config: EmailRuntimeConfig;
  attachment?: ValidatedAttachment;
  provider?: EmailProvider;
}): Promise<ContactDispatchResult> {
  const { submission, metadata, config, attachment } = params;
  const provider = params.provider ?? createResendProvider(config.apiKey);

  const clientAddress = sanitizeHeaderValue(submission.email, 254);
  const clientTemplate = buildClientConfirmationEmail(submission, metadata);
  const adminTemplate = buildAdminNotificationEmail(submission, metadata);

  // SECURITY: From ALWAYS uses the verified Resend domain address.
  // Visitor email is ONLY used as Reply-To on the admin notification.
  const clientPayload: CreateEmailOptions = {
    from: config.fromEmail,
    to: [clientAddress],
    replyTo: config.receiverEmail,
    subject: sanitizeHeaderValue(clientTemplate.subject, 200),
    html: clientTemplate.html,
    text: clientTemplate.text,
    tags: [
      { name: "category", value: `contact_${submission.mode}` },
      { name: "recipient_role", value: "client" },
    ],
  };

  const adminPayload: CreateEmailOptions = {
    from: config.fromEmail,
    to: [config.receiverEmail],
    replyTo: clientAddress,
    subject: sanitizeHeaderValue(adminTemplate.subject, 200),
    html: adminTemplate.html,
    text: adminTemplate.text,
    tags: [
      { name: "category", value: `contact_${submission.mode}` },
      { name: "recipient_role", value: "admin" },
    ],
    ...(attachment
      ? {
          attachments: [
            {
              filename: attachment.filename,
              content: attachment.content,
              contentType: attachment.contentType,
            },
          ],
        }
      : {}),
  };

  const [clientResult, adminResult] = await Promise.all([
    dispatchSingleEmail({
      provider,
      kind: "client",
      payload: clientPayload,
      idempotencyKey: `${metadata.referenceId}-client`,
      referenceId: metadata.referenceId,
      mode: submission.mode,
    }),
    dispatchSingleEmail({
      provider,
      kind: "admin",
      payload: adminPayload,
      idempotencyKey: `${metadata.referenceId}-admin`,
      referenceId: metadata.referenceId,
      mode: submission.mode,
    }),
  ]);

  let overallStatus: ContactDispatchResult["overallStatus"];
  if (clientResult.status === "sent" && adminResult.status === "sent") {
    overallStatus = "sent";
  } else if (clientResult.status === "failed" && adminResult.status === "failed") {
    overallStatus = "failed";
  } else {
    overallStatus = "partial_failure";
  }

  return {
    overallStatus,
    clientEmail: clientResult,
    adminEmail: adminResult,
  };
}
