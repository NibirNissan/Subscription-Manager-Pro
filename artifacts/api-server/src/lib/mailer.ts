import nodemailer from "nodemailer";

function getTransporter() {
  const email = process.env.SMTP_EMAIL;
  const password = process.env.SMTP_PASSWORD;

  if (!email || !password) {
    throw new Error("SMTP_EMAIL and SMTP_PASSWORD environment variables are required.");
  }

  return nodemailer.createTransport({
    host: "smtp.hostinger.com",
    port: 465,
    secure: true,
    auth: { user: email, pass: password },
  });
}

export async function sendOtpEmail(to: string, otp: string, businessName?: string): Promise<void> {
  const transporter = getTransporter();
  const from = process.env.SMTP_EMAIL!;

  const subject = "Your Password Reset OTP – The Subspot Pro";
  const html = `
    <div style="font-family: 'Segoe UI', Arial, sans-serif; background: #0B0F1A; color: #e2e8f0; padding: 40px 20px; max-width: 480px; margin: 0 auto; border-radius: 16px;">
      <div style="text-align: center; margin-bottom: 32px;">
        <h1 style="color: #6366f1; font-size: 24px; margin: 0 0 4px;">The Subspot Pro</h1>
        <p style="color: #64748b; font-size: 13px; margin: 0;">Password Reset Request</p>
      </div>

      <p style="color: #94a3b8; font-size: 15px; line-height: 1.6;">
        Hi${businessName ? ` <strong style="color: #e2e8f0;">${businessName}</strong>` : ""},<br/>
        We received a request to reset your password. Use the OTP below to continue.
      </p>

      <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 32px; text-align: center; margin: 28px 0;">
        <p style="color: #64748b; font-size: 12px; letter-spacing: 2px; text-transform: uppercase; margin: 0 0 12px;">Your One-Time Password</p>
        <div style="font-size: 42px; font-weight: 800; letter-spacing: 16px; color: #6366f1; font-family: 'Courier New', monospace;">${otp}</div>
        <p style="color: #64748b; font-size: 12px; margin: 16px 0 0;">Expires in <strong style="color: #f59e0b;">10 minutes</strong></p>
      </div>

      <p style="color: #64748b; font-size: 13px; line-height: 1.6;">
        If you did not request a password reset, please ignore this email. Your account is safe.
      </p>

      <hr style="border: none; border-top: 1px solid #1e293b; margin: 28px 0;" />
      <p style="color: #475569; font-size: 11px; text-align: center; margin: 0;">
        &copy; ${new Date().getFullYear()} The Subspot Pro &nbsp;|&nbsp; Powered by Nibir Nissan
      </p>
    </div>
  `;

  await transporter.sendMail({ from, to, subject, html });
}
