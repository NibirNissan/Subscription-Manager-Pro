import { Resend } from "resend";

const FROM_ADDRESS = "The Subspot Pro <support@support.thesubspot.com>";

// Public link to the customer portal. Set PUBLIC_APP_URL on Render if the
// domain changes again; no code change needed.
export const PUBLIC_APP_URL = (process.env.PUBLIC_APP_URL || "https://subspotpro.nibirnissan.com").replace(/\/$/, "");
const PORTAL_URL = `${PUBLIC_APP_URL}/customer`;

// Each seller's own portal link (super admin keeps the short /customer link).
export function portalUrlForSeller(seller: any): string {
  if (!seller || seller.isSuperAdmin) return PORTAL_URL;
  const slug = seller.brandSlug || seller.username;
  return slug ? `${PUBLIC_APP_URL}/portal/${encodeURIComponent(slug)}` : PORTAL_URL;
}

function getResend(): Resend {
  const apiKey = process.env.RESEND_API_KEY;
  console.log("[Resend] API Key exists:", !!apiKey);
  if (!apiKey) {
    console.error("[Resend] ❌ RESEND_API_KEY is missing from environment variables.");
    throw new Error("RESEND_API_KEY environment variable is required.");
  }
  return new Resend(apiKey);
}

export interface InvoiceEmailData {
  customerName: string;
  product: string;
  profileName?: string;
  expiryDate: string;
  price?: number;
  businessName: string;
  logoUrl?: string;
  accountEmail?: string;
  accountPassword?: string;
  isNewCustomer?: boolean;
  portalUrl?: string;
}

export async function sendInvoiceEmail(to: string, data: InvoiceEmailData): Promise<void> {
  const resend = getResend();
  const {
    customerName,
    product,
    profileName,
    expiryDate,
    price,
    businessName,
    logoUrl,
    accountEmail,
    accountPassword,
    isNewCustomer = false,
  } = data;

  const subject = isNewCustomer
    ? `Welcome to ${businessName}! 🎉 Your ${product} is Ready`
    : `Subscription Renewed for ${product}`;

  const formattedExpiry = new Date(expiryDate).toLocaleDateString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
  });

  const logoHtml = logoUrl && /^https?:\/\//i.test(logoUrl) // email apps block data: images
    ? `<img src="${logoUrl}" alt="${businessName}" style="max-height:52px;max-width:180px;object-fit:contain;display:block;margin:0 auto 20px;" />`
    : `<div style="display:inline-block;background:linear-gradient(135deg,rgba(99,102,241,0.2),rgba(139,92,246,0.15));border:1px solid rgba(139,92,246,0.35);border-radius:16px;padding:10px 22px;margin-bottom:20px;"><span style="font-size:20px;font-weight:900;color:#c4b5fd;letter-spacing:-0.5px;">${businessName}</span></div>`;

  const credentialsLabel = isNewCustomer ? "Login Credentials" : "Your Credentials";
  const hasCredentials = (accountEmail && accountEmail.trim()) || (accountPassword && accountPassword.trim());

  const credentialsHtml = hasCredentials ? `
    <!-- Credentials Card -->
    <tr>
      <td style="padding:0 28px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:rgba(255,255,255,0.025);border:1px solid rgba(139,92,246,0.22);border-radius:18px;overflow:hidden;">
          <tr>
            <td style="padding:13px 22px 11px;background:rgba(139,92,246,0.1);border-bottom:1px solid rgba(139,92,246,0.13);">
              <p style="margin:0;font-size:10px;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;color:#a78bfa;">🔑 ${credentialsLabel}</p>
            </td>
          </tr>
          ${accountEmail && accountEmail.trim() ? `
          <tr>
            <td style="padding:14px 22px;border-bottom:1px solid rgba(255,255,255,0.04);">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#475569;">Account Email</p>
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="background:rgba(99,102,241,0.08);border:1px solid rgba(99,102,241,0.2);border-radius:10px;padding:10px 14px;">
                    <p style="margin:0;font-size:14px;font-weight:600;color:#e2e8f0;font-family:'Courier New',Courier,monospace;word-break:break-all;">${accountEmail.trim()}</p>
                  </td>
                  <td style="width:32px;vertical-align:middle;text-align:center;padding-left:8px;">
                    <div style="width:28px;height:28px;background:rgba(99,102,241,0.15);border:1px solid rgba(99,102,241,0.25);border-radius:7px;text-align:center;line-height:28px;font-size:13px;">📋</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>` : ""}
          ${accountPassword && accountPassword.trim() ? `
          <tr>
            <td style="padding:14px 22px;border-bottom:1px solid rgba(255,255,255,0.04);">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#475569;">Password</p>
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="background:rgba(139,92,246,0.1);border:1px solid rgba(139,92,246,0.25);border-radius:10px;padding:10px 14px;">
                    <p style="margin:0;font-size:15px;font-weight:800;color:#c4b5fd;font-family:'Courier New',Courier,monospace;letter-spacing:2px;">${accountPassword.trim()}</p>
                  </td>
                  <td style="width:32px;vertical-align:middle;text-align:center;padding-left:8px;">
                    <div style="width:28px;height:28px;background:rgba(139,92,246,0.15);border:1px solid rgba(139,92,246,0.25);border-radius:7px;text-align:center;line-height:28px;font-size:13px;">📋</div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>` : ""}
          ${profileName && profileName.trim() ? `
          <tr>
            <td style="padding:14px 22px;border-bottom:1px solid rgba(255,255,255,0.04);">
              <p style="margin:0 0 4px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#475569;">Profile / Slot</p>
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:rgba(52,211,153,0.08);border:1px solid rgba(52,211,153,0.2);border-radius:8px;padding:6px 14px;">
                    <p style="margin:0;font-size:14px;font-weight:700;color:#6ee7b7;">📺 ${profileName.trim()}</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>` : ""}
          <tr>
            <td style="padding:12px 22px 14px;">
              <table role="presentation" cellpadding="0" cellspacing="0" width="100%">
                <tr>
                  <td style="background:rgba(239,68,68,0.08);border:1px solid rgba(239,68,68,0.2);border-radius:9px;padding:9px 14px;">
                    <p style="margin:0;font-size:12px;font-weight:600;color:#fca5a5;line-height:1.5;">⚠️ Do not change the password — it will cancel your subscription.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>` : "";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>${subject}</title>
  <style>
    @media only screen and (max-width:600px){
      .ew{width:100%!important;}
      .ep{padding:28px 18px!important;}
      .ecp{padding:0 14px 20px!important;}
    }
  </style>
