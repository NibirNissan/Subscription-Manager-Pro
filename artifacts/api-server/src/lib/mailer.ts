import { Resend } from "resend";

const FROM_ADDRESS = "The Subspot Pro <support@support.thesubspot.com>";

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

  const logoHtml = logoUrl
    ? `<img src="${logoUrl}" alt="${businessName}" style="max-height:48px;max-width:160px;object-fit:contain;display:block;margin:0 auto 12px;" />`
    : `<div style="display:inline-block;background:rgba(99,102,241,0.15);border:1px solid rgba(99,102,241,0.3);border-radius:14px;padding:10px 18px;margin-bottom:16px;"><span style="font-size:20px;font-weight:900;color:#a5b4fc;letter-spacing:-0.5px;">${businessName}</span></div>`;

  const badgeHtml = isNewCustomer
    ? `<p style="margin:0;color:#34d399;font-size:12px;font-weight:600;letter-spacing:3px;text-transform:uppercase;">✦ New Subscription</p>`
    : `<p style="margin:0;color:#6366f1;font-size:12px;font-weight:600;letter-spacing:3px;text-transform:uppercase;">Subscription Invoice</p>`;

  const greetingHtml = isNewCustomer
    ? `<p style="color:#94a3b8;font-size:15px;line-height:1.7;margin:0 0 8px;">
        Welcome aboard, <strong style="color:#e2e8f0;">${customerName}</strong>!
      </p>
      <p style="color:#94a3b8;font-size:15px;line-height:1.7;margin:0 0 24px;">
        Your <strong style="color:#a5b4fc;">${product}</strong> subscription has been activated. Everything is set up and ready to go. Below are your account details — please save them somewhere safe.
      </p>`
    : `<p style="color:#94a3b8;font-size:15px;line-height:1.7;margin:0 0 8px;">
        Hi <strong style="color:#e2e8f0;">${customerName}</strong>,
      </p>
      <p style="color:#94a3b8;font-size:15px;line-height:1.7;margin:0 0 24px;">
        Your <strong style="color:#a5b4fc;">${product}</strong> subscription has been successfully renewed. Thank you for staying with <strong style="color:#e2e8f0;">${businessName}</strong>!
      </p>`;

  const credentialsLabel = isNewCustomer ? "Login Credentials" : "Current Credentials";

  const hasCredentials = (accountEmail && accountEmail.trim()) || (accountPassword && accountPassword.trim());

  const credentialsHtml = hasCredentials ? `
    <tr>
      <td style="padding:0 40px 28px;">
        <table width="100%" cellpadding="0" cellspacing="0" style="background:#080c1a;border:1px solid rgba(99,102,241,0.25);border-radius:16px;overflow:hidden;">
          <tr>
            <td style="padding:16px 24px;border-bottom:1px solid rgba(255,255,255,0.05);">
              <p style="color:#6366f1;font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;margin:0 0 2px;">🔑 ${credentialsLabel}</p>
            </td>
          </tr>
          ${accountEmail && accountEmail.trim() ? `
          <tr>
            <td style="padding:16px 24px;border-bottom:1px solid rgba(255,255,255,0.05);">
              <p style="color:#475569;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">Account Email</p>
              <p style="color:#e2e8f0;font-size:15px;font-weight:600;margin:0;font-family:'Courier New',monospace;">${accountEmail.trim()}</p>
            </td>
          </tr>` : ""}
          ${accountPassword && accountPassword.trim() ? `
          <tr>
            <td style="padding:16px 24px;border-bottom:1px solid rgba(255,255,255,0.05);">
              <p style="color:#475569;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">Password</p>
              <p style="color:#a5b4fc;font-size:16px;font-weight:700;margin:0;font-family:'Courier New',monospace;letter-spacing:2px;">${accountPassword.trim()}</p>
            </td>
          </tr>` : ""}
          ${profileName && profileName.trim() ? `
          <tr>
            <td style="padding:16px 24px;border-bottom:1px solid rgba(255,255,255,0.05);">
              <p style="color:#475569;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">Profile / Slot</p>
              <p style="color:#e2e8f0;font-size:15px;font-weight:600;margin:0;">${profileName.trim()}</p>
            </td>
          </tr>` : ""}
          <tr>
            <td style="padding:14px 24px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:2px 12px 2px 10px;background:rgba(239,68,68,0.12);border:1px solid rgba(239,68,68,0.25);border-radius:8px;">
                    <p style="color:#fca5a5;font-size:12px;font-weight:600;margin:0;">⚠️ Please do not change the password — doing so will cancel your subscription.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>` : "";

  const html = `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>${subject}</title>
    </head>
    <body style="margin:0;padding:0;background:#080c1a;font-family:'Segoe UI',Arial,sans-serif;">
      <table width="100%" cellpadding="0" cellspacing="0" style="background:#080c1a;padding:48px 16px;">
        <tr>
          <td align="center">
            <table width="480" cellpadding="0" cellspacing="0" style="background:#0f1629;border-radius:20px;border:1px solid rgba(99,102,241,0.2);overflow:hidden;max-width:480px;width:100%;">

              <!-- Header -->
              <tr>
                <td style="background:linear-gradient(135deg,#1e1b4b,#1a1035);padding:36px 40px 28px;text-align:center;border-bottom:1px solid rgba(99,102,241,0.15);">
                  ${logoHtml}
                  ${badgeHtml}
                </td>
              </tr>

              <!-- Greeting -->
              <tr>
                <td style="padding:32px 40px 24px;">
                  ${greetingHtml}
                </td>
              </tr>

              <!-- Subscription Details Card -->
              <tr>
                <td style="padding:0 40px 28px;">
                  <table width="100%" cellpadding="0" cellspacing="0" style="background:#080c1a;border:1px solid rgba(99,102,241,0.2);border-radius:16px;overflow:hidden;">
                    <tr>
                      <td style="padding:16px 24px 0;">
                        <p style="color:#6366f1;font-size:11px;font-weight:700;letter-spacing:2.5px;text-transform:uppercase;margin:0 0 2px;">📋 Subscription Details</p>
                      </td>
                    </tr>
                    <tr>
                      <td style="padding:12px 24px;border-bottom:1px solid rgba(255,255,255,0.05);">
                        <p style="color:#475569;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 4px;">Product</p>
                        <p style="color:#e2e8f0;font-size:15px;font-weight:600;margin:0;">${product}</p>
                      </td>
                    </tr>
                    ${price !== undefined && price > 0 ? `
                    <tr>
                      <td style="padding:12px 24px;border-bottom:1px solid rgba(255,255,255,0.05);">
                        <p style="color:#475569;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 4px;">Amount Paid</p>
                        <p style="color:#34d399;font-size:18px;font-weight:700;margin:0;">৳${price.toFixed(2)}</p>
                      </td>
                    </tr>` : ""}
                    <tr>
                      <td style="padding:12px 24px;">
                        <p style="color:#475569;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 4px;">${isNewCustomer ? "Next Renewal Date" : "Valid Until"}</p>
                        <p style="color:#a5b4fc;font-size:15px;font-weight:600;margin:0;">${formattedExpiry}</p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Credentials Card -->
              ${credentialsHtml}

              <!-- Closing -->
              <tr>
                <td style="padding:0 40px 32px;text-align:center;">
                  <p style="color:#64748b;font-size:13px;line-height:1.7;margin:0;">
                    Enjoy your <strong style="color:#a5b4fc;">${product}</strong> until <strong style="color:#e2e8f0;">${formattedExpiry}</strong>.<br/>
                    If you have any questions, just reply to this email.
                  </p>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background:#080c1a;border-top:1px solid rgba(255,255,255,0.05);padding:20px 40px;text-align:center;">
                  <p style="color:#334155;font-size:11px;margin:0;">
                    &copy; ${new Date().getFullYear()} ${businessName} &nbsp;&bull;&nbsp; support@thesubspot.com
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;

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
