import "server-only";

import {
  buildMailtoUrl,
  escapeHtml,
  extractFirstName,
  formatMultilineHtml,
} from "@/lib/contact/security";
import type { ContactSubmission, SubmissionMetadata } from "@/lib/contact/types";
import { BRAND_CONFIG } from "@/lib/email/config";
import {
  renderEmailLayout,
  renderKeyValueTable,
  renderPlainTextFooter,
  type KeyValueRow,
} from "@/lib/email/templates/shared";
import type { RenderedEmail } from "@/lib/email/templates/client-confirmation";

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function getAdminCopy(submission: ContactSubmission) {
  switch (submission.mode) {
    case "general":
      return {
        subject: `Nouvelle demande de contact – ${BRAND_CONFIG.name}`,
        badge: "Contact Général",
        title: "Nouvelle demande de contact",
        subtitle: `Objet : ${submission.subject}`,
        replySubject: `Re: ${submission.subject} – ${BRAND_CONFIG.name}`,
        messageTitle: "Message complet",
        messageBody: submission.message,
      };
    case "partnership":
      return {
        subject: `Nouvelle demande de partenariat – ${BRAND_CONFIG.name}`,
        badge: "Partenariat",
        title: "Nouvelle proposition de partenariat",
        subtitle: `${submission.company} — ${submission.partnershipType}`,
        replySubject: `Re: Partenariat ${submission.company} – ${BRAND_CONFIG.name}`,
        messageTitle: "Détails de la proposition",
        messageBody: submission.details,
      };
    case "career":
      return {
        subject: `Nouvelle candidature – ${BRAND_CONFIG.name}`,
        badge: "Recrutement",
        title: "Nouvelle candidature reçue",
        subtitle: `Poste visé : ${submission.position}`,
        replySubject: `Re: Candidature ${submission.position} – ${BRAND_CONFIG.name}`,
        messageTitle: "Lettre de motivation",
        messageBody: submission.coverLetter,
      };
  }
}

/**
 * Builds the internal admin notification email with clear hierarchy and mailto reply button.
 */