</head>
<body style="margin:0;padding:0;background-color:#06071a;font-family:'Segoe UI',Helvetica,Arial,sans-serif;">

<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#06071a;padding:44px 16px;">
  <tr>
    <td align="center">

      <!-- ═══ MAIN CARD ═══ -->
      <table role="presentation" class="ew" width="520" cellpadding="0" cellspacing="0"
             style="max-width:520px;width:100%;background:#0c0f22;border-radius:24px;border:1px solid rgba(139,92,246,0.28);overflow:hidden;">

        <!-- TOP GRADIENT STRIPE -->
        <tr>
          <td style="height:4px;background:linear-gradient(90deg,#4f46e5,#7c3aed,#a78bfa,#818cf8);font-size:0;line-height:0;">&nbsp;</td>
        </tr>

        <!-- ─── HEADER ─── -->
        <tr>
          <td style="padding:38px 40px 30px;text-align:center;background:linear-gradient(170deg,#14104a 0%,#0e1038 50%,#0c0f22 100%);">
            ${logoHtml}
            <!-- Headline -->
            <h1 style="margin:0 0 6px;font-size:30px;font-weight:900;letter-spacing:-0.5px;color:#c4b5fd;">${isNewCustomer ? "Welcome Aboard! 🎉" : "Subscription Renewed ✦"}</h1>
            <p style="margin:0;font-size:12px;font-weight:600;color:rgba(148,163,184,0.6);letter-spacing:2.5px;text-transform:uppercase;">${isNewCustomer ? "New Activation Confirmed" : "Thank you for staying with us"}</p>
          </td>
        </tr>

        <!-- HEADER SEPARATOR -->
        <tr>
          <td style="font-size:0;line-height:0;">
            <div style="height:1px;background:linear-gradient(90deg,transparent,rgba(139,92,246,0.35),transparent);"></div>
          </td>
        </tr>

        <!-- ─── GREETING ─── -->
        <tr>
          <td class="ep" style="padding:28px 36px 22px;">
            <p style="color:#94a3b8;font-size:15px;line-height:1.75;margin:0 0 6px;">
              ${isNewCustomer ? "Welcome aboard," : "Hi,"} <strong style="color:#e2e8f0;">${customerName}</strong>!
            </p>
            <p style="color:#64748b;font-size:14px;line-height:1.75;margin:0;">
              ${isNewCustomer
                ? `Your <strong style="color:#a5b4fc;">${product}</strong> subscription is now active and ready to use. Your login details are below — please keep them safe.`
                : `Your <strong style="color:#a5b4fc;">${product}</strong> subscription has been successfully renewed. We're glad to have you with <strong style="color:#c4b5fd;">${businessName}</strong>!`}
            </p>
          </td>
        </tr>

        <!-- ─── SUBSCRIPTION DETAILS CARD ─── -->
        <tr>
          <td class="ecp" style="padding:0 28px 24px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                   style="background:rgba(255,255,255,0.03);border:1px solid rgba(99,102,241,0.22);border-radius:18px;overflow:hidden;">
              <!-- Card Header -->
              <tr>
                <td style="padding:13px 22px 11px;background:rgba(99,102,241,0.09);border-bottom:1px solid rgba(99,102,241,0.13);">
                  <p style="margin:0;font-size:10px;font-weight:800;letter-spacing:2.5px;text-transform:uppercase;color:#818cf8;">📋 Subscription Details</p>
                </td>
              </tr>
              <!-- Product -->
              <tr>
                <td style="padding:14px 22px;border-bottom:1px solid rgba(255,255,255,0.04);">
                  <p style="margin:0 0 3px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#334155;">Product</p>
                  <p style="margin:0;font-size:17px;font-weight:800;color:#e2e8f0;">${product}</p>
                </td>
              </tr>
              ${price !== undefined && price > 0 ? `
              <!-- Amount Paid -->
              <tr>
                <td style="padding:14px 22px;border-bottom:1px solid rgba(255,255,255,0.04);">
                  <p style="margin:0 0 3px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#334155;">Amount Paid</p>
                  <p style="margin:0;font-size:22px;font-weight:900;color:#34d399;">৳${price.toFixed(2)}</p>
                </td>
              </tr>` : ""}
              <!-- Valid Until -->
              <tr>
                <td style="padding:14px 22px 16px;">
                  <p style="margin:0 0 6px;font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#334155;">${isNewCustomer ? "Next Renewal Date" : "Valid Until"}</p>
                  <table role="presentation" cellpadding="0" cellspacing="0">
                    <tr>
                      <td style="background:rgba(99,102,241,0.13);border:1px solid rgba(99,102,241,0.28);border-radius:10px;padding:7px 16px;">
                        <p style="margin:0;font-size:14px;font-weight:700;color:#a5b4fc;">📅 ${formattedExpiry}</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        ${credentialsHtml}

        <!-- ─── CTA BUTTON ─── -->
        <tr>
          <td style="padding:4px 28px 28px;text-align:center;">
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
              <tr>
                <td style="border-radius:14px;background:linear-gradient(135deg,#6366f1 0%,#8b5cf6 100%);">
                  <a href="${data.portalUrl || PORTAL_URL}" target="_blank"
                     style="display:inline-block;padding:14px 40px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;letter-spacing:0.3px;">
                    &#9654;&nbsp; Access Your Portal
                  </a>
                </td>
              </tr>
            </table>
          </td>
        </tr>

        <!-- ─── CLOSING NOTE ─── -->
        <tr>
          <td style="padding:0 36px 28px;text-align:center;">
            <p style="color:#334155;font-size:13px;line-height:1.7;margin:0;">
              Enjoy <strong style="color:#818cf8;">${product}</strong> until <strong style="color:#cbd5e1;">${formattedExpiry}</strong>.<br/>
              Reply to this email anytime if you have questions.
            </p>
          </td>
        </tr>

        <!-- FOOTER SEPARATOR -->
        <tr>
          <td style="padding:0 36px;">
            <div style="height:1px;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.06),transparent);"></div>
          </td>
        </tr>

        <!-- ─── FOOTER ─── -->
        <tr>
          <td style="padding:22px 36px 26px;text-align:center;background:rgba(0,0,0,0.18);">
            <p style="margin:0 0 14px;font-size:13px;color:#475569;">
              Need help?&nbsp;
              <a href="mailto:support@thesubspot.com" style="color:#818cf8;text-decoration:none;font-weight:600;">Contact Support</a>
            </p>
            <!-- Social Icons -->
            <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 16px;">
              <tr>
                <td style="padding:0 5px;">
                  <a href="https://wa.me/8801887706971" title="WhatsApp"
                     style="display:inline-block;width:34px;height:34px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:50%;text-align:center;line-height:34px;text-decoration:none;font-size:16px;">💬</a>
                </td>
                <td style="padding:0 5px;">
                  <a href="${data.portalUrl || PORTAL_URL}" title="Portal"
                     style="display:inline-block;width:34px;height:34px;background:rgba(99,102,241,0.13);border:1px solid rgba(99,102,241,0.28);border-radius:50%;text-align:center;line-height:34px;text-decoration:none;font-size:15px;">🌐</a>
                </td>
                <td style="padding:0 5px;">
                  <a href="mailto:support@thesubspot.com" title="Email"
                     style="display:inline-block;width:34px;height:34px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);border-radius:50%;text-align:center;line-height:34px;text-decoration:none;font-size:16px;">✉️</a>
                </td>
              </tr>
            </table>
            <p style="margin:0;font-size:11px;color:#1e2640;">&copy; ${new Date().getFullYear()} ${businessName} &nbsp;&bull;&nbsp; support@thesubspot.com</p>
          </td>
        </tr>

        <!-- BOTTOM GRADIENT STRIPE -->
        <tr>
          <td style="height:3px;background:linear-gradient(90deg,#7c3aed,#6366f1,#a78bfa,#4f46e5);font-size:0;line-height:0;">&nbsp;</td>
        </tr>

      </table>
    </td>
  </tr>
