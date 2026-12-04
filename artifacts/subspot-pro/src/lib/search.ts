/**
 * Forgiving search used by the admin lists.
 * - Names ignore case, symbols such as "~" and word order.
 * - Phone numbers ignore +880 / leading 0, spaces and dashes, so
 *   "01711439846", "1711439846" and "+880 1711-439846" all match.
 */

/** Bangladeshi number without 880 or the leading 0, digits only. */
export function corePhone(raw: string): string {
  let d = (raw || "").replace(/\D/g, "");
  if (d.startsWith("880")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return d;
}

function words(s: string): string[] {
  return (s || "").toLowerCase().split(/[^\p{L}\p{N}@.]+/u).filter(Boolean);
}

/** True when every word of the query appears in the text (any order, any symbols). */
export function textMatches(text: string, query: string): boolean {
  const q = words(query);
  if (!q.length) return false;
  const hay = words(text).join(" ");
  return q.every(w => hay.includes(w));
}

/** True when the query's digits appear in the phone number, however both are written. */
export function phoneMatches(phone: string, query: string): boolean {
  if (/[a-z]/i.test(query)) return false;
  const q = corePhone(query);
  if (q.length < 4) return false;
  return (phone || "").replace(/\D/g, "").includes(q);
}

/** Name/phone/other-field match for one record. */
export function recordMatches(query: string, f: { name?: string; phone?: string; other?: Array<string | undefined | null> }): boolean {
  const q = (query || "").trim();
  if (!q) return true;
  if (f.name && textMatches(f.name, q)) return true;
  if (f.phone && phoneMatches(f.phone, q)) return true;
  const lower = q.toLowerCase();
  return (f.other || []).some(o => (o || "").toLowerCase().includes(lower));
}
