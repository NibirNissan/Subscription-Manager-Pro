import { ImapFlow } from "imapflow";
import PostalMime from "postal-mime";
import { HouseholdCodeSettings, MailboxAccount } from "../models/HouseholdCode";
import { decrypt } from "./crypto";

// ---------------------------------------------------------------------------
// Reads Netflix mails that the customer Gmail accounts forward into one
// dedicated mailbox, using a Gmail app password over IMAP. No AI, no paid API.
//
// The mailbox can be set in two places:
//   1. Admin page (Netflix Code -> Master mailbox), saved encrypted in the DB
//   2. Render env CODE_MAILBOX_USER + CODE_MAILBOX_APP_PASSWORD
// The admin page setting wins when both exist.
// ---------------------------------------------------------------------------

export interface MailboxCreds { user: string; pass: string; source: "portal" | "render" }

let cache: { at: number; creds: MailboxCreds | null } | null = null;

export function clearMailboxCache() { cache = null; mastersCache = null; }

export async function getMailboxCreds(): Promise<MailboxCreds | null> {
  if (cache && Date.now() - cache.at < 60_000) return cache.creds;
  let creds: MailboxCreds | null = null;
  try {
    const doc: any = await HouseholdCodeSettings.findOne({ key: "default" }).select("mailboxUser mailboxPassEnc").lean();
    if (doc?.mailboxUser && doc?.mailboxPassEnc) {
      creds = { user: doc.mailboxUser, pass: decrypt(doc.mailboxPassEnc), source: "portal" };
    }
  } catch (err: any) {
    console.error("[code] could not read saved mailbox:", err?.message || err);
  }
  if (!creds && process.env.CODE_MAILBOX_USER && process.env.CODE_MAILBOX_APP_PASSWORD) {
    creds = { user: process.env.CODE_MAILBOX_USER, pass: process.env.CODE_MAILBOX_APP_PASSWORD, source: "render" };
  }
  cache = { at: Date.now(), creds };
  return creds;
}

// ---------------------------------------------------------------------------
// Several master mailboxes. "primary" is the original one (portal-saved or
// Render env). Extra ones are added from the admin page.
// ---------------------------------------------------------------------------
export interface Master { id: string; label: string; user: string; pass: string; source: "portal" | "render" | "extra"; enabled: boolean }

let mastersCache: { at: number; list: Master[] } | null = null;

export async function getMasters(includeDisabled = false): Promise<Master[]> {
  if (!mastersCache || Date.now() - mastersCache.at > 60_000) {
    const list: Master[] = [];
    const primary = await getMailboxCreds();
    let doc: any = null;
    try { doc = await HouseholdCodeSettings.findOne({ key: "default" }).select("mailboxLabel extraMailboxes").lean(); } catch { /* ignore */ }
    if (primary) list.push({ id: "primary", label: doc?.mailboxLabel || "Master 1", user: primary.user.toLowerCase(), pass: primary.pass, source: primary.source, enabled: true });
    for (const m of (doc?.extraMailboxes || []) as any[]) {
      let pass = "";
      try { pass = decrypt(m.passEnc); } catch { continue; }
      list.push({ id: String(m.id), label: m.label || m.user, user: String(m.user).toLowerCase(), pass, source: "extra", enabled: m.enabled !== false });
    }
    mastersCache = { at: Date.now(), list };
  }
  return includeDisabled ? mastersCache.list : mastersCache.list.filter(m => m.enabled);
}

export function clearMastersCache() { mastersCache = null; cache = null; }

export async function mailboxConfigured(): Promise<boolean> {
  return (await getMasters()).length > 0;
}

/** Remember which master a Netflix Gmail's mail arrives in (manual rows win). */
async function learnMaster(account: string, masterId: string, seenAt?: Date) {
  if (!account || !masterId) return;
  try {
    await MailboxAccount.updateOne(
      { account, source: { $ne: "manual" } },
      { $set: { masterId, source: "auto", lastSeenAt: seenAt || new Date(), updatedAt: new Date() } },
      { upsert: true },
    );
  } catch { /* duplicate key when a manual row exists: fine */ }
}

