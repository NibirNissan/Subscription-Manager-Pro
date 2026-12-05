import { useEffect } from "react";
import { useAuth, getAuthToken } from "@/lib/auth";

// Whole-system colour theme. Any theme but indigo sets <html data-theme="…">,
// which index.css uses to remap the indigo/violet palette.
export type SystemTheme = "indigo" | "orange" | "green" | "crimson";
export const SYSTEM_THEMES: SystemTheme[] = ["indigo", "orange", "green", "crimson"];
const KEY = "system_theme";

export function applySystemTheme(t: string) {
  const theme: SystemTheme = (SYSTEM_THEMES as string[]).includes(t) ? (t as SystemTheme) : "crimson";
  if (theme !== "indigo") document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
  try { localStorage.setItem(KEY, theme); } catch { /* ignore */ }
  window.dispatchEvent(new CustomEvent("system-theme", { detail: theme }));
}

// Apply the last known theme straight away (no colour flash on load).
export function applyCachedSystemTheme() {
  try { const t = localStorage.getItem(KEY); if (t) applySystemTheme(t); } catch { /* ignore */ }
}

const api = (p: string) => `${import.meta.env.BASE_URL.replace(/\/$/, "")}/api${p}`;

// Logged in: the account's own admin theme. Logged out: the main admin's.
export function SystemThemeSync() {
  const { user } = useAuth();
  const id = (user as any)?.id || "";
  useEffect(() => {
    let alive = true;
    const token = getAuthToken();
    const req = id && token
      ? fetch(api("/sellers/portal-theme"), { headers: { Authorization: `Bearer ${token}` } }).then(r => (r.ok ? r.json() : null)).then(d => d?.adminTheme)
      : fetch(api("/public/theme")).then(r => (r.ok ? r.json() : null)).then(d => d?.theme);
    req.then(t => { if (alive && t) applySystemTheme(t); }).catch(() => {});
    return () => { alive = false; };
  }, [id]);
  return null;
}
