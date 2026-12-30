import { z } from "zod";

import {
  ALLOWED_CV_EXTENSIONS,
  ALLOWED_CV_MIME_TYPES,
  CAREER_AVAILABILITY_OPTIONS,
  CAREER_POSITION_OPTIONS,
  CONTACT_LIMITS,
  GENERAL_SUBJECT_OPTIONS,
  PARTNERSHIP_SECTOR_OPTIONS,
  PARTNERSHIP_TYPE_OPTIONS,
  type ContactSubmission,
  type ValidatedAttachment,
} from "@/lib/contact/types";
import {
  getFileExtension,
  isStrictEmailValid,
  sanitizeFilename,
  sanitizeHeaderValue,
  stripControlChars,
  verifyCvMagicBytes,
} from "@/lib/contact/security";
import { ValidationError } from "@/lib/email/errors";

const cleanSingleLine = (val: unknown) =>
  typeof val === "string" ? sanitizeHeaderValue(val, 400) : val;

const cleanMultiLine = (val: unknown) =>
  typeof val === "string" ? stripControlChars(val) : val;

const cleanEmail = (val: unknown) =>
  typeof val === "string" ? val.trim() : val;

const PHONE_ALLOWED_REGEX = /^[+\d\s().-]+$/;

const nameSchema = z.preprocess(
  cleanSingleLine,
  z
    .string({ error: "Veuillez renseigner votre nom complet." })
    .min(CONTACT_LIMITS.NAME_MIN, "Le nom doit contenir au moins 2 caractères.")
    .max(CONTACT_LIMITS.NAME_MAX, "Le nom ne doit pas dépasser 120 caractères.")
);

const emailSchema = z.preprocess(
  cleanEmail,
  z
    .string({ error: "Veuillez renseigner votre adresse e-mail." })
    .min(1, "Veuillez renseigner votre adresse e-mail.")
    .max(CONTACT_LIMITS.EMAIL_MAX, "L'adresse e-mail est trop longue.")
    .refine(isStrictEmailValid, "Veuillez saisir une adresse e-mail valide.")
);

const phoneSchema = z.preprocess(
  cleanSingleLine,
  z
    .string({ error: "Veuillez renseigner votre numéro de téléphone." })
    .min(CONTACT_LIMITS.PHONE_MIN, "Le numéro de téléphone semble trop court.")
    .max(CONTACT_LIMITS.PHONE_MAX, "Le numéro de téléphone est trop long.")
    .refine(
      (val) => PHONE_ALLOWED_REGEX.test(val) && val.replace(/\D/g, "").length >= 6,
      "Veuillez saisir un numéro de téléphone valide."
    )
);

const messageSchema = (label: string) =>
  z.preprocess(
    cleanMultiLine,
    z
      .string({ error: `Veuillez rédiger votre ${label}.` })
      .min(
        CONTACT_LIMITS.MESSAGE_MIN,
        `Votre ${label} doit contenir au moins ${CONTACT_LIMITS.MESSAGE_MIN} caractères.`
      )
      .max(
        CONTACT_LIMITS.MESSAGE_MAX,
        `Votre ${label} ne doit pas dépasser ${CONTACT_LIMITS.MESSAGE_MAX} caractères.`
      )
  );

export const generalContactSchema = z.object({
  mode: z.literal("general"),
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  subject: z.preprocess(
    cleanSingleLine,
    z.enum(GENERAL_SUBJECT_OPTIONS, {
      error: "Veuillez sélectionner un objet de demande valide.",
    })
  ),
  message: messageSchema("message"),
});

export const partnershipContactSchema = z.object({
  mode: z.literal("partnership"),
  name: nameSchema,
  company: z.preprocess(
    cleanSingleLine,
    z
      .string({ error: "Veuillez renseigner le nom de votre entreprise." })
      .min(CONTACT_LIMITS.COMPANY_MIN, "Le nom de l'entreprise doit contenir au moins 2 caractères.")
      .max(CONTACT_LIMITS.COMPANY_MAX, "Le nom de l'entreprise ne doit pas dépasser 160 caractères.")
  ),
  sector: z.preprocess(
    cleanSingleLine,
    z.enum(PARTNERSHIP_SECTOR_OPTIONS, {
      error: "Veuillez sélectionner un secteur d'activité valide.",
    })
  ),
  email: emailSchema,
  phone: phoneSchema,
  partnershipType: z.preprocess(
    cleanSingleLine,
    z.enum(PARTNERSHIP_TYPE_OPTIONS, {
      error: "Veuillez sélectionner un type de partenariat valide.",
    })
  ),
  details: messageSchema("proposition"),
});

export const careerFieldsSchema = z.object({
  mode: z.literal("career"),
  name: nameSchema,
  email: emailSchema,
  phone: phoneSchema,
  position: z.preprocess(
    cleanSingleLine,
    z.enum(CAREER_POSITION_OPTIONS, {
      error: "Veuillez sélectionner un poste visé valide.",
    })
  ),
  availability: z.preprocess(
    cleanSingleLine,
    z.enum(CAREER_AVAILABILITY_OPTIONS, {
      error: "Veuillez sélectionner une disponibilité valide.",
    })
  ),
  coverLetter: messageSchema("lettre de motivation"),
});

function formatZodIssues(error: z.ZodError): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "form";
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}

const EXTENSION_CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

/**
 * Validates and sanitizes an uploaded CV file (extension, MIME, size, and binary magic bytes).
 */