export async function assignedMasters(accounts: string[]): Promise<Map<string, string>> {
  const rows = (await MailboxAccount.find({ account: { $in: accounts } }).lean()) as any[];
  return new Map(rows.map(r => [r.account, r.masterId]));
}

export async function mailboxInfo(): Promise<{ user: string; source: "portal" | "render" | "" ; renderSet: boolean }> {
  const c = await getMailboxCreds();
  return {
    user: c?.user || "",
    source: c?.source || "",
    renderSet: Boolean(process.env.CODE_MAILBOX_USER && process.env.CODE_MAILBOX_APP_PASSWORD),
  };
}

function makeClient(user: string, pass: string) {
  return new ImapFlow({
    host: "imap.gmail.com",
    port: 993,
    secure: true,
    auth: { user: user.trim(), pass: pass.replace(/\s+/g, "") },
    logger: false,
    socketTimeout: 20_000,
  });
}

function masterClient(m: Master) {
  return makeClient(m.user, m.pass);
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

function loginError(err: any): string {
  const msg = String(err?.responseText || err?.message || err);
  return /auth|credential|password|invalid/i.test(msg) ? "Login failed. Check the Gmail address and app password." : msg;
}

async function countNetflix(imap: ImapFlow): Promise<number> {
  const lock = await imap.getMailboxLock("INBOX");
  try {
    const uids = await imap.search({ gmraw: "from:netflix.com newer_than:1d" }, { uid: true });
    return uids ? uids.length : 0;
  } finally {
    lock.release();
  }
}

// Used by the admin "test connection" button.
export async function mailboxHealth(masterId = "primary"): Promise<{ ok: boolean; netflixMailsLast24h?: number; error?: string }> {
  const m = (await getMasters(true)).find(x => x.id === masterId);
  if (!m) return { ok: false, error: "Master mailbox is not set yet." };
  return testLogin(m.user, m.pass);
}

// Try a login with the given address + app password (before saving it).
export async function testLogin(user: string, pass: string): Promise<{ ok: boolean; netflixMailsLast24h?: number; error?: string }> {
  const imap = makeClient(user, pass);
  try {
    await imap.connect();
    return { ok: true, netflixMailsLast24h: await countNetflix(imap) };
  } catch (err: any) {
    return { ok: false, error: loginError(err) };
  } finally {
    await imap.logout().catch(() => {});
  }
}

// ---------------------------------------------------------------------------
// Gmail forwarding confirmations. When a Netflix Gmail adds the master
// mailbox as a forwarding address, Google mails a confirmation code + link to
// the master mailbox. We read those so the admin does not have to log in.
// ---------------------------------------------------------------------------
export interface ForwardConfirmation { from: string; code: string; link: string; receivedAt: string; master?: string; masterId?: string }

export async function forwardConfirmations(days = 3, masterId = ""): Promise<ForwardConfirmation[]> {
  const masters = (await getMasters()).filter(m => !masterId || m.id === masterId);
  const lists = await Promise.all(masters.map(m => forwardConfirmationsIn(m, days).catch(err => {
    console.error(`[code] confirmations ${m.label}:`, err?.message || err);
    return [] as ForwardConfirmation[];
  })));
  return lists.flat().sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
}

async function forwardConfirmationsIn(master: Master, days: number): Promise<ForwardConfirmation[]> {
  const imap = masterClient(master);
  await imap.connect();
  try {
    const lock = await imap.getMailboxLock("INBOX");
    try {
      const uids = await imap.search({ gmraw: `from:forwarding-noreply@google.com newer_than:${Math.max(1, Math.min(30, days))}d` }, { uid: true });
      if (!uids || uids.length === 0) return [];
      const pick = [...uids].sort((a, b) => b - a).slice(0, 40);
      const out: ForwardConfirmation[] = [];
      const seen = new Set<string>();
      for await (const msg of imap.fetch(pick, { source: true, internalDate: true }, { uid: true })) {
        if (!msg.source) continue;
        const parsed = await PostalMime.parse(msg.source);
        const subject = parsed.subject || "";
        const text = [parsed.text || "", parsed.html ? htmlToText(parsed.html) : ""].join("\n");
        const from = (subject.match(/from\s+([a-z0-9._%+-]+@[a-z0-9.-]+)/i)?.[1]
          || text.match(/([a-z0-9._%+-]+@[a-z0-9.-]+)\s+has requested to automatically forward/i)?.[1] || "").toLowerCase();
        const code = subject.match(/\(#(\d{6,12})\)/)?.[1] || text.match(/confirmation code:?\s*(\d{6,12})/i)?.[1] || "";
        const link = (text.match(/https:\/\/mail(?:-settings)?\.google\.com\/mail\/[^\s"'<>)]+/i)?.[0] || "").replace(/&amp;/g, "&");
        if (!from || (!code && !link) || seen.has(from)) continue;
        seen.add(from);
        out.push({ from, code, link, receivedAt: (msg.internalDate ? new Date(msg.internalDate) : new Date()).toISOString(), master: master.label, masterId: master.id });
      }
      return out.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
    } finally {
      lock.release();
    }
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
  master?: string;
  masterId?: string;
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
  if (/temporary access|travel|watch temporarily/.test(t)) return "temporary_access";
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

type SearchOpts = { accounts?: string[]; hours?: number; minutes?: number; limit?: number };

/**
 * Searches the master mailboxes. With accounts given: first the masters those
 * accounts are known to forward to, then (if nothing found) all the others.
 * Without accounts: every master at once.
 */
export async function searchNetflixMails(opts: SearchOpts): Promise<NetflixMail[]> {
  const masters = await getMasters();
  if (!masters.length) throw new Error("Mailbox not set.");
  const accounts = (opts.accounts || []).map(a => a.trim().toLowerCase()).filter(Boolean);
  const limit = Math.max(1, Math.min(60, opts.limit ?? 30));
  const run = async (list: Master[]) => {
    const errors: string[] = [];
    const results = await Promise.all(list.map(m => searchInMaster(m, { ...opts, accounts }).catch(err => {
      errors.push(`${m.label}: ${err?.message || err}`);
      return [] as NetflixMail[];
    })));
    if (errors.length === list.length && list.length) throw new Error(errors.join("; "));
    if (errors.length) console.error("[code] some mailboxes failed:", errors.join("; "));
    return results.flat();
  };
  let mails: NetflixMail[] = [];
  if (accounts.length && masters.length > 1) {
    const assigned = new Set((await assignedMasters(accounts)).values());
    const first = masters.filter(m => assigned.has(m.id));
    if (first.length) mails = await run(first);
    if (!mails.length) mails = await run(masters.filter(m => !assigned.has(m.id)));
  } else {
    mails = await run(masters);
  }
  for (const m of mails) if (m.account && m.masterId) learnMaster(m.account, m.masterId, new Date(m.receivedAt));
  return mails.sort((a, b) => b.receivedAt.localeCompare(a.receivedAt)).slice(0, limit);
}

async function searchInMaster(master: Master, opts: SearchOpts): Promise<NetflixMail[]> {
  const accounts = (opts.accounts || []).map(a => a.trim().toLowerCase()).filter(Boolean);
  const minutes = Math.max(1, Math.min(72 * 60, Math.round(opts.minutes ?? (opts.hours ?? 24) * 60)));
  const hours = Math.ceil(minutes / 60);
  const limit = Math.max(1, Math.min(60, opts.limit ?? 30));
  const imap = masterClient(master);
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
          master: master.label,
          masterId: master.id,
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
  | { kind: "code"; code: string; receivedAt: string; subject: string; mailKind: NetflixMail["kind"]; source: "mail" | "page" }
  | { kind: "links"; links: MailLink[]; code: string | null; receivedAt: string; subject: string; mailKind: NetflixMail["kind"]; pageError?: string }
  | { kind: "no_mail" };

/** A mail the customer can get a code from: a code in the mail, or the
 *  temporary access mail whose "Get Code" page shows one. */
function carriesCode(m: NetflixMail): boolean {
  if (m.kind === "temporary_access") return Boolean(m.code || getCodeLink(m.links));
  if (m.kind === "sign_in_code") return Boolean(m.code);
  if (m.kind === "household") return false; // "Update household" mails have only a button
  return m.kind === "other" && Boolean(m.code);
}

/**
 * preferCode: for a household request, a plain "Update household" mail (only a
 * button) does not hide a code mail. The newest mail that carries a code wins
 * (temporary access or sign-in code); the household mail is used only when no
 * code mail came in the lookback window. Sign-in codes are safe to give out.
 */
export async function findLatest(accountEmail: string, lookbackMinutes: number, kind: CodeKind, opts: { preferCode?: boolean } = {}): Promise<CodeLookup> {
  const mails = await searchNetflixMails({ accounts: [accountEmail], minutes: lookbackMinutes, limit: 20 });
  let m = mails.find(x => mailMatchesKind(x, kind));
  if (kind === "household" && opts.preferCode && (!m || !carriesCode(m))) {
    const withCode = mails.find(carriesCode);
    if (withCode) {
      m = withCode;
      if (m.kind !== "temporary_access") {
        return { kind: "code", code: m.code!, source: "mail", receivedAt: m.receivedAt, subject: m.subject, mailKind: m.kind };
      }
    }
  }
  if (!m) return { kind: "no_mail" };
  const meta = { receivedAt: m.receivedAt, subject: m.subject, mailKind: m.kind };
  if (kind === "sign_in" && m.code) return { kind: "code", code: m.code, source: "mail", ...meta };
  if (kind === "household") {
    // "Your temporary access code" (Watch temporarily / I'm travelling):
    // the code is not in the mail, it is on the page behind "Get Code".
    // Try to read it from that page; if Netflix does not show it to the
    // server, hand back the link so the customer opens it.
    if (m.kind === "temporary_access") {
      if (m.code) return { kind: "code", code: m.code, source: "mail", ...meta };
      const getCode = getCodeLink(m.links);
      if (getCode) {
        const r = await readGetCodePage(getCode.url);
        if (r.code) return { kind: "code", code: r.code, source: "page", ...meta };
        return { kind: "links", links: [getCode], code: null, pageError: r.error, ...meta };
      }
    }
    return { kind: "links", links: m.links, code: m.code, ...meta };
  }
  return { kind: "no_mail" };
}

// ---------------------------------------------------------------------------
// "Get Code" page reader. The temporary access mail's red button opens a
// netflix.com page that shows a 4-digit code (valid 15 minutes). We open the
// link once with a plain HTTPS request and look for the code. Results are
// cached for 15 minutes so the link is opened only once per mail.
// ---------------------------------------------------------------------------
export function getCodeLink(links: MailLink[]): MailLink | null {
  return links.find(l => /get\s*code/i.test(l.label)) || null;
}

const pageCache = new Map<string, { at: number; code: string | null; error?: string }>();

export function extractCodeFromPage(html: string): string | null {
  // 1. Data embedded in the page (JSON state), e.g. "otpCode":"5123".
  const json = html.match(/"(?:otp|otpCode|accessCode|travelCode|travelOtp|verificationCode|temporaryCode|temporaryAccessCode)"\s*:\s*\{?\s*(?:"value"\s*:\s*)?"(\d{4})"/i);
  if (json) return json[1];
  // 2. Visible text: a 4-digit number (maybe spaced "5 1 2 3") near
  //    "Use this code" / "Enter this code" / "expires after 15 minutes".
  const text = htmlToText(html).split(/\n+/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const year = String(new Date().getFullYear());
  const hint = /use this code|enter this code|temporary access|expires after/i;
  const nearHint = text.some(l => hint.test(l));
  if (!nearHint) return null;
  for (const l of text) {
    const compact = l.replace(/\s/g, "");
    if (/^\d{4}$/.test(compact) && compact !== year) return compact;
  }
  return null;
}

export async function readGetCodePage(url: string): Promise<{ code: string | null; error?: string; status?: number }> {
  let host = "";
  try { host = new URL(url).hostname; } catch { return { code: null, error: "bad link" }; }
  if (!/(^|\.)netflix\.com$/i.test(host)) return { code: null, error: "not a Netflix link" };
  const hit = pageCache.get(url);
  if (hit && Date.now() - hit.at < 15 * 60_000) return { code: hit.code, error: hit.error };
  let result: { code: string | null; error?: string; status?: number };
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 12_000);
    const r = await fetch(url, {
      redirect: "follow",
      signal: ctrl.signal,
      headers: {
        "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    }).finally(() => clearTimeout(t));
    const html = await r.text();
    const code = r.ok ? extractCodeFromPage(html) : null;
    const finalUrl = r.url || url;
    result = code
      ? { code, status: r.status }
      : { code: null, status: r.status, error: !r.ok ? `Netflix answered ${r.status}` : /login|signin/i.test(finalUrl) ? "Netflix asked for a login" : "code not found on the page" };
  } catch (err: any) {
    result = { code: null, error: err?.name === "AbortError" ? "Netflix did not answer in time" : String(err?.message || err).slice(0, 120) };
  }
  pageCache.set(url, { at: Date.now(), code: result.code, error: result.error });
  if (pageCache.size > 500) { const first = pageCache.keys().next().value; if (first) pageCache.delete(first); }
  console.log(`[code] get-code page: ${result.code ? "code found" : `no code (${result.error})`}`);
  return result;
}

// ---------------------------------------------------------------------------
// Forwarding overview: which Netflix accounts have sent mail into the mailbox
// (by original To address), how many and when last. Headers only, so fast.
// ---------------------------------------------------------------------------
export interface ForwardedAccount { account: string; count: number; lastAt: string; masterId?: string; master?: string; masters?: string[] }
export interface MasterSummary { id: string; label: string; user: string; accounts: number; mails: number; error?: string }

export async function forwardedAccounts(days: number): Promise<{ total: number; accounts: ForwardedAccount[]; masters: MasterSummary[] }> {
  const masters = await getMasters();
  const per = await Promise.all(masters.map(async m => {
    try { return { m, r: await forwardedAccountsIn(m, days) }; }
    catch (err: any) { return { m, r: null, error: String(err?.message || err) }; }
  }));
  if (per.length && per.every(p => !p.r)) throw new Error(per.map(p => `${p.m.label}: ${p.error}`).join("; "));
  const merged = new Map<string, ForwardedAccount>();
  let total = 0;
  const summaries: MasterSummary[] = [];
  for (const { m, r, error } of per as any[]) {
    if (!r) { summaries.push({ id: m.id, label: m.label, user: m.user, accounts: 0, mails: 0, error }); continue; }
    total += r.total;
    summaries.push({ id: m.id, label: m.label, user: m.user, accounts: r.accounts.length, mails: r.total });
    for (const a of r.accounts as ForwardedAccount[]) {
      const cur = merged.get(a.account);
      if (!cur) { merged.set(a.account, { ...a, masterId: m.id, master: m.label, masters: [m.label] }); continue; }
      cur.count += a.count;
      cur.masters = [...(cur.masters || []), m.label];
      if (a.lastAt > cur.lastAt) { cur.lastAt = a.lastAt; cur.masterId = m.id; cur.master = m.label; }
    }
  }
  const list = [...merged.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  for (const a of list) if (a.account !== "unknown" && a.masterId) learnMaster(a.account, a.masterId, a.lastAt ? new Date(a.lastAt) : undefined);
  return { total, accounts: list, masters: summaries };
}

async function forwardedAccountsIn(master: Master, days: number): Promise<{ total: number; accounts: ForwardedAccount[] }> {
  const imap = masterClient(master);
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
