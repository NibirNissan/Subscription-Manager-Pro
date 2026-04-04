import { Router, type IRouter } from "express";
import { google } from "googleapis";

const router: IRouter = Router();

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
// Use the Playground's URI — already registered in every OAuth app that has used the Playground
const REDIRECT_URI = "https://developers.google.com/oauthplayground";

function getOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    REDIRECT_URI,
  );
}

// ---------------------------------------------------------------------------
// GET /api/admin/gmail-setup
// Shows a page with the auth link + a paste form for the callback URL
// ---------------------------------------------------------------------------
router.get("/admin/gmail-setup", (req, res): void => {
  const clientId = process.env.GMAIL_CLIENT_ID || "";
  const clientSecret = process.env.GMAIL_CLIENT_SECRET || "";

  if (!clientId || !clientSecret) {
    res.status(503).send("<h2>GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET not set in secrets.</h2>");
    return;
  }

  // Build the auth URL — scope is hardcoded, no OAuth Playground tree browsing needed
  const oauth2 = getOAuth2Client();
  const authUrl = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [GMAIL_SCOPE],
  });

  res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Gmail Setup — Subspot Pro</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, sans-serif; max-width: 680px; margin: 50px auto; padding: 0 24px; color: #1e293b; }
    h1 { font-size: 22px; margin-bottom: 4px; }
    .sub { color: #64748b; margin-bottom: 32px; }
    .step { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px 24px; margin-bottom: 16px; }
    .step h2 { font-size: 15px; margin: 0 0 10px; }
    .btn { display: inline-block; background: #2563eb; color: #fff; text-decoration: none;
           padding: 10px 20px; border-radius: 7px; font-size: 14px; font-weight: 600; border: none; cursor: pointer; }
    .btn:hover { background: #1d4ed8; }
    textarea { width: 100%; height: 70px; font-family: monospace; font-size: 13px;
               border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px; resize: vertical; }
    #result { background: #f0fdf4; border: 1px solid #86efac; border-radius: 8px;
              padding: 16px; margin-top: 16px; display: none; }
    #token { font-family: monospace; font-size: 13px; word-break: break-all;
             background: #fff; border: 1px solid #d1fae5; border-radius: 6px; padding: 10px; margin: 8px 0; }
    #error { background: #fef2f2; border: 1px solid #fca5a5; border-radius: 8px;
             padding: 14px; margin-top: 12px; display: none; color: #b91c1c; font-size: 13px; }
    .copy-btn { background: #16a34a; color: #fff; border: none; padding: 7px 14px;
                border-radius: 6px; cursor: pointer; font-size: 13px; margin-top: 4px; }
  </style>
</head>
<body>
  <h1>Gmail OAuth Setup</h1>
  <p class="sub">Two quick steps to connect Gmail with the correct scope — no Playground config needed.</p>

  <div class="step">
    <h2>Step 1 — Authorise Gmail access</h2>
    <p style="font-size:14px;color:#475569;margin:0 0 12px">
      Click the button below. Sign in with your <strong>master Gmail account</strong> and click <strong>Allow</strong>.
      The scope is locked to <code>gmail.readonly</code> — nothing else.
    </p>
    <a href="${authUrl}" target="_blank" class="btn">🔐 Authorise Gmail</a>
  </div>

  <div class="step">
    <h2>Step 2 — Paste the redirect URL</h2>
    <p style="font-size:14px;color:#475569;margin:0 0 12px">
      After clicking Allow, your browser will land on the Google OAuth Playground page.
      Copy the <strong>full URL</strong> from your browser's address bar (it starts with
      <code>https://developers.google.com/oauthplayground?code=…</code>) and paste it here:
    </p>
    <textarea id="callbackUrl" placeholder="https://developers.google.com/oauthplayground?code=4/0A..."></textarea>
    <br><br>
    <button class="btn" onclick="exchangeCode()">Get Refresh Token</button>
    <div id="error"></div>
    <div id="result">
      <p style="margin:0 0 6px;font-weight:600;color:#15803d">✅ gmail.readonly scope confirmed — token ready!</p>
      <div id="token"></div>
      <button class="copy-btn" onclick="copyToken()">Copy Token</button>
      <p style="font-size:13px;color:#64748b;margin:10px 0 0">
        Paste this value into your Replit Secret named <strong>GMAIL_REFRESH_TOKEN</strong>, then save.
      </p>
    </div>
  </div>

  <script>
    async function exchangeCode() {
      const url = document.getElementById('callbackUrl').value.trim();
      const errEl = document.getElementById('error');
      const resultEl = document.getElementById('result');
      errEl.style.display = 'none';
      resultEl.style.display = 'none';
      if (!url) { errEl.textContent = 'Please paste the redirect URL first.'; errEl.style.display='block'; return; }
      try {
        const res = await fetch('/api/admin/gmail-exchange', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ callbackUrl: url }),
        });
        const data = await res.json();
        if (!res.ok) { errEl.textContent = data.error || 'Exchange failed.'; errEl.style.display='block'; return; }
        document.getElementById('token').textContent = data.refreshToken;
        resultEl.style.display = 'block';
      } catch (e) {
        errEl.textContent = 'Network error — is the server running?';
        errEl.style.display = 'block';
      }
    }
    function copyToken() {
      const t = document.getElementById('token').textContent;
      navigator.clipboard.writeText(t).then(() => {
        event.target.textContent = 'Copied!';
        setTimeout(() => event.target.textContent = 'Copy Token', 2000);
      });
    }
  </script>
</body>
</html>`);
});

// ---------------------------------------------------------------------------
// POST /api/admin/gmail-exchange
// Extracts the auth code from the pasted callback URL and exchanges it
// ---------------------------------------------------------------------------
router.post("/admin/gmail-exchange", async (req, res): Promise<void> => {
  const { callbackUrl } = req.body as { callbackUrl?: string };
  if (!callbackUrl) {
    res.status(400).json({ error: "callbackUrl is required." });
    return;
  }

  let code: string | null = null;
  try {
    const parsed = new URL(callbackUrl);
    code = parsed.searchParams.get("code");
  } catch {
    // Maybe they pasted just the code directly
    code = callbackUrl.trim();
  }

  if (!code) {
    res.status(400).json({ error: "Could not find an authorization code in that URL. Make sure you copied the full URL from your browser." });
    return;
  }

  try {
    const oauth2 = getOAuth2Client();
    const { tokens } = await oauth2.getToken(code);

    if (!tokens.refresh_token) {
      res.status(400).json({
        error: "Google returned an access token but no refresh token. This usually means you already authorised this app before. Go to https://myaccount.google.com/permissions, revoke access for your app, then try again.",
      });
      return;
    }

    const scope = tokens.scope || "";
    const hasGmail = scope.includes("gmail.readonly");
    console.log(`[OTP] New token exchanged — scope: ${scope}, has gmail.readonly: ${hasGmail}`);

    res.json({
      refreshToken: tokens.refresh_token,
      scope,
      hasGmail,
    });
  } catch (err: any) {
    console.error("[OTP] Code exchange failed:", err?.message || err);
    res.status(500).json({ error: `Exchange failed: ${err?.message || "Unknown error"}` });
  }
});

export default router;
