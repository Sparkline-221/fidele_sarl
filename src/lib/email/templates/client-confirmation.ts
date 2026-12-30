import "server-only";

import { escapeHtml, extractFirstName } from "@/lib/contact/security";
import type { ContactSubmission, SubmissionMetadata } from "@/lib/contact/types";
import { BRAND_CONFIG } from "@/lib/email/config";
import {
  renderEmailLayout,
  renderKeyValueTable,
  renderPlainTextFooter,
  type KeyValueRow,
} from "@/lib/email/templates/shared";

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

function getClientCopy(submission: ContactSubmission) {
  switch (submission.mode) {
    case "general":
      return {
        subject: "Nous avons bien reçu votre message",
        badge: "Confirmation",
        title: "Merci pour votre message",
        subtitle: "Votre demande a bien été enregistrée par notre équipe.",
        preheader: `Nous avons bien reçu votre message concernant : ${submission.subject}.`,
        intro:
          "Nous vous confirmons la bonne réception de votre message. Un membre de notre équipe l'étudiera avec attention et reviendra vers vous dans les meilleurs délais (sous 24h ouvrées).",
        summaryLabel: "Objet de votre demande",
        summaryValue: submission.subject,
        rows: [
          { label: "Objet", valueHtml: escapeHtml(submission.subject) },
          { label: "Référence", valueHtml: escapeHtml(BRAND_CONFIG.name) },
        ] satisfies KeyValueRow[],
      };
    case "partnership":
      return {
        subject: "Nous avons bien reçu votre demande de partenariat",
        badge: "Partenariat",
        title: "Proposition bien reçue",
        subtitle: "Votre demande a été transmise à notre direction des partenariats.",
        preheader: `Votre proposition de partenariat (${submission.company}) a bien été enregistrée.`,
        intro:
          "Nous vous confirmons la bonne réception de votre proposition de partenariat. Notre direction des partenariats et alliances stratégiques prendra connaissance de votre dossier et reviendra vers vous dans les meilleurs délais.",
        summaryLabel: "Type de partenariat",
        summaryValue: `${submission.partnershipType} — ${submission.company}`,
        rows: [
          { label: "Entreprise", valueHtml: escapeHtml(submission.company) },
          { label: "Secteur", valueHtml: escapeHtml(submission.sector) },
          { label: "Partenariat visé", valueHtml: escapeHtml(submission.partnershipType) },
        ] satisfies KeyValueRow[],
      };
    case "career":
      return {
        subject: "Nous avons bien reçu votre candidature",
        badge: "Recrutement",
        title: "Candidature enregistrée",
        subtitle: "Votre dossier a été transmis au service Recrutement & RH.",
        preheader: `Nous avons bien reçu votre candidature pour le poste : ${submission.position}.`,
        intro:
          "Nous vous confirmons la bonne réception de votre candidature ainsi que de votre CV. Notre équipe Recrutement & RH étudiera votre profil avec attention et vous recontactera dans les meilleurs délais si votre parcours correspond à nos besoins.",
        summaryLabel: "Poste visé",
        summaryValue: submission.position,
        rows: [
          { label: "Poste visé", valueHtml: escapeHtml(submission.position) },
          { label: "Disponibilité", valueHtml: escapeHtml(submission.availability) },
          { label: "CV joint", valueHtml: escapeHtml(submission.cvFilename) },
        ] satisfies KeyValueRow[],
      };
  }
}

/**
 * Builds the visitor confirmation email (responsive HTML + plain text).
 */
export function buildClientConfirmationEmail(
  submission: ContactSubmission,
  metadata: SubmissionMetadata
): RenderedEmail {
  const { colors } = BRAND_CONFIG;
  const firstName = extractFirstName(submission.name);
  const copy = getClientCopy(submission);

  const summaryRows: KeyValueRow[] =
    submission.mode === "general"
      ? [
          { label: "Sujet", valueHtml: escapeHtml(submission.subject) },
          { label: "Date", valueHtml: escapeHtml(metadata.submittedAtFormatted) },
          { label: "Référence", valueHtml: `<span style="font-family:monospace;">${escapeHtml(metadata.referenceId)}</span>` },
        ]
      : [
          ...copy.rows,
          { label: "Date", valueHtml: escapeHtml(metadata.submittedAtFormatted) },
        ];

  const bodyHtml = `
    <p style="margin:0 0 16px 0; font-size:15px; line-height:1.65; color:${colors.ink};">
      Bonjour <strong>${escapeHtml(firstName)}</strong>,
    </p>

    <p style="margin:0 0 16px 0; font-size:15px; line-height:1.65; color:${colors.ink};">
      ${escapeHtml(copy.intro)}
    </p>

    <div style="margin:22px 0 8px 0; font-size:11px; font-weight:700; letter-spacing:0.12em; text-transform:uppercase; color:${colors.accent};">
      Récapitulatif de votre demande
    </div>

    ${renderKeyValueTable(summaryRows)}

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${colors.accentSoft}; border-left:4px solid ${colors.accent}; border-radius:0 12px 12px 0; margin:20px 0;">
      <tr>
        <td style="padding:16px 18px; font-size:13px; line-height:1.6; color:${colors.ink};">
          <strong>Besoin d'échanger rapidement ?</strong><br />
          Notre équipe reste joignable au <a href="tel:+221338214974" style="color:${colors.accent}; text-decoration:none; font-weight:600;">${escapeHtml(BRAND_CONFIG.phone)}</a> ou par e-mail à <a href="mailto:${escapeHtml(BRAND_CONFIG.publicEmail)}" style="color:${colors.accent}; text-decoration:none; font-weight:600;">${escapeHtml(BRAND_CONFIG.publicEmail)}</a>.
        </td>
      </tr>
    </table>

    <p style="margin:24px 0 4px 0; font-size:14px; line-height:1.65; color:${colors.ink};">
      Bien cordialement,
    </p>
    <p style="margin:0; font-size:15px; font-weight:700; color:${colors.deep};">
      L'équipe ${escapeHtml(BRAND_CONFIG.name)}
    </p>
    <p style="margin:2px 0 0 0; font-size:12px; color:${colors.muted};">
      ${escapeHtml(BRAND_CONFIG.sector)} &middot; ${escapeHtml(BRAND_CONFIG.location)}
    </p>
  `;

  const html = renderEmailLayout({
    preheader: copy.preheader,
    badgeText: copy.badge,
    title: copy.title,
    subtitle: copy.subtitle,
    referenceId: metadata.referenceId,
    bodyHtml,
  });

  const text = [
    `Bonjour ${firstName},`,
    "",
    copy.intro,
    "",
    "Récapitulatif de votre demande :",
    `- ${copy.summaryLabel} : ${copy.summaryValue}`,
    ...(submission.mode === "partnership"
      ? [`- Secteur : ${submission.sector}`]
      : submission.mode === "career"
        ? [`- Disponibilité : ${submission.availability}`, `- CV joint : ${submission.cvFilename}`]
        : []),
    `- Date de soumission : ${metadata.submittedAtFormatted}`,
    `- Référence : ${metadata.referenceId}`,
    "",
    `Pour toute précision complémentaire, vous pouvez nous joindre au ${BRAND_CONFIG.phone} ou à ${BRAND_CONFIG.publicEmail}.`,
    "",
    "Bien cordialement,",
    `L'équipe ${BRAND_CONFIG.name}`,
    renderPlainTextFooter(metadata.referenceId),
  ].join("\n");

  return {
    subject: copy.subject,
    html,
    text,
  };
}