export async function validateCvFile(file: unknown): Promise<ValidatedAttachment> {
  if (!(file instanceof File) || file.size === 0) {
    throw new ValidationError("Veuillez joindre votre CV (PDF, DOC ou DOCX).", {
      cv: "Veuillez joindre votre CV (PDF, DOC ou DOCX).",
    });
  }

  if (file.size > CONTACT_LIMITS.MAX_CV_FILE_SIZE_BYTES) {
    throw new ValidationError("Le fichier CV ne doit pas dépasser 10 Mo.", {
      cv: "Le fichier CV ne doit pas dépasser 10 Mo.",
    });
  }

  const ext = getFileExtension(file.name);
  if (!ALLOWED_CV_EXTENSIONS.includes(ext as (typeof ALLOWED_CV_EXTENSIONS)[number])) {
    throw new ValidationError("Format de CV non autorisé. Utilisez PDF, DOC ou DOCX.", {
      cv: "Format de CV non autorisé. Utilisez PDF, DOC ou DOCX.",
    });
  }

  if (file.type && !ALLOWED_CV_MIME_TYPES.has(file.type.toLowerCase())) {
    throw new ValidationError("Type de fichier CV non reconnu. Utilisez PDF, DOC ou DOCX.", {
      cv: "Type de fichier CV non reconnu. Utilisez PDF, DOC ou DOCX.",
    });
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);

  if (!verifyCvMagicBytes(buffer, ext)) {
    throw new ValidationError(
      "Le contenu du fichier ne correspond pas au format indiqué (PDF, DOC ou DOCX).",
      {
        cv: "Le contenu du fichier ne correspond pas au format indiqué (PDF, DOC ou DOCX).",
      }
    );
  }

  const safeFilename = sanitizeFilename(file.name);
  const ensuredFilename = getFileExtension(safeFilename) === ext ? safeFilename : `${safeFilename}${ext}`;

  return {
    filename: ensuredFilename,
    content: buffer,
    contentType: EXTENSION_CONTENT_TYPES[ext] ?? "application/octet-stream",
    size: buffer.length,
  };
}

export interface ParsedContactPayload {
  isSpamBot: boolean;
  spamReason?: "honeypot";
  submission?: ContactSubmission;
  attachment?: ValidatedAttachment;
}

function detectSpamReason(raw: Record<string, unknown>): "honeypot" | undefined {
  const honeypotValue = raw[CONTACT_LIMITS.HONEYPOT_FIELD_NAME];
  if (typeof honeypotValue === "string" && honeypotValue.trim().length > 0) {
    return "honeypot";
  }

  return undefined;
}

/**
 * Validates raw form fields (and optional CV file) for any of the 3 contact modes.
 */
export async function parseAndValidateContactPayload(
  rawFields: Record<string, unknown>,
  rawFile?: unknown
): Promise<ParsedContactPayload> {
  const spamReason = detectSpamReason(rawFields);
  if (spamReason) {
    return { isSpamBot: true, spamReason };
  }

  const mode = typeof rawFields.mode === "string" ? rawFields.mode.trim() : "general";

  if (mode === "general") {
    const parsed = generalContactSchema.safeParse({
      mode: "general",
      name: rawFields.name,
      email: rawFields.email,
      phone: rawFields.phone,
      subject: rawFields.subject,
      message: rawFields.message,
    });

    if (!parsed.success) {
      throw new ValidationError(
        "Certains champs du formulaire sont invalides. Merci de vérifier vos informations.",
        formatZodIssues(parsed.error)
      );
    }

    return { isSpamBot: false, submission: parsed.data };
  }

  if (mode === "partnership") {
    const parsed = partnershipContactSchema.safeParse({
      mode: "partnership",
      name: rawFields.name,
      company: rawFields.company,
      sector: rawFields.sector,
      email: rawFields.proEmail ?? rawFields.email,
      phone: rawFields.phone,
      partnershipType: rawFields.partnershipType,
      details: rawFields.details,
    });

    if (!parsed.success) {
      throw new ValidationError(
        "Certains champs de la demande de partenariat sont invalides.",
        formatZodIssues(parsed.error)
      );
    }

    return { isSpamBot: false, submission: parsed.data };
  }

  if (mode === "career") {
    const parsed = careerFieldsSchema.safeParse({
      mode: "career",
      name: rawFields.name,
      email: rawFields.email,
      phone: rawFields.phone,
      position: rawFields.position,
      availability: rawFields.availability,
      coverLetter: rawFields.coverLetter,
    });

    const fieldErrors: Record<string, string> = parsed.success ? {} : formatZodIssues(parsed.error);
    let attachment: ValidatedAttachment | undefined;

    try {
      attachment = await validateCvFile(rawFile);
    } catch (err) {
      if (err instanceof ValidationError) {
        Object.assign(fieldErrors, err.fieldErrors);
      } else {
        throw err;
      }
    }

    if (!parsed.success || !attachment) {
      throw new ValidationError(
        "Certains champs de votre candidature sont invalides ou le CV est manquant.",
        fieldErrors
      );
    }

    return {
      isSpamBot: false,
      submission: {
        ...parsed.data,
        cvFilename: attachment.filename,
        cvSizeBytes: attachment.size,
      },
      attachment,
    };
  }

  throw new ValidationError("Type de formulaire invalide.", {
    mode: "Type de formulaire non reconnu.",
  });
}
