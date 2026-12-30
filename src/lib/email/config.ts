import "server-only";

import { isStrictEmailValid, sanitizeHeaderValue } from "@/lib/contact/security";
import { EmailConfigurationError } from "@/lib/email/errors";

/**
 * Central brand identity constants aligned with src/app/globals.css.
 */
export const BRAND_CONFIG = {
  name: "FIDELE SARL",
  tagline: "Construire l’excellence",
  sector: "BTP · Génie Civil · Ingénierie",
  phone: "+221 33 821 49 74",
  publicEmail: "Fidele@fidele.sn",
  location: "Dakar, Sénégal",
  defaultVerifiedDomain: "fidelesarl.com",
  colors: {
    accent: "#004f9c",
    accentHover: "#0062c4",
    accentLight: "#4da3ff",
    accentSoft: "#dbe9f6",
    greenAccent: "#63b256",
    deep: "#17221f",
    ink: "#10120f",
    muted: "#666b64",
    paper: "#f5f5f0",
    white: "#ffffff",
    line: "#e2e3de",
    subtleBg: "#f9faf8",
  },
} as const;

export interface ParsedEmailAddress {
  displayName?: string;
  email: string;
}

export interface EmailRuntimeConfig {
  apiKey: string;
  fromEmail: string;
  fromAddressOnly: string;
  receiverEmail: string;
  verifiedDomain: string;
}

/**
 * Parses either "email@domain.com" or "Display Name <email@domain.com>".
 */
export function parseSenderAddress(raw: string): ParsedEmailAddress | null {
  const cleaned = sanitizeHeaderValue(raw, 320);
  if (!cleaned) return null;

  const angleMatch = cleaned.match(/^(.+?)\s*<([^<>]+)>$/);
  if (angleMatch) {
    const displayName = angleMatch[1]?.replace(/^["']|["']$/g, "").trim();
    const email = angleMatch[2]?.trim() ?? "";
    if (!isStrictEmailValid(email)) return null;
    return {
      displayName: displayName && displayName.length > 0 ? displayName : undefined,
      email,
    };
  }

  if (!isStrictEmailValid(cleaned)) return null;
  return { email: cleaned };
}

/**
 * Checks whether an email address belongs to the verified sending domain (or its subdomains).
 */
export function isEmailOnDomain(email: string, expectedDomain: string): boolean {
  const atIndex = email.lastIndexOf("@");
  if (atIndex === -1) return false;
  const emailDomain = email.slice(atIndex + 1).toLowerCase();
  const normalizedExpected = expectedDomain.trim().toLowerCase().replace(/^\.+/, "");
  if (!normalizedExpected) return false;
  return emailDomain === normalizedExpected || emailDomain.endsWith(`.${normalizedExpected}`);
}

/**
 * Loads and strictly validates Resend environment variables at request time.
 * Never returns or logs the API key value.
 */
export function getEmailRuntimeConfig(env: NodeJS.ProcessEnv = process.env): EmailRuntimeConfig {
  const apiKey = env.RESEND_API_KEY?.trim() ?? "";
  const rawFrom = env.RESEND_FROM_EMAIL?.trim() ?? "";
  const receiverEmail = env.CONTACT_RECEIVER_EMAIL?.trim() ?? "";
  const verifiedDomain = (env.RESEND_VERIFIED_DOMAIN?.trim() || BRAND_CONFIG.defaultVerifiedDomain)
    .toLowerCase()
    .replace(/^\.+/, "");

  const issues: string[] = [];

  if (!apiKey) {
    issues.push("RESEND_API_KEY manquante");
  } else if (apiKey.length < 10 || /\s/.test(apiKey) || /your[_-]?api[_-]?key|changeme|placeholder/i.test(apiKey)) {
    issues.push("RESEND_API_KEY invalide");
  }

  const parsedFrom = rawFrom ? parseSenderAddress(rawFrom) : null;
  if (!rawFrom) {
    issues.push("RESEND_FROM_EMAIL manquante");
  } else if (!parsedFrom) {
    issues.push("RESEND_FROM_EMAIL format invalide");
  } else if (!isEmailOnDomain(parsedFrom.email, verifiedDomain)) {
    issues.push(`RESEND_FROM_EMAIL doit utiliser le domaine vérifié (${verifiedDomain})`);
  }

  if (!receiverEmail) {
    issues.push("CONTACT_RECEIVER_EMAIL manquante");
  } else if (!isStrictEmailValid(receiverEmail)) {
    issues.push("CONTACT_RECEIVER_EMAIL format invalide");
  }

  if (issues.length > 0 || !parsedFrom) {
    throw new EmailConfigurationError(`Invalid email configuration: ${issues.join("; ")}`);
  }

  const formattedFrom = parsedFrom.displayName
    ? `${sanitizeHeaderValue(parsedFrom.displayName, 100)} <${parsedFrom.email}>`
    : parsedFrom.email;

  return {
    apiKey,
    fromEmail: formattedFrom,
    fromAddressOnly: parsedFrom.email,
    receiverEmail,
    verifiedDomain,
  };
}
