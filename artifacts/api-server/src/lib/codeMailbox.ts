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

// ---------------------------------------------------------------------------
// Admin search: list recent Netflix mails (optionally only for some accounts)
// with the code (if any) and the action buttons' links from the original mail.
// ---------------------------------------------------------------------------

export interface MailLink { label: string; url: string }
export interface NetflixMail {
  uid: number;
  receivedAt: string;
  account: string;
  subject: string;
  kind: "sign_in_code" | "temporary_access" | "household" | "password_reset" | "other";
  code: string | null;
  links: MailLink[];
}

const BUTTON_LABEL = /get\s*code|yes,?\s*this\s*was\s*me|update\s*(netflix\s*)?household|confirm|verify|send\s*code|watch\s*temporarily|i'?m\s*traveling|it\s*was\s*me|approve/i;

function decodeEntities(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&#x2F;/gi, "/").replace(/&#47;/g, "/").replace(/&quot;/g, '"');
}

export function extractActionLinks(html: string): MailLink[] {
  const out: MailLink[] = [];
  const seen = new Set<string>();
  const re = /<a\b[^>]*?href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const url = decodeEntities(m[1].trim());
    const label = m[2].replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
    if (!label || !BUTTON_LABEL.test(label)) continue;
    let host = "";
    try { host = new URL(url).hostname; } catch { continue; }
    if (!/(^|\.)netflix\.com$/i.test(host)) continue; // only real Netflix links
    if (seen.has(url)) continue;
    seen.add(url);
    out.push({ label, url });
  }
  return out;
}

function classify(subject: string, text: string): NetflixMail["kind"] {
  const s = `${subject} ${text}`.toLowerCase();
  if (/household/.test(s)) return "household";
  if (/temporary access|travel/.test(s)) return "temporary_access";
  if (/reset.*password|password.*reset/.test(s)) return "password_reset";
  if (/sign[- ]?in code|code to sign in|enter this code/.test(s)) return "sign_in_code";
  return "other";
}

function accountFromHeaders(headers: Array<{ key: string; value: string }>, wanted: string[]): string {
  const vals = headers
    .filter(h => ["to", "x-forwarded-to", "x-original-to", "delivered-to"].includes(h.key.toLowerCase()))
    .map(h => h.value.toLowerCase());
  for (const w of wanted) if (vals.some(v => v.includes(w))) return w;
  const to = headers.find(h => h.key.toLowerCase() === "to")?.value || "";
  const em = to.match(/[a-z0-9._%+-]+@[a-z0-9.-]+/i);
  return em ? em[0].toLowerCase() : "";
}

export async function searchNetflixMails(opts: { accounts?: string[]; hours: number; limit?: number }): Promise<NetflixMail[]> {
  const accounts = (opts.accounts || []).map(a => a.trim().toLowerCase()).filter(Boolean);
  const hours = Math.max(1, Math.min(72, Math.round(opts.hours)));
  const limit = Math.max(1, Math.min(60, opts.limit ?? 30));
  const imap = client();
  await imap.connect();
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      const toPart = accounts.length ? ` {${accounts.map(a => `to:${a}`).join(" ")}}` : "";
      const uids = await imap.search({ gmraw: `from:netflix.com newer_than:${Math.ceil(hours / 24)}d${toPart}` }, { uid: true });
      if (!uids || uids.length === 0) return [];
      const sinceMs = Date.now() - hours * 3600_000;
      const pick = [...uids].sort((a, b) => b - a).slice(0, limit * 2);
      const out: NetflixMail[] = [];
      for await (const msg of imap.fetch(pick, { source: true, internalDate: true }, { uid: true })) {
        const when = msg.internalDate ? new Date(msg.internalDate) : new Date(0);
        if (when.getTime() < sinceMs || !msg.source) continue;
        const parsed = await PostalMime.parse(msg.source);
        const headers = parsed.headers as any as Array<{ key: string; value: string }>;
        if (accounts.length && !accounts.some(a => recipientMatches(headers, a))) continue;
        const html = parsed.html || "";
        const text = [parsed.text || "", html ? htmlToText(html) : ""].join("\n");
        const subject = parsed.subject || "";
        out.push({
          uid: msg.uid,
          receivedAt: when.toISOString(),
          account: accountFromHeaders(headers, accounts),
          subject,
          kind: classify(subject, text),
          code: extractNetflixCode(text),
          links: extractActionLinks(html),
        });
      }
      return out.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, limit);
    } finally {
      lock.release();
    }
  } finally {
    await imap.logout().catch(() => {});
  }
}
