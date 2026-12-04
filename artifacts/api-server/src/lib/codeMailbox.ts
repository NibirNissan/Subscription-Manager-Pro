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

// Subject decides first; the body is only a fallback. (Sign-in mails also
// say "don't share this code outside your household", so the body alone
// would misclassify them.)
function classifyText(t: string): NetflixMail["kind"] | null {
  if (/sign[- ]?in code|code to sign in|enter this code/.test(t)) return "sign_in_code";
  if (/temporary access|travel/.test(t)) return "temporary_access";
  if (/household/.test(t)) return "household";
  if (/reset.*password|password.*reset/.test(t)) return "password_reset";
  return null;
}

function classify(subject: string, text: string): NetflixMail["kind"] {
  return classifyText(subject.toLowerCase()) || classifyText(text.toLowerCase()) || "other";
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

export async function searchNetflixMails(opts: { accounts?: string[]; hours?: number; minutes?: number; limit?: number }): Promise<NetflixMail[]> {
  const accounts = (opts.accounts || []).map(a => a.trim().toLowerCase()).filter(Boolean);
  const minutes = Math.max(1, Math.min(72 * 60, Math.round(opts.minutes ?? (opts.hours ?? 24) * 60)));
  const hours = Math.ceil(minutes / 60);
  const limit = Math.max(1, Math.min(60, opts.limit ?? 30));
  const imap = client();
  await imap.connect();
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      const toPart = accounts.length ? ` {${accounts.map(a => `to:${a}`).join(" ")}}` : "";
      const uids = await imap.search({ gmraw: `from:netflix.com newer_than:${Math.ceil(hours / 24)}d${toPart}` }, { uid: true });
      if (!uids || uids.length === 0) return [];
      const sinceMs = Date.now() - minutes * 60_000;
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

// ---------------------------------------------------------------------------
// Two kinds of request, picked by the customer or admin:
//   sign_in   -> the 4-digit sign-in code written in the mail
//   household -> the household / temporary-access mail; its button link
// ---------------------------------------------------------------------------
export type CodeKind = "sign_in" | "household";

export function mailMatchesKind(m: NetflixMail, kind: CodeKind): boolean {
  if (kind === "household") return m.kind === "household" || m.kind === "temporary_access";
  return m.kind === "sign_in_code" || (m.kind === "other" && Boolean(m.code));
}

export type CodeLookup =
  | { kind: "code"; code: string; receivedAt: string; subject: string }
  | { kind: "links"; links: MailLink[]; code: string | null; receivedAt: string; subject: string }
  | { kind: "no_mail" };

export async function findLatest(accountEmail: string, lookbackMinutes: number, kind: CodeKind): Promise<CodeLookup> {
  const mails = await searchNetflixMails({ accounts: [accountEmail], minutes: lookbackMinutes, limit: 20 });
  const m = mails.find(x => mailMatchesKind(x, kind));
  if (!m) return { kind: "no_mail" };
  if (kind === "sign_in" && m.code) return { kind: "code", code: m.code, receivedAt: m.receivedAt, subject: m.subject };
  if (kind === "household") return { kind: "links", links: m.links, code: m.code, receivedAt: m.receivedAt, subject: m.subject };
  return { kind: "no_mail" };
}

// ---------------------------------------------------------------------------
// Forwarding overview: which Netflix accounts have sent mail into the mailbox
// (by original To address), how many and when last. Headers only, so fast.
// ---------------------------------------------------------------------------
export interface ForwardedAccount { account: string; count: number; lastAt: string }

export async function forwardedAccounts(days: number): Promise<{ total: number; accounts: ForwardedAccount[] }> {
  const imap = client();
  await imap.connect();
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      const uids = await imap.search({ gmraw: `from:netflix.com newer_than:${Math.max(1, Math.min(90, Math.round(days)))}d` }, { uid: true });
      if (!uids || uids.length === 0) return { total: 0, accounts: [] };
      const pick = [...uids].sort((a, b) => b - a).slice(0, 3000);
      const map = new Map<string, ForwardedAccount>();
      for await (const msg of imap.fetch(pick, { envelope: true, internalDate: true }, { uid: true })) {
        const when = msg.internalDate ? new Date(msg.internalDate).toISOString() : "";
        const tos = (msg.envelope?.to || []).map(a => (a.address || "").toLowerCase()).filter(Boolean);
        for (const t of tos.length ? tos : ["unknown"]) {
          const cur = map.get(t) || { account: t, count: 0, lastAt: "" };
          cur.count += 1;
          if (when > cur.lastAt) cur.lastAt = when;
          map.set(t, cur);
        }
      }
      return { total: pick.length, accounts: [...map.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt)) };
    } finally {
      lock.release();
    }
  } finally {
    await imap.logout().catch(() => {});
  }
}
