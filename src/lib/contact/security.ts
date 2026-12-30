import { randomBytes } from "node:crypto";

const HTML_ESCAPE_MAP: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
  "`": "&#96;",
};

const CONTROL_CHARS_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const HEADER_BREAK_REGEX = /[\r\n\u0000-\u001F\u007F]+/g;

// Strict practical email regex (rejects spaces, multiple @, leading/trailing dots, missing TLD)
const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

/**
 * Escapes untrusted text before interpolation into HTML email templates.
 */
export function escapeHtml(value: string): string {
  return value.replace(/[&<>"'`]/g, (char) => HTML_ESCAPE_MAP[char] ?? char);
}

/**
 * Escapes untrusted text and safely preserves line breaks for HTML display.
 */
export function formatMultilineHtml(value: string): string {
  return escapeHtml(value).replace(/\r\n|\r|\n/g, "<br />");
}

/**
 * Removes dangerous ASCII control characters while preserving standard whitespace and newlines.
 */
export function stripControlChars(value: string): string {
  return value.replace(CONTROL_CHARS_REGEX, "").trim();
}

/**
 * Neutralizes CR/LF and control characters for email headers (Subject, Reply-To, From display name).
 */
export function sanitizeHeaderValue(value: string, maxLength = 200): string {
  return value.replace(HEADER_BREAK_REGEX, " ").replace(/\s{2,}/g, " ").trim().slice(0, maxLength);
}

/**
 * Strictly validates an email address against header injection and malformed syntax.
 */
export function isStrictEmailValid(rawEmail: string): boolean {
  if (typeof rawEmail !== "string") return false;
  if (/[\r\n\u0000-\u001F\u007F]/.test(rawEmail)) return false;

  const email = rawEmail.trim();
  if (email.length === 0 || email.length > 254) return false;
  if (!STRICT_EMAIL_REGEX.test(email)) return false;

  const atIndex = email.lastIndexOf("@");
  if (atIndex <= 0) return false;

  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);

  if (local.length > 64 || domain.length > 253) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (domain.includes("..")) return false;

  const tld = domain.split(".").pop() ?? "";
  if (tld.length < 2) return false;

  return true;
}

/**
 * Extracts a safe lowercase extension including the leading dot.
 */
export function getFileExtension(filename: string): string {
  const base = filename.split(/[/\\]/).pop() ?? "";
  const dotIndex = base.lastIndexOf(".");
  if (dotIndex <= 0 || dotIndex === base.length - 1) return "";
  return base.slice(dotIndex).toLowerCase();
}

/**
 * Sanitizes an uploaded filename so it cannot carry path traversal or header injection.
 */
export function sanitizeFilename(rawFilename: string): string {
  const base = rawFilename.split(/[/\\]/).pop() ?? "cv";
  const cleaned = base
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(HEADER_BREAK_REGEX, "")
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_{2,}/g, "_")
    .replace(/^\.+/, "")
    .slice(0, 120);

  return cleaned.length > 0 ? cleaned : "cv.pdf";
}

/**
 * Verifies real binary file headers (magic bytes) to prevent disguised uploads.
 */
export function verifyCvMagicBytes(buffer: Buffer, extension: string): boolean {
  if (buffer.length < 4) return false;

  switch (extension) {
    case ".pdf":
      // %PDF-
      return buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46;
    case ".doc":
      // OLE2 Compound File Binary Format: D0 CF 11 E0 A1 B1 1A E1
      return (
        buffer.length >= 8 &&
        buffer[0] === 0xd0 &&
        buffer[1] === 0xcf &&
        buffer[2] === 0x11 &&
        buffer[3] === 0xe0 &&
        buffer[4] === 0xa1 &&
        buffer[5] === 0xb1 &&
        buffer[6] === 0x1a &&
        buffer[7] === 0xe1
      );
    case ".docx":
      // OOXML ZIP archive: PK\x03\x04
      return buffer[0] === 0x50 && buffer[1] === 0x4b && buffer[2] === 0x03 && buffer[3] === 0x04;
    default:
      return false;
  }
}

/**
 * Builds a strictly encoded mailto: URL for safe use in HTML href attributes.
 */
export function buildMailtoUrl(email: string, subject: string): string {
  const safeEmail = sanitizeHeaderValue(email, 254);
  if (!isStrictEmailValid(safeEmail)) {
    return "mailto:";
  }
  const safeSubject = sanitizeHeaderValue(subject, 160);
  return `mailto:${encodeURIComponent(safeEmail).replace(/%40/g, "@")}?subject=${encodeURIComponent(safeSubject)}`;
}

/**
 * Extracts a clean display first name for personalized client greetings.
 */
export function extractFirstName(fullName: string): string {
  const cleaned = stripControlChars(fullName).replace(/\s+/g, " ");
  if (!cleaned) return "Madame, Monsieur";
  const firstToken = cleaned.split(" ")[0] ?? cleaned;
  return firstToken.slice(0, 60);
}

/**
 * Formats submission date & time in French (Dakar / GMT timezone).
 */
export function formatSubmissionDate(date: Date): string {
  const formatter = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Africa/Dakar",
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
  return `${formatter.format(date)} (heure de Dakar / GMT)`;
}

/**
 * Extracts client IP address from common proxy headers.
 */
export function extractClientIp(headers: Headers): string {
  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp && firstIp.length <= 64) {
      return firstIp;
    }
  }

  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp && realIp.length <= 64) {
    return realIp;
  }

  return "unknown";
}

/**
 * Validates that cross-origin browser requests match the current host or configured site origins.
 * Requests without an Origin header (e.g., server-to-server or curl tests) are allowed.
 */
export function isAllowedOrigin(headers: Headers, extraAllowedDomains: string[] = []): boolean {
  const origin = headers.get("origin");
  if (!origin) return true;

  let originHost: string;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return false;
    }
    originHost = parsed.host.toLowerCase();
  } catch {
    return false;
  }

  const requestHosts = new Set<string>();
  const forwardedHost = headers.get("x-forwarded-host")?.split(",")[0]?.trim().toLowerCase();
  const host = headers.get("host")?.trim().toLowerCase();

  if (forwardedHost) requestHosts.add(forwardedHost);
  if (host) requestHosts.add(host);

  if (requestHosts.has(originHost)) {
    return true;
  }

  const originHostname = originHost.split(":")[0] ?? "";
  for (const domain of extraAllowedDomains) {
    const normalized = domain.trim().toLowerCase().replace(/^\.+/, "");
    if (!normalized) continue;
    if (originHostname === normalized || originHostname.endsWith(`.${normalized}`)) {
      return true;
    }
  }

  return false;
}

/**
 * Generates a short human-friendly reference identifier for support & log correlation.
 */
export function generateReferenceId(date: Date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const suffix = randomBytes(3).toString("hex").toUpperCase();
  return `FDL-${y}${m}${d}-${suffix}`;
}
