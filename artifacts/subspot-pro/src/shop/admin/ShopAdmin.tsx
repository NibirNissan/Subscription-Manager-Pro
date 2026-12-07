// /shop/admin — the shop's own CMS. Separate staff accounts and roles; the
// portal's main admin can walk in as Owner with one click.
import { useCallback, useEffect, useState, type ComponentType } from "react";
import { useLocation } from "wouter";
import { useFonts, Wordmark } from "../ui";
import { ApiError, adminApi, portalToken, setAdminToken, shopApi, adminToken } from "../api";
import { ADMIN_CSS, Toasts } from "./kit";
import { Dashboard, Orders, Payments } from "./sections-sales";
import { Products, Stock, Customers } from "./sections-catalogue";
import { Staff, Settings, Audit } from "./sections-system";

export type Me = { id: string; name: string; username: string; isOwner: boolean; roleName: string; perms: Record<string, "none" | "view" | "edit"> };
export type SectionProps = { me: Me; canEdit: boolean; go: (path: string) => void };

const NAV: { key: string; label: string; module: string; C: ComponentType<SectionProps> }[] = [
  { key: "", label: "Overview", module: "dashboard", C: Dashboard },
  { key: "orders", label: "Orders", module: "orders", C: Orders },
  { key: "payments", label: "Payments", module: "payments", C: Payments },
  { key: "products", label: "Products", module: "products", C: Products },
  { key: "stock", label: "Stock", module: "keys", C: Stock },
  { key: "customers", label: "Customers", module: "customers", C: Customers },
  { key: "staff", label: "Staff & roles", module: "staff", C: Staff },
  { key: "settings", label: "Settings", module: "settings", C: Settings },
  { key: "audit", label: "Activity log", module: "audit", C: Audit },
];

function Login({ onIn }: { onIn: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const portal = portalToken();
  const signIn = async (fn: () => Promise<{ token: string }>) => {
    setBusy(true); setErr("");
    try { const r = await fn(); setAdminToken(r.token); onIn(); }
    catch (x) { setErr(x instanceof ApiError ? x.message : "Network problem. Try again."); }
    setBusy(false);
  };
  return (
    <div className="min-h-screen grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-[var(--ink)] text-[var(--paper)] p-12">
        <div className="text-[24px]"><Wordmark /></div>
        <div>
          <div className="text-[12px] tracking-[.16em] uppercase opacity-60 font-semibold">Shop admin</div>
          <p className="mt-4 text-[56px] leading-[1] tracking-[-0.04em] font-medium">Run the store.<br /><span className="serif text-[#ff5b78]">Calmly.</span></p>
        </div>
        <div className="text-sm opacity-50">Orders, payments, stock and staff in one place.</div>
      </div>
      <div className="flex items-center justify-center p-6">
        <div className="w-full max-w-[380px]">
          <div className="lg:hidden text-[22px] mb-10"><Wordmark /></div>
          <h1 className="text-[32px] tracking-[-0.035em] font-medium">Sign in</h1>
          <p className="bn mt-1 text-[var(--mute)]">শপের স্টাফ অ্যাকাউন্ট দিয়ে ঢুকুন।</p>
          {portal && (
            <>
              <button disabled={busy} onClick={() => signIn(async () => { const r = await fetch("/api/shop/admin/sso", { method: "POST", headers: { Authorization: `Bearer ${portal}` } }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new ApiError(r.status, d.error || "Could not sign in"); return d; })}
                className="b b-ink w-full mt-8 h-11">Continue as Subspot Pro admin</button>
              <div className="my-6 flex items-center gap-3 text-[12px] text-[var(--mute)]"><span className="h-px flex-1 bg-[var(--line)]" />or<span className="h-px flex-1 bg-[var(--line)]" /></div>
            </>
          )}
          <form className={`${portal ? "" : "mt-8"} flex flex-col gap-4`} onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            signIn(() => shopApi.post("/shop/admin/login", { username: f.get("username"), password: f.get("password") }));
          }}>
            <input name="username" required autoComplete="username" placeholder="Username" className="in h-11" />
            <input name="password" required type="password" autoComplete="current-password" placeholder="Password" className="in h-11" />
            <button disabled={busy} className={`b ${portal ? "" : "b-ink"} h-11`}>{busy ? "Signing in…" : "Sign in"}</button>
          </form>
          {err && <p className="bn mt-4 text-[13px] text-[var(--red)]">{err}</p>}
          {!portal && <p className="bn mt-8 text-[12px] text-[var(--mute)]">প্রথমবার? Subspot Pro-তে মেইন অ্যাডমিন হিসেবে লগইন করে এই পেজে আসুন, Owner হিসেবে ঢোকার বাটন দেখাবে।</p>}
        </div>
      </div>
    </div>
  );
}