</table>

</body>
</html>`;

  try {
    const { data: resData, error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject,
      html,
    });

    if (error) {
      console.error("[Resend] Invoice email error:", error);
      return;
    }

    console.log(`[Resend] ✅ Invoice email sent to ${to} — ID: ${resData?.id}`);
  } catch (err) {
    console.error("[Resend] Invoice email exception:", err);
  }
}

export async function sendOtpEmail(to: string, otp: string, businessName?: string): Promise<void> {
  const resend = getResend();

  console.log("[Resend] FROM address:", FROM_ADDRESS);
  console.log("[Resend] TO address:", to);

  const subject = `${otp} is your verification code`;

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>Password Reset OTP</title>
    </head>
    <body style="margin:0;padding:0;background:#080c1a;font-family:'Segoe UI',Arial,sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#080c1a;padding:48px 16px;">
        <tr>
          <td align="center">
            <table width="480" cellpadding="0" cellspacing="0" style="background:#0f1629;border-radius:20px;border:1px solid rgba(99,102,241,0.2);overflow:hidden;max-width:480px;width:100%;">

              <!-- Header -->
              <tr>
                <td style="background:linear-gradient(135deg,#1e1b4b,#1a1035);padding:36px 40px 28px;text-align:center;border-bottom:1px solid rgba(99,102,241,0.15);">
                  <div style="display:inline-block;background:rgba(99,102,241,0.15);border:1px solid rgba(99,102,241,0.3);border-radius:14px;padding:10px 18px;margin-bottom:16px;">
                    <span style="font-size:22px;font-weight:900;color:#a5b4fc;letter-spacing:-0.5px;">The Subspot Pro</span>
                  </div>
                  <p style="margin:0;color:#6366f1;font-size:12px;font-weight:600;letter-spacing:3px;text-transform:uppercase;">Password Reset Request</p>
                </td>
              </tr>

              <!-- Body -->
              <tr>
                <td style="padding:36px 40px;">
                  <p style="color:#94a3b8;font-size:15px;line-height:1.7;margin:0 0 24px;">
                    Hi${businessName ? ` <strong style="color:#e2e8f0;">${businessName}</strong>` : ""},<br/>
                    We received a request to reset your password. Use the verification code below to continue. <strong style="color:#f1f5f9;">Do not share this code with anyone.</strong>
                  </p>

                  <!-- OTP Box -->
                  <div style="background:#080c1a;border:2px solid rgba(99,102,241,0.4);border-radius:16px;padding:36px 28px;text-align:center;margin:0 0 28px;">
                    <p style="color:#6366f1;font-size:11px;font-weight:700;letter-spacing:3px;text-transform:uppercase;margin:0 0 16px;">Your One-Time Password</p>
                    <div style="font-size:48px;font-weight:900;letter-spacing:18px;color:#a5b4fc;font-family:'Courier New',monospace;text-indent:18px;">${otp}</div>
                    <div style="margin-top:18px;display:inline-block;background:rgba(245,158,11,0.1);border:1px solid rgba(245,158,11,0.25);border-radius:8px;padding:6px 16px;">
                      <p style="color:#f59e0b;font-size:12px;font-weight:600;margin:0;">&#x23F1; Expires in 10 minutes</p>
                    </div>
                  </div>

                  <p style="color:#64748b;font-size:13px;line-height:1.7;margin:0;">
                    Your password reset code is <strong>${otp}</strong>. This code will expire in 10 minutes. If you didn't request this, please ignore this email.
                  </p>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background:#080c1a;border-top:1px solid rgba(255,255,255,0.05);padding:20px 40px;text-align:center;">
                  <p style="color:#334155;font-size:11px;margin:0;">
                    &copy; ${new Date().getFullYear()} The Subspot Pro &nbsp;&bull;&nbsp; support@thesubspot.com
                  </p>
                  <p style="color:#1e293b;font-size:10px;margin:6px 0 0;">Powered by Nibir Nissan</p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

  console.log("[Resend] Attempting to send OTP email...");

  try {
    const { data, error } = await resend.emails.send({
      from: FROM_ADDRESS,
      to,
      subject,
      html,
    });

    if (error) {
      console.error("RESEND_ERROR:", error);
      throw new Error(error.message || "Resend API returned an error.");
    }

    console.log("[Resend] ✅ Email sent successfully — Response data:", JSON.stringify(data));
    console.log("[Resend] ✅ Email ID:", data?.id);
  } catch (err: unknown) {
    console.error("RESEND_ERROR:", err);
    throw err;
  }
}

/** Reminder to a seller that their Subspot Pro plan ends soon (SaaS Network > Platform > Reminders). */
export async function sendPlanReminderEmail(to: string, data: { businessName: string; daysLeft: number; planEndsAt: Date; isTrial: boolean }): Promise<void> {
  const resend = getResend();
  const when = data.planEndsAt.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
  const what = data.isTrial ? "free trial" : "plan";
  const subject = data.daysLeft <= 1
    ? `Your Subspot Pro ${what} ends tomorrow`
    : `Your Subspot Pro ${what} ends in ${data.daysLeft} days`;
  const html = `
  <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;color:#0f172a">
    <h2 style="margin:0 0 12px">Hi ${escapeHtml(data.businessName)},</h2>
    <p>Your Subspot Pro ${what} ends on <b>${when}</b> (${data.daysLeft} day${data.daysLeft === 1 ? "" : "s"} left).</p>
    <p>Renew now so your dashboard, reminders and customer portal keep working without a break.</p>
    <p style="margin:24px 0"><a href="${PUBLIC_APP_URL}/pricing" style="background:#f97316;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none;font-weight:bold">Renew my plan</a></p>
    <p style="color:#64748b;font-size:12px">You get this email because your account uses Subspot Pro.</p>
  </div>`;
  const { error } = await resend.emails.send({ from: FROM_ADDRESS, to, subject, html });
  if (error) throw new Error(error.message);
}

function escapeHtml(s: string): string {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
