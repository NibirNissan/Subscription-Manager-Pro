// Small fetch helpers for the shop front end and its CMS.
import { useEffect, useState } from "react";
import { DEMO_PRODUCTS, type ShopProduct } from "./products";

export class ApiError extends Error {
  status: number;
  data: any;
  constructor(status: number, message: string, data?: any) { super(message); this.status = status; this.data = data; }
}

async function call<T>(path: string, init: RequestInit = {}, token?: string): Promise<T> {
  const headers: Record<string, string> = { ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.headers as any) };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await fetch(`/api${path}`, { ...init, headers });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(r.status, data?.error || `Something went wrong (${r.status})`, data);
  return data as T;
}

export const shopApi = {
  get: <T,>(p: string) => call<T>(p),
  post: <T,>(p: string, body?: any) => call<T>(p, { method: "POST", body: JSON.stringify(body ?? {}) }),
};

// ── storefront catalogue ──────────────────────────────────────────────────
export type Store = { open: boolean; notice: string; methods: ("bkash" | "nagad")[]; whatsapp: string };
export type Catalogue = { products: ShopProduct[]; categories: string[]; store: Store; demo: boolean; loading: boolean };

const DEMO_STORE: Store = { open: true, notice: "", methods: ["bkash", "nagad"], whatsapp: "" };
const cats = (ps: ShopProduct[]) => ["All", ...Array.from(new Set(ps.map((p) => p.category).filter(Boolean)))];

export function useCatalogue(): Catalogue {
  const [state, setState] = useState<Catalogue>({ products: DEMO_PRODUCTS, categories: cats(DEMO_PRODUCTS), store: DEMO_STORE, demo: true, loading: true });
  useEffect(() => {
    let live = true;
    call<any>("/shop/catalogue").then((d) => {
      if (!live) return;
      const catName = new Map<string, string>((d.categories || []).map((c: any) => [c.id, c.name]));
      const products: ShopProduct[] = (d.products || [])
        .filter((p: any) => p.plans?.length)
        .map((p: any) => ({ id: p.id, name: p.name, category: catName.get(p.categoryId) || "Other", tagline: p.tagline, description: p.description, accent: p.accent || "#c50337", badge: p.badge || undefined, inStock: p.inStock, plans: p.plans }));
      if (!products.length) { setState((s) => ({ ...s, store: { ...DEMO_STORE, ...d.store }, loading: false })); return; }
      setState({ products, categories: cats(products), store: d.store, demo: false, loading: false });
    }).catch(() => live && setState((s) => ({ ...s, loading: false })));
    return () => { live = false; };
  }, []);
  return state;
}

// ── cart (localStorage) ───────────────────────────────────────────────────
export type CartLine = { productId: string; planId: string; qty: number };
const CART_KEY = "subspot-shop-cart-v2";
export const readCart = (): CartLine[] => { try { const v = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
export const writeCart = (c: CartLine[]) => localStorage.setItem(CART_KEY, JSON.stringify(c));

// UTM tags from the landing URL, kept for the order (ad tracking).
export function rememberUtm() {
  const q = new URLSearchParams(window.location.search);
  const utm: Record<string, string> = {};
  for (const k of ["utm_source", "utm_medium", "utm_campaign", "utm_content", "fbclid", "ref"]) { const v = q.get(k); if (v) utm[k] = v.slice(0, 80); }
  if (Object.keys(utm).length) sessionStorage.setItem("subspot-shop-utm", JSON.stringify(utm));
}
export const readUtm = () => { try { return JSON.parse(sessionStorage.getItem("subspot-shop-utm") || "{}"); } catch { return {}; } };

// ── admin ─────────────────────────────────────────────────────────────────
const ADMIN_KEY = "shop_admin_token";
export const adminToken = () => localStorage.getItem(ADMIN_KEY) || "";
export const setAdminToken = (t: string) => (t ? localStorage.setItem(ADMIN_KEY, t) : localStorage.removeItem(ADMIN_KEY));

export const adminApi = {
  get: <T,>(p: string) => call<T>(`/shop/admin${p}`, {}, adminToken()),
  post: <T,>(p: string, body?: any) => call<T>(`/shop/admin${p}`, { method: "POST", body: JSON.stringify(body ?? {}) }, adminToken()),
  put: <T,>(p: string, body?: any) => call<T>(`/shop/admin${p}`, { method: "PUT", body: JSON.stringify(body ?? {}) }, adminToken()),
  del: <T,>(p: string) => call<T>(`/shop/admin${p}`, { method: "DELETE" }, adminToken()),
};

// The portal's own login token (main admin can open the shop CMS as owner).
export const portalToken = () => localStorage.getItem("auth_token") || "";
