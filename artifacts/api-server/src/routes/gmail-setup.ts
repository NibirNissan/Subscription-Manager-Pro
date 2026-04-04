import { Router, type IRouter } from "express";
import { google } from "googleapis";

const router: IRouter = Router();

const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
const REDIRECT_PATH = "/api/admin/gmail-callback";

function getOAuth2Client() {
  return new google.auth.OAuth2(
    process.env.GMAIL_CLIENT_ID,
    process.env.GMAIL_CLIENT_SECRET,
    `https://${process.env.REPLIT_DEV_DOMAIN}${REDIRECT_PATH}`,
  );
}

// ---------------------------------------------------------------------------
// Step 1: GET /api/admin/gmail-setup
// Redirect the user to Google's consent page with the exact gmail.readonly scope
// ---------------------------------------------------------------------------
router.get("/admin/gmail-setup", (req, res): void => {
  if (!process.env.GMAIL_CLIENT_ID || !process.env.GMAIL_CLIENT_SECRET) {
    res.status(503).send("GMAIL_CLIENT_ID / GMAIL_CLIENT_SECRET not set.");
    return;
  }
  const oauth2 = getOAuth2Client();
  const url = oauth2.generateAuthUrl({
    access_type: "offline",
    prompt: "consent",
    scope: [GMAIL_SCOPE],
  });
  res.redirect(url);
});

// ---------------------------------------------------------------------------
// Step 2: GET /api/admin/gmail-callback
// Google redirects here after approval — exchange code for tokens and display
// ---------------------------------------------------------------------------
router.get("/admin/gmail-callback", async (req, res): Promise<void> => {
  const code = req.query.code as string | undefined;
  if (!code) {
    res.status(400).send("Missing authorization code.");
    return;
  }
  try {
    const oauth2 = getOAuth2Client();
    const { tokens } = await oauth2.getToken(code);
    const refreshToken = tokens.refresh_token || "";
    const scope = tokens.scope || "";

    const hasCorrectScope = scope.includes("gmail.readonly");

    res.send(`<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Gmail Setup</title>
  <style>
    body { font-family: sans-serif; max-width: 700px; margin: 60px auto; padding: 0 20px; }
    .ok  { color: #16a34a; font-weight: bold; }
    .bad { color: #dc2626; font-weight: bold; }
    .box { background: #f1f5f9; border: 1px solid #cbd5e1; border-radius: 8px;
           padding: 16px; font-family: monospace; word-break: break-all; font-size: 14px; }
    button { margin-top: 10px; padding: 8px 16px; cursor: pointer; }
    h2 { margin-top: 0; }
  </style>
</head>
<body>
  <h2>Gmail OAuth Setup</h2>
  ${hasCorrectScope
    ? `<p class="ok">✅ gmail.readonly scope confirmed!</p>`
    : `<p class="bad">❌ Wrong scope: ${scope}</p>`}
  <p><strong>Scopes granted:</strong> ${scope || "(none)"}</p>
  ${refreshToken
    ? `<p>Copy the refresh token below and save it as <code>GMAIL_REFRESH_TOKEN</code> in your Replit Secrets:</p>
       <div class="box" id="token">${refreshToken}</div>
       <button onclick="navigator.clipboard.writeText(document.getElementById('token').innerText).then(()=>this.innerText='Copied!')">Copy Token</button>`
    : `<p style="color:#dc2626">⚠️ No refresh token returned. This usually means the token already exists for this client — try revoking access at <a href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a> and then re-authorising.</p>`}
  <hr>
  <p style="color:#64748b;font-size:13px">You can close this tab after copying the token.</p>
</body>
</html>`);
  } catch (err: any) {
    res.status(500).send(`Error exchanging code: ${err?.message || err}`);
  }
});

export default router;
