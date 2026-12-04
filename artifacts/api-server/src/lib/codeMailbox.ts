import { ImapFlow } from "imapflow";
import PostalMime from "postal-mime";

// ---------------------------------------------------------------------------
// Reads Netflix mails that the customer Gmail accounts forward into one
// dedicated mailbox, using a Gmail app password over IMAP. No AI, no paid API.
//
// Env:
//   CODE_MAILBOX_USER          the dedicated Gmail address
//   CODE_MAILBOX_APP_PASSWORD  16-letter Google app password for it
// ---------------------------------------------------------------------------

export function mailboxConfigured(): boolean {
  return Boolean(process.env.CODE_MAILBOX_USER && process.env.CODE_MAILBOX_APP_PASSWORD);
}

export function mailboxUser(): string {
  return process.env.CODE_MAILBOX_USER || "";
}

function client() {
  return new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: {
      user: process.env.CODE_MAILBOX_USER!,
      pass: (process.env.CODE_MAILBOX_APP_PASSWORD || "").replace(/\s+/g, ""),
    },
    logger: false,
    socketTimeout: 20_000,
  });
}

export type CodeLookup =
  | { kind: "code"; code: string; receivedAt: Date; subject: string }
  | { kind: "link_only"; receivedAt: Date; subject: string }
  | { kind: "no_mail" }
  | { kind: "no_code"; subject: string };

function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|td|tr|h\d|li)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

// Netflix puts the code on its own line / table cell, e.g. "4821".
// We only accept a number that stands alone on a line, or one that
// directly follows the word "code". We never grab a random number.
export function extractNetflixCode(text: string): string | null {
  const lines = text.split(/\n+/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const year = String(new Date().getFullYear());
  for (const l of lines) {
    const compact = l.replace(/\s/g, "");
    if (/^\d{4,8}$/.test(compact) && compact !== year) return compact;
  }
  const m = text.match(/\bcode\b[^0-9\n]{0,40}?(\d{4,8})\b/i);
  if (m && m[1] !== year) return m[1];
  return null;
}

function recipientMatches(headers: Array<{ key: string; value: string }>, accountEmail: string): boolean {
  const want = accountEmail.toLowerCase();
  return headers.some(h =>
    ["to", "delivered-to", "x-forwarded-to", "x-original-to", "x-forwarded-for", "cc"].includes(h.key.toLowerCase()) &&
    h.value.toLowerCase().includes(want));
}

// Finds the newest Netflix mail sent to `accountEmail` within the window
// and pulls the code out of it.
export async function findNetflixCode(accountEmail: string, lookbackMinutes: number): Promise<CodeLookup> {
  const imap = client();
  await imap.connect();
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      const sinceMs = Date.now() - lookbackMinutes * 60_000;
      // Gmail search: Netflix senders, last day; exact window checked below.
      const uids = await imap.search({ gmraw: "from:netflix.com newer_than:1d" }, { uid: true });
      if (!uids || uids.length === 0) return { kind: "no_mail" };

      const newestFirst = [...uids].sort((a, b) => b - a).slice(0, 40);
      let sawMailForAccount = false;
      let lastSubject = "";
      let linkOnly: CodeLookup | null = null;

      for await (const msg of imap.fetch(newestFirst, { source: true, internalDate: true }, { uid: true })) {
        const when = msg.internalDate ? new Date(msg.internalDate) : new Date(0);
        if (when.getTime() < sinceMs || !msg.source) continue;

        const parsed = await PostalMime.parse(msg.source);
        if (!recipientMatches(parsed.headers as any, accountEmail)) continue;
        sawMailForAccount = true;

        const subject = parsed.subject || "";
        lastSubject = lastSubject || subject;
        const text = [parsed.text || "", parsed.html ? htmlToText(parsed.html) : ""].join("\n");
        const code = extractNetflixCode(text);
        if (code) return { kind: "code", code, receivedAt: when, subject };

        if (!linkOnly && /get\s*code|yes,?\s*this\s*was\s*me|temporary access/i.test(text + " " + subject)) {
          linkOnly = { kind: "link_only", receivedAt: when, subject };
        }
      }

      if (linkOnly) return linkOnly;
      return sawMailForAccount ? { kind: "no_code", subject: lastSubject } : { kind: "no_mail" };
    } finally {
      lock.release();
    }
  } finally {
    await imap.logout().catch(() => {});
  }
}

// Used by the admin "test connection" button.
export async function mailboxHealth(): Promise<{ ok: boolean; netflixMailsLast24h?: number; error?: string }> {
  if (!mailboxConfigured()) return { ok: false, error: "CODE_MAILBOX_USER / CODE_MAILBOX_APP_PASSWORD not set on the server." };
  const imap = client();
  try {
    await imap.connect();
    const lock = await imap.getMailboxLock("INBOX");
    try {
      const uids = await imap.search({ gmraw: "from:netflix.com newer_than:1d" }, { uid: true });
      return { ok: true, netflixMailsLast24h: uids ? uids.length : 0 };
    } finally {
      lock.release();
    }
  } catch (err: any) {
    const msg = String(err?.responseText || err?.message || err);
    return { ok: false, error: /auth|credential|password/i.test(msg) ? "Login failed. Check the Gmail address and app password." : msg };
  } finally {
    await imap.logout().catch(() => {});
  }
}
