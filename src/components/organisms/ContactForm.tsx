"use client";

import React, { useState, useRef, useEffect } from "react";
import {
  User,
  Mail,
  Phone,
  Building2,
  Briefcase,
  FileText,
  UploadCloud,
  File,
  X,
  Send,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Calendar,
  Layers,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/atoms/Button";
import { ContactMode } from "@/components/sections/ContactSection";
import {
  ALLOWED_CV_EXTENSIONS,
  CAREER_AVAILABILITY_OPTIONS,
  CAREER_POSITION_OPTIONS,
  CONTACT_LIMITS,
  GENERAL_SUBJECT_OPTIONS,
  PARTNERSHIP_SECTOR_OPTIONS,
  PARTNERSHIP_TYPE_OPTIONS,
  type ContactApiResponse,
} from "@/lib/contact/types";

interface ContactFormProps {
  mode: ContactMode;
}

interface FormFeedback {
  type: "success" | "warning" | "error";
  title: string;
  description: string;
  referenceId?: string;
}

const VALID_CV_EXT_SET = new Set<string>(ALLOWED_CV_EXTENSIONS);

function getClientFileExtension(filename: string): string {
  const dotIndex = filename.lastIndexOf(".");
  if (dotIndex <= 0) return "";
  return filename.slice(dotIndex).toLowerCase();
}

export const ContactForm: React.FC<ContactFormProps> = ({ mode }) => {
  const [feedback, setFeedback] = useState<FormFeedback | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const isSubmittingRef = useRef(false);
  const formStartedAtRef = useRef<number>(0);

  // Reset transient feedback, errors, and anti-spam timestamp when mode changes or on mount
  useEffect(() => {
    setFeedback(null);
    setFieldErrors({});
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
    formStartedAtRef.current = Date.now();
  }, [mode]);

  const validateSelectedFile = (file: File): string | null => {
    const ext = getClientFileExtension(file.name);
    if (!VALID_CV_EXT_SET.has(ext)) {
      return "Format non autorisé. Veuillez sélectionner un fichier PDF, DOC ou DOCX.";
    }
    if (file.size === 0) {
      return "Le fichier sélectionné est vide.";
    }
    if (file.size > CONTACT_LIMITS.MAX_CV_FILE_SIZE_BYTES) {
      return "Le fichier CV ne doit pas dépasser 10 Mo.";
    }
    return null;
  };

  const applySelectedFile = (file: File) => {
    const validationError = validateSelectedFile(file);
    if (validationError) {
      setFieldErrors((prev) => ({ ...prev, cv: validationError }));
      setFeedback({
        type: "error",
        title: "Fichier CV invalide",
        description: validationError,
      });
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
      return;
    }

    setFieldErrors((prev) => {
      if (!prev.cv) return prev;
      const next = { ...prev };
      delete next.cv;
      return next;
    });
    setSelectedFile(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      applySelectedFile(e.target.files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      applySelectedFile(e.dataTransfer.files[0]);
    }
  };

  const removeFile = () => {
    setSelectedFile(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    // Prevent concurrent double submissions before React re-renders disabled state
    if (isSubmittingRef.current) return;

    const formElement = e.currentTarget;
    const rawFormData = new FormData(formElement);

    if (mode === "career" && !selectedFile) {
      setFieldErrors({ cv: "Veuillez joindre votre CV (PDF, DOC ou DOCX)." });
      setFeedback({
        type: "error",
        title: "CV obligatoire manquant",
        description: "Merci de téléverser votre CV au format PDF, DOC ou DOCX avant d'envoyer votre candidature.",
      });
      return;
    }

    if (mode === "career" && selectedFile) {
      const fileError = validateSelectedFile(selectedFile);
      if (fileError) {
        setFieldErrors({ cv: fileError });
        setFeedback({
          type: "error",
          title: "Fichier CV invalide",
          description: fileError,
        });
        return;
      }
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);
    setFeedback(null);
    setFieldErrors({});

    try {
      let response: Response;
      const startedAtValue = formStartedAtRef.current ? String(formStartedAtRef.current) : "";

      if (mode === "career") {
        const multipartBody = new FormData();
        multipartBody.append("mode", mode);
        multipartBody.append(CONTACT_LIMITS.FORM_STARTED_AT_FIELD_NAME, startedAtValue);

        for (const [key, value] of rawFormData.entries()) {
          if (typeof value === "string" && key !== "cv") {
            multipartBody.append(key, value);
          }
        }

        if (selectedFile) {
          multipartBody.append("cv", selectedFile, selectedFile.name);
        }

        response = await fetch("/api/contact", {
          method: "POST",
          body: multipartBody,
        });
      } else {
        const jsonPayload: Record<string, string> = {
          mode,
          [CONTACT_LIMITS.FORM_STARTED_AT_FIELD_NAME]: startedAtValue,
        };

        for (const [key, value] of rawFormData.entries()) {
          if (typeof value === "string") {
            jsonPayload[key] = value;
          }
        }

        response = await fetch("/api/contact", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify(jsonPayload),
        });
      }

      let data: ContactApiResponse | null = null;
      try {
        data = (await response.json()) as ContactApiResponse;
      } catch {
        data = null;
      }

      if (response.ok && data?.ok === true && data.status === "sent") {
        const successTitle =
          mode === "general"
            ? "Message transmis avec succès !"
            : mode === "partnership"
              ? "Proposition de partenariat reçue !"
              : "Candidature enregistrée !";

        setFeedback({
          type: "success",
          title: successTitle,
          description: data.message,
          referenceId: data.referenceId,
        });

        formElement.reset();
        removeFile();
        formStartedAtRef.current = Date.now();
        return;
      }

      if (data?.status === "partial_failure") {
        setFeedback({
          type: "warning",
          title: "Envoi partiellement confirmé",
          description: data.message,
          referenceId: data.referenceId,
        });
        return;
      }

      if (data?.fieldErrors) {
        setFieldErrors(data.fieldErrors);
      }

      setFeedback({
        type: "error",
        title:
          data?.status === "rate_limited"
            ? "Trop de tentatives récentes"
            : data?.status === "validation_error"
              ? "Veuillez vérifier vos informations"
              : "Échec de l'envoi",
        description:
          data?.message ||
          "Votre message n'a pas pu être envoyé pour le moment. Vos informations ont été conservées : merci de réessayer.",
        referenceId: data?.referenceId,
      });
    } catch {
      setFeedback({
        type: "error",
        title: "Erreur de connexion",
        description:
          "Impossible de joindre le serveur. Vérifiez votre connexion internet et réessayez : vos champs n'ont pas été effacés.",
      });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  };

  return (
    <div className="form-console-wrapper">
      <form key={mode} className="hybrid-form" onSubmit={handleSubmit} noValidate={false}>
        {/* Anti-spam honeypot field (neutral name + autofill-ignore flags) */}
        <input
          type="text"
          name={CONTACT_LIMITS.HONEYPOT_FIELD_NAME}
          defaultValue=""
          tabIndex={-1}
          autoComplete="new-password"
          data-lpignore="true"
          data-1p-ignore="true"
          data-bwignore="true"
          data-form-type="other"
          aria-hidden="true"
          className="form-honeypot"
        />

        {/* ============================================================
            FORMULAIRE 1 : CONTACT GÉNÉRAL
            Champs : nom, email, téléphone, objet, message
            ============================================================ */}
        {mode === "general" && (
          <>
            {/* Nom */}
            <div className="input-group">
              <div className="input-icon">
                <User size={18} />
              </div>
              <input
                type="text"
                name="name"
                placeholder="Votre nom complet *"
                required
                minLength={CONTACT_LIMITS.NAME_MIN}
                maxLength={CONTACT_LIMITS.NAME_MAX}
                autoComplete="name"
                aria-invalid={!!fieldErrors.name}
                className="input-field"
              />
            </div>

            {/* Email */}
            <div className="input-group">
              <div className="input-icon">
                <Mail size={18} />
              </div>
              <input
                type="email"
                name="email"
                placeholder="Adresse e-mail *"
                required
                maxLength={CONTACT_LIMITS.EMAIL_MAX}
                autoComplete="email"
                aria-invalid={!!fieldErrors.email}
                className="input-field"
              />
            </div>

            {/* Téléphone */}
            <div className="input-group">
              <div className="input-icon">
                <Phone size={18} />
              </div>
              <input
                type="tel"
                name="phone"
                placeholder="Téléphone / WhatsApp *"
                required
                minLength={CONTACT_LIMITS.PHONE_MIN}
                maxLength={CONTACT_LIMITS.PHONE_MAX}
                autoComplete="tel"
                aria-invalid={!!fieldErrors.phone}
                className="input-field"
              />
            </div>

            {/* Objet */}
            <div className="input-group">
              <div className="input-icon">
                <HelpCircle size={18} />
              </div>
              <select
                name="subject"
                defaultValue=""
                required
                aria-invalid={!!fieldErrors.subject}
                className="input-field select-field"
              >
                <option value="" disabled>
                  Objet de votre demande *
                </option>
                {GENERAL_SUBJECT_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {/* Message */}
            <div className="input-group full-width textarea-group">
              <div className="input-icon textarea-icon">
                <FileText size={18} />
              </div>
              <textarea
                name="message"
                rows={4}
                placeholder="Expliquez-nous en détail votre demande ou votre projet..."
                required
                minLength={CONTACT_LIMITS.MESSAGE_MIN}
                maxLength={CONTACT_LIMITS.MESSAGE_MAX}
                aria-invalid={!!fieldErrors.message}
                className="input-field textarea-field"
              ></textarea>
            </div>
          </>
        )}

        {/* ============================================================
            FORMULAIRE 2 : DEMANDE DE PARTENARIAT
            Champs : nom, entreprise, secteur, email pro, téléphone, type partenariat, détails
            ============================================================ */}
        {mode === "partnership" && (
          <>
            {/* Nom du contact */}
            <div className="input-group">
              <div className="input-icon">
                <User size={18} />
              </div>
              <input
                type="text"
                name="name"
                placeholder="Nom du contact / Responsable *"
                required
                minLength={CONTACT_LIMITS.NAME_MIN}
                maxLength={CONTACT_LIMITS.NAME_MAX}
                autoComplete="name"
                aria-invalid={!!fieldErrors.name}
                className="input-field"
              />
            </div>

            {/* Entreprise */}
            <div className="input-group">
              <div className="input-icon">
                <Building2 size={18} />
              </div>
              <input
                type="text"
                name="company"
                placeholder="Nom de l'entreprise / Structure *"
                required
                minLength={CONTACT_LIMITS.COMPANY_MIN}
                maxLength={CONTACT_LIMITS.COMPANY_MAX}
                autoComplete="organization"
                aria-invalid={!!fieldErrors.company}
                className="input-field"
              />
            </div>

            {/* Secteur d'activité */}
            <div className="input-group">
              <div className="input-icon">
                <Layers size={18} />
              </div>
              <select
                name="sector"
                defaultValue=""
                required
                aria-invalid={!!fieldErrors.sector}
                className="input-field select-field"
              >
                <option value="" disabled>
                  Secteur d&apos;activité *
                </option>
                {PARTNERSHIP_SECTOR_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {/* Email Professionnel */}
            <div className="input-group">
              <div className="input-icon">
                <Mail size={18} />
              </div>
              <input
                type="email"
                name="proEmail"
                placeholder="Email professionnel *"
                required
                maxLength={CONTACT_LIMITS.EMAIL_MAX}
                autoComplete="email"
                aria-invalid={!!fieldErrors.email}
                className="input-field"
              />
            </div>

            {/* Téléphone */}
            <div className="input-group">
              <div className="input-icon">
                <Phone size={18} />
              </div>
              <input
                type="tel"
                name="phone"
                placeholder="Téléphone de contact *"
                required
                minLength={CONTACT_LIMITS.PHONE_MIN}
                maxLength={CONTACT_LIMITS.PHONE_MAX}
                autoComplete="tel"
                aria-invalid={!!fieldErrors.phone}
                className="input-field"
              />
            </div>

            {/* Type de partenariat */}
            <div className="input-group">
              <div className="input-icon">
                <Briefcase size={18} />
              </div>
              <select
                name="partnershipType"
                defaultValue=""
                required
                aria-invalid={!!fieldErrors.partnershipType}
                className="input-field select-field"
              >
                <option value="" disabled>
                  Type de partenariat visé *
                </option>
                {PARTNERSHIP_TYPE_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {/* Détails de la proposition */}
            <div className="input-group full-width textarea-group">
              <div className="input-icon textarea-icon">
                <FileText size={18} />
              </div>
              <textarea
                name="details"
                rows={4}
                placeholder="Détails de votre proposition de partenariat (capacités, références récentes, zone d'intervention, ambitions communes...)"
                required
                minLength={CONTACT_LIMITS.MESSAGE_MIN}
                maxLength={CONTACT_LIMITS.MESSAGE_MAX}
                aria-invalid={!!fieldErrors.details}
                className="input-field textarea-field"
              ></textarea>
            </div>
          </>
        )}

        {/* ============================================================
            FORMULAIRE 3 : DEMANDE D'EMPLOI
            Champs : nom, email, téléphone, poste, CV (upload), lettre, disponibilité
            ============================================================ */}
        {mode === "career" && (
          <>
            {/* Nom */}
            <div className="input-group">
              <div className="input-icon">
                <User size={18} />
              </div>
              <input
                type="text"
                name="name"
                placeholder="Votre nom complet *"
                required
                minLength={CONTACT_LIMITS.NAME_MIN}
                maxLength={CONTACT_LIMITS.NAME_MAX}
                autoComplete="name"
                aria-invalid={!!fieldErrors.name}
                className="input-field"
              />
            </div>

            {/* Email */}
            <div className="input-group">
              <div className="input-icon">
                <Mail size={18} />
              </div>
              <input
                type="email"
                name="email"
                placeholder="Adresse e-mail *"
                required
                maxLength={CONTACT_LIMITS.EMAIL_MAX}
                autoComplete="email"
                aria-invalid={!!fieldErrors.email}
                className="input-field"
              />
            </div>

            {/* Téléphone */}
            <div className="input-group">
              <div className="input-icon">
                <Phone size={18} />
              </div>
              <input
                type="tel"
                name="phone"
                placeholder="Téléphone / WhatsApp *"
                required
                minLength={CONTACT_LIMITS.PHONE_MIN}
                maxLength={CONTACT_LIMITS.PHONE_MAX}
                autoComplete="tel"
                aria-invalid={!!fieldErrors.phone}
                className="input-field"
              />
            </div>

            {/* Poste visé */}
            <div className="input-group">
              <div className="input-icon">
                <Briefcase size={18} />
              </div>
              <select
                name="position"
                defaultValue=""
                required
                aria-invalid={!!fieldErrors.position}
                className="input-field select-field"
              >
                <option value="" disabled>
                  Poste visé *
                </option>
                {CAREER_POSITION_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            {/* Disponibilité */}
            <div className="input-group full-width">
              <div className="input-icon">
                <Calendar size={18} />
              </div>
              <select
                name="availability"
                defaultValue=""
                required
                aria-invalid={!!fieldErrors.availability}
                className="input-field select-field"
              >
                <option value="" disabled>
                  Votre disponibilité *
                </option>
                {CAREER_AVAILABILITY_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option === "Immédiate"
                      ? "Disponible immédiatement"
                      : option === "Sous 1 mois"
                        ? "Disponible sous 1 mois (préavis)"
                        : option === "À convenir"
                          ? "À convenir selon les projets"
                          : `Disponible ${option.toLowerCase()}`}
                  </option>
                ))}
              </select>
            </div>

            {/* CV Upload Dropzone */}
            <div className="input-group full-width">
              <div
                className={`cv-dropzone ${isDragging ? "is-dragging" : ""} ${selectedFile ? "has-file" : ""}`}
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                onClick={() => !selectedFile && fileInputRef.current?.click()}
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={handleFileChange}
                  accept=".pdf,.doc,.docx"
                  style={{ display: "none" }}
                  id="cv-upload-input"
                />

                {!selectedFile ? (
                  <div className="dropzone-content">
                    <div className="dropzone-icon">
                      <UploadCloud size={24} />
                    </div>
                    <div className="dropzone-text">
                      <strong>Téléversez votre CV (obligatoire pour notification RH) *</strong>
                      <span>Glissez-déposez votre fichier ici ou cliquez pour parcourir (PDF, DOC, DOCX — max 10 Mo)</span>
                    </div>
                  </div>
                ) : (
                  <div className="dropzone-file-preview">
                    <div className="file-info-badge">
                      <File size={20} className="file-icon" />
                      <div>
                        <strong className="file-name">{selectedFile.name}</strong>
                        <span className="file-size">
                          {(selectedFile.size / 1024 / 1024).toFixed(2)} Mo • Fichier prêt pour pièce jointe RH
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeFile();
                      }}
                      className="remove-file-btn"
                      aria-label="Supprimer le fichier"
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Lettre de motivation / Message */}
            <div className="input-group full-width textarea-group">
              <div className="input-icon textarea-icon">
                <FileText size={18} />
              </div>
              <textarea
                name="coverLetter"
                rows={3}
                placeholder="Lettre de motivation ou résumé de vos réalisations marquantes..."
                required
                minLength={CONTACT_LIMITS.MESSAGE_MIN}
                maxLength={CONTACT_LIMITS.MESSAGE_MAX}
                aria-invalid={!!fieldErrors.coverLetter}
                className="input-field textarea-field"
              ></textarea>
            </div>
          </>
        )}

        {/* Submit Row */}
        <div className="form-submit-row">
          <Button
            variant="accent"
            type="submit"
            className="submit-btn"
            disabled={isSubmitting}
            ariaBusy={isSubmitting}
          >
            {isSubmitting ? (
              <>
                <Loader2 size={16} className="submit-spinner" />
                <span>Envoi en cours...</span>
              </>
            ) : (
              <>
                <span>
                  {mode === "general" && "Envoyer mon message"}
                  {mode === "partnership" && "Transmettre la demande de partenariat"}
                  {mode === "career" && "Déposer ma candidature (avec CV)"}
                </span>
                <Send size={16} />
              </>
            )}
          </Button>
        </div>
      </form>

      {/* Retour Visiteur (Succès / Avertissement / Erreur) */}
      {feedback && feedback.type === "success" && (
        <div className="form-success-banner" role="status" aria-live="polite">
          <CheckCircle2 size={24} className="success-icon" />
          <div className="success-banner-body">
            <div className="success-header-row">
              <strong>{feedback.title}</strong>
              {feedback.referenceId && (
                <span className="success-email-tag">Réf. {feedback.referenceId}</span>
              )}
            </div>
            <p>{feedback.description}</p>
          </div>
        </div>
      )}

      {feedback && feedback.type === "warning" && (
        <div className="form-warning-banner" role="alert" aria-live="assertive">
          <AlertTriangle size={24} className="warning-icon" />
          <div className="success-banner-body">
            <div className="success-header-row">
              <strong>{feedback.title}</strong>
              {feedback.referenceId && (
                <span className="warning-ref-tag">Réf. {feedback.referenceId}</span>
              )}
            </div>
            <p>{feedback.description}</p>
          </div>
        </div>
      )}

      {feedback && feedback.type === "error" && (
        <div className="form-error-banner" role="alert" aria-live="assertive">
          <AlertCircle size={24} className="error-icon" />
          <div className="success-banner-body">
            <div className="success-header-row">
              <strong>{feedback.title}</strong>
              {feedback.referenceId && (
                <span className="error-ref-tag">Réf. {feedback.referenceId}</span>
              )}
            </div>
            <p>{feedback.description}</p>
            {Object.keys(fieldErrors).length > 0 && (
              <ul className="form-error-list">
                {Object.entries(fieldErrors).map(([field, message]) => (
                  <li key={field}>{message}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
