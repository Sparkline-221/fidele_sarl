import "server-only";

import { escapeHtml } from "@/lib/contact/security";
import { BRAND_CONFIG } from "@/lib/email/config";

export interface EmailLayoutOptions {
  preheader: string;
  badgeText: string;
  title: string;
  subtitle?: string;
  referenceId: string;
  bodyHtml: string;
}

export interface KeyValueRow {
  label: string;
  valueHtml: string;
}

/**
 * Renders a table-based, mobile-responsive HTML email layout strictly matching FIDELE SARL branding.
 */
export function renderEmailLayout(options: EmailLayoutOptions): string {
  const { colors } = BRAND_CONFIG;
  const year = new Date().getUTCFullYear();

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="x-apple-disable-message-reformatting" />
  <title>${escapeHtml(options.title)} — ${escapeHtml(BRAND_CONFIG.name)}</title>
  <style type="text/css">
    body, table, td, a { -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
    table, td { mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
    img { -ms-interpolation-mode: bicubic; border: 0; height: auto; line-height: 100%; outline: none; text-decoration: none; }
    body { margin: 0 !important; padding: 0 !important; width: 100% !important; background-color: ${colors.paper}; }
    @media only screen and (max-width: 620px) {
      .email-container { width: 100% !important; max-width: 100% !important; }
      .email-outer-pad { padding: 16px 12px !important; }
      .email-card-pad { padding: 24px 20px !important; }
      .email-header-pad { padding: 24px 20px !important; }
      .email-title { font-size: 22px !important; line-height: 1.25 !important; }
      .kv-label { display: block !important; width: 100% !important; padding-bottom: 2px !important; }
      .kv-value { display: block !important; width: 100% !important; padding-top: 0 !important; padding-bottom: 12px !important; }
      .cta-btn { display: block !important; width: 100% !important; text-align: center !important; box-sizing: border-box !important; }
    }
  </style>
</head>
<body style="margin:0; padding:0; background-color:${colors.paper}; font-family:'DM Sans','Segoe UI',Roboto,Helvetica,Arial,sans-serif; color:${colors.ink};">
  <!-- Hidden preheader text -->
  <div style="display:none; font-size:1px; color:${colors.paper}; line-height:1px; max-height:0px; max-width:0px; opacity:0; overflow:hidden; mso-hide:all;">
    ${escapeHtml(options.preheader)}
  </div>

  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${colors.paper};">
    <tr>
      <td align="center" class="email-outer-pad" style="padding:36px 16px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="600" class="email-container" style="width:600px; max-width:600px; background-color:${colors.white}; border-radius:20px; overflow:hidden; border:1px solid ${colors.line}; box-shadow:0 12px 36px rgba(20,25,22,0.08);">

          <!-- Brand accent bar -->
          <tr>
            <td style="padding:0; font-size:0; line-height:0;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td width="76%" style="height:5px; background-color:${colors.accent}; font-size:0; line-height:0;">&nbsp;</td>
                  <td width="24%" style="height:5px; background-color:${colors.greenAccent}; font-size:0; line-height:0;">&nbsp;</td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Dark executive brand header -->
          <tr>
            <td class="email-header-pad" style="background-color:${colors.deep}; padding:32px 36px;">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td valign="middle">
                    <div style="font-size:20px; font-weight:700; letter-spacing:0.12em; color:${colors.white}; line-height:1.15;">
                      ${escapeHtml(BRAND_CONFIG.name)}
                    </div>
                    <div style="font-size:11px; letter-spacing:0.16em; text-transform:uppercase; color:${colors.accentLight}; margin-top:5px;">
                      ${escapeHtml(BRAND_CONFIG.sector)}
                    </div>
                  </td>
                  <td align="right" valign="middle">
                    <span style="display:inline-block; padding:6px 12px; border-radius:999px; background-color:rgba(77,163,255,0.16); border:1px solid rgba(77,163,255,0.38); color:${colors.white}; font-size:11px; font-weight:600; letter-spacing:0.04em; white-space:nowrap;">
                      ${escapeHtml(options.badgeText)}
                    </span>
                  </td>
                </tr>
              </table>

              <h1 class="email-title" style="margin:24px 0 0 0; font-size:26px; font-weight:700; line-height:1.25; color:${colors.white}; letter-spacing:-0.02em;">
                ${escapeHtml(options.title)}
              </h1>
              ${
                options.subtitle
                  ? `<p style="margin:10px 0 0 0; font-size:14px; line-height:1.6; color:rgba(255,255,255,0.78);">${escapeHtml(options.subtitle)}</p>`
                  : ""
              }
            </td>
          </tr>

          <!-- Main Body -->
          <tr>
            <td class="email-card-pad" style="padding:32px 36px; background-color:${colors.white};">
              ${options.bodyHtml}
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td class="email-card-pad" style="padding:24px 36px; background-color:${colors.subtleBg}; border-top:1px solid ${colors.line};">
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
                <tr>
                  <td style="font-size:12px; line-height:1.65; color:${colors.muted};">
                    <strong style="color:${colors.ink};">${escapeHtml(BRAND_CONFIG.name)}</strong> — <em style="font-family:Georgia,'Times New Roman',serif;">${escapeHtml(BRAND_CONFIG.tagline)}</em><br />
                    ${escapeHtml(BRAND_CONFIG.location)} &middot; Tél. : <a href="tel:+221338214974" style="color:${colors.accent}; text-decoration:none; font-weight:600;">${escapeHtml(BRAND_CONFIG.phone)}</a> &middot; <a href="mailto:${escapeHtml(BRAND_CONFIG.publicEmail)}" style="color:${colors.accent}; text-decoration:none; font-weight:600;">${escapeHtml(BRAND_CONFIG.publicEmail)}</a>
                  </td>
                </tr>
                <tr>
                  <td style="padding-top:12px; font-size:11px; line-height:1.5; color:${colors.muted};">
                    Référence dossier : <strong style="color:${colors.ink}; font-family:monospace; font-size:11px;">${escapeHtml(options.referenceId)}</strong><br />
                    &copy; ${year} ${escapeHtml(BRAND_CONFIG.name)}. Tous droits réservés.
                  </td>
                </tr>
              </table>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Renders an aligned key-value summary table inside an email card.
 */
export function renderKeyValueTable(rows: KeyValueRow[]): string {
  const { colors } = BRAND_CONFIG;
  const rowsHtml = rows
    .map(
      (row, index) => `
      <tr>
        <td class="kv-label" valign="top" width="36%" style="padding:${index === 0 ? "0" : "12px"} 12px ${index === rows.length - 1 ? "0" : "12px"} 0; font-size:12px; font-weight:600; text-transform:uppercase; letter-spacing:0.05em; color:${colors.muted}; ${index < rows.length - 1 ? `border-bottom:1px solid ${colors.line};` : ""}">
          ${escapeHtml(row.label)}
        </td>
        <td class="kv-value" valign="top" width="64%" style="padding:${index === 0 ? "0" : "12px"} 0 ${index === rows.length - 1 ? "0" : "12px"} 0; font-size:14px; line-height:1.55; color:${colors.ink}; font-weight:500; word-break:break-word; ${index < rows.length - 1 ? `border-bottom:1px solid ${colors.line};` : ""}">
          ${row.valueHtml}
        </td>
      </tr>`
    )
    .join("");

  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="background-color:${colors.subtleBg}; border:1px solid ${colors.line}; border-radius:14px; margin:20px 0;">
    <tr>
      <td style="padding:20px 22px;">
        <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
          ${rowsHtml}
        </table>
      </td>
    </tr>
  </table>`;
}

/**
 * Standard plain-text footer for deliverability and text-only email clients.
 */
export function renderPlainTextFooter(referenceId: string): string {
  return [
    "",
    "--",
    `${BRAND_CONFIG.name} — ${BRAND_CONFIG.tagline}`,
    `${BRAND_CONFIG.sector}`,
    `${BRAND_CONFIG.location} | Tél. : ${BRAND_CONFIG.phone} | E-mail : ${BRAND_CONFIG.publicEmail}`,
    `Référence : ${referenceId}`,
  ].join("\n");
}
