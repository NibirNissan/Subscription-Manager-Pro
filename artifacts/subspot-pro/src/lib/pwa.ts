import { useEffect, useSyncExternalStore } from "react";
import { useLocation } from "wouter";

// One site, three installable apps. Each has its own manifest, name and icon,
// so a customer who installs from the portal opens the portal, not the admin.
interface PwaApp { manifest: string; title: string; icon: string }

const ADMIN: PwaApp = { manifest: "/manifest.json", title: "Subspot Pro", icon: "/icons/admin-apple-180.png" };
const CLIENT: PwaApp = { manifest: "/manifest-client.json", title: "The Subspot", icon: "/icons/client-apple-180.png" };
const SHOP: PwaApp = { manifest: "/manifest-shop.json", title: "Subspot Shop", icon: "/icons/shop-apple-180.png" };

const DEFAULT_SLUG = String(import.meta.env.VITE_DEFAULT_BRAND_SLUG || "subspot").toLowerCase();

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/** The app a page belongs to; null for other sellers' portals, which carry their own brand. */
function appForPath(path: string): PwaApp | null {
  if (under(path, "/shop/admin")) return ADMIN;
  if (under(path, "/shop")) return SHOP;
  if (under(path, "/client") || under(path, "/customer") || path === "/customer-portal") return CLIENT;
  if (under(path, "/portal")) {
    const slug = path.split("/")[2];
    return !slug || slug.toLowerCase() === DEFAULT_SLUG ? CLIENT : null;
  }
  return ADMIN;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let promptEvent: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach(fn => fn());

function applyApp(path: string) {
  const app = appForPath(path);
  let link = document.querySelector<HTMLLinkElement>("link[rel='manifest']");
  if ((link?.getAttribute("href") ?? null) === (app?.manifest ?? null)) return;

  // A saved install prompt belongs to the previous app.
  promptEvent = null;
  installed = false;

  const title = document.querySelector<HTMLMetaElement>("meta[name='apple-mobile-web-app-title']");
  if (!app) {
    // Without a manifest the home screen icon opens this exact page under its own title.
    link?.remove();
    title?.remove();
  } else {
    if (!link) {
      link = document.createElement("link");
      link.rel = "manifest";
      document.head.appendChild(link);
    }
    link.setAttribute("href", app.manifest);
    if (title) title.content = app.title;
    else document.head.appendChild(Object.assign(document.createElement("meta"), { name: "apple-mobile-web-app-title", content: app.title }));
    document.querySelector("link[rel='apple-touch-icon']")?.setAttribute("href", app.icon);
  }
  notify();
}

/** Call once before the first render, so the right manifest is set and no install event is missed. */
export function initPwa() {
  applyApp(window.location.pathname);
  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    promptEvent = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    promptEvent = null;
    notify();
  });
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    window.addEventListener("load", () => { navigator.serviceWorker.register("/sw.js").catch(() => {}); });
  }
}

export function PwaRouteSync() {
  const [location] = useLocation();
  useEffect(() => applyApp(location), [location]);
  return null;
}

/** True when opened from the home screen icon. */
export function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
}

const ua = navigator.userAgent;
// iPadOS reports itself as a Mac, but no Mac has a touch screen.
const isIOS = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
/** Browsers inside Facebook, Instagram etc. have no Add to Home Screen. */
export const isInAppBrowser = /FBAN|FBAV|FB_IAB|Instagram|Messenger|TikTok|musical_ly|Line\//.test(ua);

type InstallMode = "prompt" | "ios" | null;

function getMode(): InstallMode {
  if (installed || isStandalone()) return null;
  if (promptEvent) return "prompt";
  // No manifest means another seller's portal: do not offer our app there.
  return isIOS && document.querySelector("link[rel='manifest']") ? "ios" : null;
}

const subscribe = (fn: () => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; };

/** "prompt": the browser can install now. "ios": show the manual steps. null: nothing to offer. */
export function usePwaInstall() {
  const mode = useSyncExternalStore(subscribe, getMode);
  const install = async () => {
    const event = promptEvent;
    if (!event) return;
    // The browser lets each event be used only once.
    promptEvent = null;
    await event.prompt();
    if ((await event.userChoice).outcome === "accepted") installed = true;
    notify();
  };
  return { mode, install };
}