export default function ShopAdmin({ params }: { params: { section?: string } }) {
  useFonts();
  const [, navigate] = useLocation();
  const [me, setMe] = useState<Me | null>(null);
  const [state, setState] = useState<"loading" | "out" | "in">(adminToken() ? "loading" : "out");
  const [menu, setMenu] = useState(false);

  const loadMe = useCallback(async () => {
    if (!adminToken()) { setState("out"); return; }
    try { const r = await adminApi.get<{ user: Me }>("/me"); setMe(r.user); setState("in"); }
    catch { setAdminToken(""); setState("out"); }
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => { document.title = "Shop admin — The Subspot"; }, []);

  const section = params.section || "";
  const allowed = NAV.filter((n) => me && me.perms[n.module] !== "none");
  const cur = allowed.find((n) => n.key === section) || allowed[0];
  const go = (p: string) => { setMenu(false); navigate(`/shop/admin${p ? `/${p}` : ""}`); };
  const logout = async () => { try { await adminApi.post("/logout"); } catch { /* ignore */ } setAdminToken(""); setMe(null); setState("out"); };

  return (
    <div className="sa min-h-screen">
      <style>{ADMIN_CSS}</style>
      <Toasts />
      {state === "out" && <Login onIn={loadMe} />}
      {state === "loading" && <div className="min-h-screen grid place-items-center text-[var(--mute)]">Loading…</div>}
      {state === "in" && me && (
        <div className="min-h-screen lg:grid lg:grid-cols-[232px_1fr]">
          <aside className={`${menu ? "fixed inset-0 z-50 flex" : "hidden"} lg:sticky lg:top-0 lg:h-screen lg:flex flex-col bg-[var(--ink)] text-[var(--paper)]`}>
            <div className="h-16 px-5 flex items-center justify-between">
              <a href="/shop" target="_blank" rel="noreferrer" className="text-[20px]"><Wordmark /></a>
              <button onClick={() => setMenu(false)} className="lg:hidden text-sm opacity-70">Close</button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-2 flex flex-col gap-0.5">
              {allowed.map((n) => (
                <button key={n.key} onClick={() => go(n.key)}
                  className={`h-10 px-3 rounded-lg text-left text-[14px] font-medium transition-colors ${cur?.key === n.key ? "bg-[rgba(243,239,232,.1)] text-white" : "text-[rgba(243,239,232,.6)] hover:text-white hover:bg-[rgba(243,239,232,.05)]"}`}>
                  {n.label}
                  {me.perms[n.module] === "view" && <span className="ml-2 text-[10px] uppercase tracking-[.1em] opacity-50">view</span>}
                </button>
              ))}
            </nav>
            <div className="p-4 border-t border-[rgba(243,239,232,.1)]">
              <div className="text-[14px] font-medium truncate">{me.name}</div>
              <div className="text-[12px] opacity-50">{me.roleName}</div>
              <div className="mt-3 flex gap-2">
                <a href="/shop" target="_blank" rel="noreferrer" className="text-[12px] opacity-70 hover:opacity-100">View shop ↗</a>
                <span className="opacity-30">·</span>
                <button onClick={logout} className="text-[12px] opacity-70 hover:opacity-100">Sign out</button>
              </div>
            </div>
          </aside>
          <div className="min-w-0">
            <div className="lg:hidden sticky top-0 z-40 h-14 px-4 flex items-center justify-between bg-[var(--ink)] text-[var(--paper)]">
              <span className="text-[18px]"><Wordmark /></span>
              <button onClick={() => setMenu(true)} className="text-sm">Menu</button>
            </div>
            <main className="p-4 sm:p-6 lg:p-10 max-w-[1280px]">
              {cur ? <cur.C me={me} canEdit={me.perms[cur.module] === "edit"} go={go} /> : <p className="bn text-[var(--mute)]">আপনার রোলে কোনো পেজের অনুমতি নেই। Owner-কে বলুন।</p>}
            </main>
          </div>
        </div>
      )}
    </div>
  );
}
