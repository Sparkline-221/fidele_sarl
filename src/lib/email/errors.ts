import type { ContactApiStatus } from "@/lib/contact/types";

export class AppError extends Error {
  readonly statusCode: number;
  readonly apiStatus: ContactApiStatus;
  readonly userMessage: string;
  readonly logDetail?: string;

  constructor(params: {
    statusCode: number;
    apiStatus: ContactApiStatus;
    userMessage: string;
    logDetail?: string;
  }) {
    super(params.logDetail ?? params.userMessage);
    this.name = new.target.name;
    this.statusCode = params.statusCode;
    this.apiStatus = params.apiStatus;
    this.userMessage = params.userMessage;
    this.logDetail = params.logDetail;
  }
}

export class ValidationError extends AppError {
  readonly fieldErrors: Record<string, string>;

  constructor(userMessage: string, fieldErrors: Record<string, string> = {}) {
    super({
      statusCode: 400,
      apiStatus: "validation_error",
      userMessage,
      logDetail: `Validation failed: ${Object.keys(fieldErrors).join(", ") || userMessage}`,
    });
    this.fieldErrors = fieldErrors;
  }
}

export class RateLimitError extends AppError {
  readonly retryAfterSeconds: number;

  constructor(retryAfterSeconds: number) {
    super({
      statusCode: 429,
      apiStatus: "rate_limited",
      userMessage:
        "Trop de demandes ont été envoyées en peu de temps. Merci de patienter quelques minutes avant de réessayer.",
      logDetail: `Rate limit exceeded (retry after ${retryAfterSeconds}s)`,
    });
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

export class EmailConfigurationError extends AppError {
  constructor(logDetail: string) {
    super({
      statusCode: 503,
      apiStatus: "service_unavailable",
      userMessage:
        "Le service d'envoi d'e-mails est momentanément indisponible. Vous pouvez nous joindre directement au +221 33 821 49 74 ou à Fidele@fidele.sn.",
      logDetail,
    });
  }
}

export class PayloadTooLargeError extends AppError {
  constructor(userMessage: string) {
    super({
      statusCode: 413,
      apiStatus: "invalid_request",
      userMessage,
      logDetail: userMessage,
    });
  }
}

export class UnsupportedMediaTypeError extends AppError {
  constructor() {
    super({
      statusCode: 415,
      apiStatus: "invalid_request",
      userMessage: "Format de requête non pris en charge.",
      logDetail: "Unsupported Content-Type header",
    });
  }
}

export class ForbiddenOriginError extends AppError {
  constructor() {
    super({
      statusCode: 403,
      apiStatus: "invalid_request",
      userMessage: "Requête non autorisée depuis cette origine.",
      logDetail: "Blocked cross-origin request",
    });
  }
}

export interface SafeErrorInfo {
  code: string;
  message: string;
}

/**
 * Extracts diagnostic metadata from Resend or runtime errors without exposing secrets.
 */
export function extractSafeErrorInfo(error: unknown): SafeErrorInfo {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    const rawCode =
      typeof record.name === "string"
        ? record.name
        : typeof record.statusCode === "number"
          ? `HTTP_${record.statusCode}`
          : "EMAIL_SEND_ERROR";
    const rawMessage =
      typeof record.message === "string" ? record.message : "Unknown email dispatch error";

    // Defensive redaction in case a provider error echoes back a token fragment
    const redactedMessage = rawMessage.replace(/re_[A-Za-z0-9_-]+/g, "[REDACTED_KEY]").slice(0, 300);

    return {
      code: rawCode.slice(0, 80),
      message: redactedMessage,
    };
  }

  return {
    code: "EMAIL_SEND_ERROR",
    message: typeof error === "string" ? error.replace(/re_[A-Za-z0-9_-]+/g, "[REDACTED_KEY]").slice(0, 300) : "Unknown error",
  };
}