export function buildAdminNotificationEmail(
  submission: ContactSubmission,
  metadata: SubmissionMetadata
): RenderedEmail {
  const { colors } = BRAND_CONFIG;
  const copy = getAdminCopy(submission);
  const firstName = extractFirstName(submission.name);
  const mailtoUrl = buildMailtoUrl(submission.email, copy.replySubject);
  const safePhoneHref = `tel:${submission.phone.replace(/[^\d+]/g, "")}`;

  const rows: KeyValueRow[] = [
    { label: "Nom complet", valueHtml: `<strong>${escapeHtml(submission.name)}</strong>` },
    {
      label: "Adresse e-mail",
      valueHtml: `<a href="mailto:${escapeHtml(encodeURIComponent(submission.email).replace(/%40/g, "@"))}" style="color:${colors.accent}; text-decoration:none; font-weight:600;">${escapeHtml(submission.email)}</a>`,
    },
    {
      label: "Téléphone",
      valueHtml: submission.phone
        ? `<a href="${escapeHtml(safePhoneHref)}" style="color:${colors.accent}; text-decoration:none; font-weight:600;">${escapeHtml(submission.phone)}</a>`
        : `<span style="color:${colors.muted};">Non renseigné</span>`,
    },
  ];

  if (submission.mode === "general") {
    rows.push({ label: "Sujet", valueHtml: escapeHtml(submission.subject) });
  } else if (submission.mode === "partnership") {
    rows.push(
      { label: "Entreprise", valueHtml: escapeHtml(submission.company) },
      { label: "Secteur d'activité", valueHtml: escapeHtml(submission.sector) },
      { label: "Type de partenariat", valueHtml: escapeHtml(submission.partnershipType) }
    );
  } else {
    rows.push(
      { label: "Poste visé", valueHtml: escapeHtml(submission.position) },
      { label: "Disponibilité", valueHtml: escapeHtml(submission.availability) },
      {
        label: "CV en pièce jointe",
        valueHtml: `<strong>${escapeHtml(submission.cvFilename)}</strong> <span style="color:${colors.muted}; font-size:12px;">(${escapeHtml(formatFileSize(submission.cvSizeBytes))})</span>`,
      }
    );
  }

  rows.push({
    label: "Soumis le",
    valueHtml: escapeHtml(metadata.submittedAtFormatted),
  });

  const bodyHtml = `
    <p style="margin:0 0 8px 0; font-size:14px; line-height:1.6; color:${colors.muted};">
      Une nouvelle demande vient d'être soumise depuis le formulaire du site internet.
    </p>

    <div style="margin:20px 0 4px 0; font-size:11px; font-weight:700; letter-spacing:0.12em; text-transform:uppercase; color:${colors.accent};">
      Informations du visiteur
    </div>

    ${renderKeyValueTable(rows)}

    <div style="margin:24px 0 10px 0; font-size:11px; font-weight:700; letter-spacing:0.12em; text-transform:uppercase; color:${colors.accent};">
      ${escapeHtml(copy.messageTitle)}
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${colors.white}; border:1px solid ${colors.line}; border-left:4px solid ${colors.accent}; border-radius:0 12px 12px 0;">
      <tr>
        <td style="padding:20px 22px; font-size:14px; line-height:1.7; color:${colors.ink}; word-break:break-word;">
          ${formatMultilineHtml(copy.messageBody)}
        </td>
      </tr>
    </table>

    <!-- Reply CTA Button -->
    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0 8px 0;">
      <tr>
        <td align="center" style="border-radius:10px; background-color:${colors.accent};">
          <a href="${escapeHtml(mailtoUrl)}" class="cta-btn" style="display:inline-block; padding:14px 26px; font-size:14px; font-weight:700; color:${colors.white}; text-decoration:none; border-radius:10px; letter-spacing:0.01em;">
            Répondre à ${escapeHtml(firstName)}
          </a>
        </td>
      </tr>
    </table>

    <p style="margin:10px 0 0 0; font-size:12px; line-height:1.55; color:${colors.muted};">
      Astuce : vous pouvez également répondre directement à cet e-mail — l'adresse <strong style="color:${colors.ink};">${escapeHtml(submission.email)}</strong> est configurée en <em>Reply-To</em>.
    </p>
  `;

  const html = renderEmailLayout({
    preheader: `${submission.name} (${submission.email}) — ${copy.subtitle}`,
    badgeText: copy.badge,
    title: copy.title,
    subtitle: copy.subtitle,
    referenceId: metadata.referenceId,
    bodyHtml,
  });

  const textLines = [
    copy.title.toUpperCase(),
    `Référence : ${metadata.referenceId}`,
    `Date : ${metadata.submittedAtFormatted}`,
    "",
    "--- Informations du visiteur ---",
    `Nom complet : ${submission.name}`,
    `E-mail : ${submission.email}`,
    `Téléphone : ${submission.phone || "Non renseigné"}`,
    ...(submission.mode === "general"
      ? [`Sujet : ${submission.subject}`]
      : submission.mode === "partnership"
        ? [
            `Entreprise : ${submission.company}`,
            `Secteur d'activité : ${submission.sector}`,
            `Type de partenariat : ${submission.partnershipType}`,
          ]
        : [
            `Poste visé : ${submission.position}`,
            `Disponibilité : ${submission.availability}`,
            `CV joint : ${submission.cvFilename} (${formatFileSize(submission.cvSizeBytes)})`,
          ]),
    "",
    `--- ${copy.messageTitle} ---`,
    copy.messageBody,
    "",
    `Répondre au client : ${mailtoUrl}`,
    renderPlainTextFooter(metadata.referenceId),
  ];

  return {
    subject: copy.subject,
    html,
    text: textLines.join("\n"),
  };
}
