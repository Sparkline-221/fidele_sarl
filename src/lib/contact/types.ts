export type ContactMode = "general" | "partnership" | "career";

export const GENERAL_SUBJECT_OPTIONS = [
  "Demande d'information générale",
  "Demande de devis / Chiffrage projet",
  "Suivi de dossier / Chantier en cours",
  "Études d'ingénierie & Conseil",
  "Autre demande",
] as const;

export const PARTNERSHIP_SECTOR_OPTIONS = [
  "BTP & Construction générale",
  "Terrassement & Plateformes",
  "Pavage & Voiries urbaines",
  "Travaux de finition & Second œuvre",
  "Pistes rurales & Désenclavement",
  "Aménagement urbain & Espaces publics",
  "Adduction d'eau potable (AEP)",
  "Transport d'hydrocarbures",
  "Fournitures diverses & Équipements BTP",
  "Autre secteur",
] as const;

export const PARTNERSHIP_TYPE_OPTIONS = [
  "Co-traitance sur marchés BTP",
  "Contrat cadre Fournisseur / Négoce",
  "Sous-traitance spécialisée",
  "Partenariat bureau d'études associé",
  "Autre alliance stratégique",
] as const;

export const CAREER_POSITION_OPTIONS = [
  "Ingénieur Structure / Béton",
  "Architecte / Designer BIM",
  "Conducteur de travaux",
  "Chef de chantier BTP",
  "Métreur / Chiffreur",
  "Ingénieur VRD / Fluides",
  "Technicien HSE / Sécurité",
  "Candidature spontanée",
] as const;

export const CAREER_AVAILABILITY_OPTIONS = [
  "Immédiate",
  "Sous 1 mois",
  "Sous 2 mois",
  "Sous 3 mois",
  "À convenir",
] as const;

export const CONTACT_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 120,
  EMAIL_MAX: 254,
  PHONE_MIN: 6,
  PHONE_MAX: 30,
  COMPANY_MIN: 2,
  COMPANY_MAX: 160,
  SUBJECT_MIN: 2,
  SUBJECT_MAX: 160,
  MESSAGE_MIN: 10,
  MESSAGE_MAX: 5000,
  MAX_CV_FILE_SIZE_BYTES: 10 * 1024 * 1024, // 10 Mo (matching existing UI)
  MAX_JSON_BODY_BYTES: 32 * 1024, // 32 Ko
  MAX_MULTIPART_BODY_BYTES: 12 * 1024 * 1024, // 12 Mo (CV + fields + multipart overhead)
  HONEYPOT_FIELD_NAME: "hp_note",
  FORM_STARTED_AT_FIELD_NAME: "_formStartedAt",
} as const;

export const ALLOWED_CV_EXTENSIONS = [".pdf", ".doc", ".docx"] as const;

export const ALLOWED_CV_MIME_TYPES = new Set<string>([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/octet-stream",
]);

export interface GeneralContactSubmission {
  mode: "general";
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
}

export interface PartnershipContactSubmission {
  mode: "partnership";
  name: string;
  company: string;
  sector: string;
  email: string;
  phone: string;
  partnershipType: string;
  details: string;
}

export interface CareerContactSubmission {
  mode: "career";
  name: string;
  email: string;
  phone: string;
  position: string;
  availability: string;
  coverLetter: string;
  cvFilename: string;
  cvSizeBytes: number;
}

export type ContactSubmission =
  | GeneralContactSubmission
  | PartnershipContactSubmission
  | CareerContactSubmission;

export interface ValidatedAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  size: number;
}

export interface SubmissionMetadata {
  referenceId: string;
  submittedAt: Date;
  submittedAtFormatted: string;
  clientIp: string;
}

export interface EmailDeliverySummary {
  client: boolean;
  admin: boolean;
}

export type ContactApiStatus =
  | "sent"
  | "partial_failure"
  | "failed"
  | "validation_error"
  | "rate_limited"
  | "service_unavailable"
  | "invalid_request";

export interface ContactApiResponse {
  ok: boolean;
  status: ContactApiStatus;
  message: string;
  referenceId?: string;
  delivery?: EmailDeliverySummary;
  fieldErrors?: Record<string, string>;
}
