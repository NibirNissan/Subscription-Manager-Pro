// CMS: Products (+ categories), Stock (keys/accounts), Customers
import { useEffect, useState } from "react";
import { adminApi } from "../api";
import { taka } from "../products";
import { Drawer, Empty, Field, PageHead, Pill, Toggle, ago, fmtDate, toast } from "./kit";
import { act, useLoad } from "./sections-sales";
import type { SectionProps } from "./ShopAdmin";

type Plan = { id?: string; label: string; months: number; price: number; comparePrice: number; active: boolean };
type Product = {
  id: string; name: string; slug: string; categoryId: string; tagline: string; description: string; instructions: string;
  accent: string; badge: string; imageUrl: string; status: string; delivery: string; sort: number; salesCount: number; plans: Plan[]; stock: number;
};
type Category = { id: string; name: string; slug: string; sort: number; active: boolean };

const BLANK: Omit<Product, "id" | "slug" | "salesCount" | "stock"> = {
  name: "", categoryId: "", tagline: "", description: "", instructions: "", accent: "#c50337", badge: "", imageUrl: "",
  status: "draft", delivery: "auto", sort: 0,
  plans: [
    { label: "1 মাস", months: 1, price: 0, comparePrice: 0, active: true },
    { label: "3 মাস", months: 3, price: 0, comparePrice: 0, active: true },
    { label: "6 মাস", months: 6, price: 0, comparePrice: 0, active: true },
  ],
};

// ── Products ──────────────────────────────────────────────────────────────
export function Products({ canEdit, go }: SectionProps) {
  const { data: products, reload } = useLoad<Product[]>("/products");
  const { data: cats, reload: reloadCats } = useLoad<Category[]>("/categories");
  const [edit, setEdit] = useState<(typeof BLANK & { id?: string }) | null>(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const catName = (id: string) => cats?.find((c) => c.id === id)?.name || "—";
  return (
    <>
      <PageHead title="Products" sub="Active প্রোডাক্টগুলো শপে দেখায়। Auto ডেলিভারি হলে Stock পেজে কী/অ্যাকাউন্ট যোগ করুন।">
        {canEdit && <><button className="b" onClick={() => setCatsOpen(true)}>Categories</button><button className="b b-ink" onClick={() => setEdit({ ...BLANK, plans: BLANK.plans.map((p) => ({ ...p })) })}>New product</button></>}
      </PageHead>
      <div className="card overflow-x-auto">
        {!products ? <Empty>Loading…</Empty> : !products.length ? <Empty>এখনো কোনো প্রোডাক্ট নেই। "New product" চেপে প্রথমটা যোগ করুন।</Empty> : (
          <table>
            <thead><tr><th>Product</th><th className="hidden md:table-cell">Category</th><th>Plans</th><th>Delivery</th><th>Status</th><th className="hidden sm:table-cell">Sold</th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className="click" onClick={() => setEdit({ ...p })}>
                  <td><div className="flex items-center gap-2.5"><span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: p.accent }} /><span className="font-medium">{p.name}</span>{p.badge && <span className="text-[10px] uppercase tracking-[.1em] text-[var(--red)] font-bold">{p.badge}</span>}</div><div className="bn text-[12px] text-[var(--mute)] mt-0.5">{p.tagline}</div></td>
                  <td className="hidden md:table-cell text-[13px]">{catName(p.categoryId)}</td>
                  <td className="text-[13px] num whitespace-nowrap">{p.plans.filter((x) => x.active).map((x) => taka(x.price)).join(" · ") || "—"}</td>
                  <td className="text-[13px]">{p.delivery === "auto" ? <button onClick={(e) => { e.stopPropagation(); go("stock"); }} className={`num underline underline-offset-4 ${p.stock === 0 ? "text-[var(--red)]" : ""}`}>{p.stock} in stock</button> : "By hand"}</td>
                  <td><Pill s={p.status} /></td>
                  <td className="hidden sm:table-cell num">{p.salesCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <ProductEditor value={edit} cats={cats || []} canEdit={canEdit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />
      <Drawer open={catsOpen} onClose={() => { setCatsOpen(false); reload(); }} title="Categories" width={460}>
        <Categories cats={cats || []} reload={reloadCats} />
      </Drawer>
    </>
  );
}

function ProductEditor({ value, cats, canEdit, onClose, onSaved }: { value: (typeof BLANK & { id?: string }) | null; cats: Category[]; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState(value);
  useEffect(() => setP(value ? { ...value, plans: value.plans.map((x) => ({ ...x })) } : null), [value]);
  const set = (k: string, v: any) => setP((x) => (x ? { ...x, [k]: v } : x));
  const setPlan = (i: number, k: string, v: any) => setP((x) => (x ? { ...x, plans: x.plans.map((pl, j) => (j === i ? { ...pl, [k]: v } : pl)) } : x));
  const save = async () => {
    if (!p) return;
    if (!p.name.trim()) { toast("Name is required", true); return; }
    if (p.status === "active" && !p.plans.some((x) => x.active && x.price > 0)) { toast("Add at least one plan with a price", true); return; }
    const body = { ...p, plans: p.plans.filter((x) => x.label.trim() || x.price) };
    const r = await act(() => (p.id ? adminApi.put(`/products/${p.id}`, body) : adminApi.post("/products", body)), "Saved");
    if (r) onSaved();
  };
  const remove = async () => {
    if (!p?.id || !window.confirm("Delete this product? If it has orders it will be hidden instead.")) return;
    const r = await act(() => adminApi.del<{ hidden?: boolean }>(`/products/${p.id}`));
    if (r) { toast((r as any).hidden ? "Has orders, so it was hidden" : "Deleted"); onSaved(); }
  };
  return (
    <Drawer open={!!value} onClose={onClose} title={p?.id ? p.name || "Product" : "New product"} width={680}>
      {p && (
        <fieldset disabled={!canEdit} className="flex flex-col gap-5">
          <div className="grid sm:grid-cols-[1fr_auto] gap-4">
            <Field label="Name"><input value={p.name} onChange={(e) => set("name", e.target.value)} className="in" placeholder="Netflix Premium" /></Field>
            <Field label="Colour"><input type="color" value={p.accent} onChange={(e) => set("accent", e.target.value)} className="in w-[72px] p-1" /></Field>
          </div>
          <Field label="Short line" hint="ক্যাটালগে নামের পাশে দেখায়।"><input value={p.tagline} onChange={(e) => set("tagline", e.target.value)} className="in bn" placeholder="4K UHD · নিজস্ব প্রোফাইল" /></Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Category">
              <select value={p.categoryId} onChange={(e) => set("categoryId", e.target.value)} className="in"><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
            </Field>
            <Field label="Badge"><input value={p.badge} onChange={(e) => set("badge", e.target.value)} className="in" placeholder="Hot, New…" /></Field>
            <Field label="Order on page"><input type="number" value={p.sort} onChange={(e) => set("sort", Number(e.target.value))} className="in num" /></Field>
          </div>

          <div>
            <div className="flex items-center justify-between"><span className="eyebrow">Plans and prices (taka)</span>
              <button type="button" className="b b-ghost" onClick={() => set("plans", [...p.plans, { label: "", months: 1, price: 0, comparePrice: 0, active: true }])}>+ Add plan</button></div>
            <div className="mt-2 card overflow-x-auto">
              <table>
                <thead><tr><th>Label</th><th>Months</th><th>Price</th><th>Was</th><th>On</th><th /></tr></thead>
                <tbody>
                  {p.plans.map((pl, i) => (
                    <tr key={i}>
                      <td><input value={pl.label} onChange={(e) => setPlan(i, "label", e.target.value)} className="in bn min-w-[100px]" /></td>
                      <td><input type="number" min={0} value={pl.months} onChange={(e) => setPlan(i, "months", Number(e.target.value))} className="in num w-[72px]" /></td>
                      <td><input type="number" min={0} value={pl.price} onChange={(e) => setPlan(i, "price", Number(e.target.value))} className="in num w-[96px]" /></td>
                      <td><input type="number" min={0} value={pl.comparePrice} onChange={(e) => setPlan(i, "comparePrice", Number(e.target.value))} className="in num w-[96px]" title="Struck-through old price (0 = none)" /></td>
                      <td><Toggle on={pl.active} onChange={(v) => setPlan(i, "active", v)} /></td>
                      <td><button type="button" className="b b-ghost" onClick={() => set("plans", p.plans.filter((_, j) => j !== i))}>✕</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Delivery" hint={p.delivery === "auto" ? "পেমেন্ট মিললেই Stock থেকে একটা কী/অ্যাকাউন্ট চলে যাবে।" : "পেমেন্টের পর স্টাফ নিজে পাঠাবে।"}>
              <div className="seg"><button type="button" data-on={p.delivery === "auto"} onClick={() => set("delivery", "auto")}>Automatic from stock</button><button type="button" data-on={p.delivery === "manual"} onClick={() => set("delivery", "manual")}>By hand</button></div>
            </Field>
            <Field label="Status" hint="Active = শপে দেখা যায়।">
              <div className="seg">{["draft", "active", "hidden"].map((s) => <button type="button" key={s} data-on={p.status === s} onClick={() => set("status", s)}>{s[0].toUpperCase() + s.slice(1)}</button>)}</div>
            </Field>
          </div>
          <Field label="Description"><textarea rows={3} value={p.description} onChange={(e) => set("description", e.target.value)} className="in bn" /></Field>
          <Field label="Instructions sent with the access" hint="কাস্টমার অর্ডার পেজে অ্যাক্সেসের নিচে এটা দেখবে (লগইন নিয়ম, প্রোফাইল ইত্যাদি)।">
            <textarea rows={4} value={p.instructions} onChange={(e) => set("instructions", e.target.value)} className="in bn" placeholder="নিজের প্রোফাইল ছাড়া অন্য প্রোফাইল ব্যবহার করবেন না…" />
          </Field>
          {canEdit && (
            <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
              <button type="button" className="b b-ink" onClick={save}>Save product</button>
              {p.id && <button type="button" className="b b-ghost text-[var(--red)]" onClick={remove}>Delete</button>}
            </div>
          )}
        </fieldset>
      )}
    </Drawer>
  );
}

function Categories({ cats, reload }: { cats: Category[]; reload: () => void }) {
  const [name, setName] = useState("");
  return (
    <div className="flex flex-col gap-4">
      <form className="flex gap-2" onSubmit={async (e) => { e.preventDefault(); if (await act(() => adminApi.post("/categories", { name }), "Added")) { setName(""); reload(); } }}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Streaming, Music, AI…" className="in" />
        <button className="b b-ink" disabled={!name.trim()}>Add</button>
      </form>
      {cats.map((c) => (
        <div key={c.id} className="flex items-center gap-3 border-b border-[var(--line)] pb-3">
          <input defaultValue={c.name} onBlur={(e) => e.target.value !== c.name && act(() => adminApi.put(`/categories/${c.id}`, { name: e.target.value }), "Renamed").then(reload)} className="in" />
          <input type="number" defaultValue={c.sort} title="Order" onBlur={(e) => Number(e.target.value) !== c.sort && act(() => adminApi.put(`/categories/${c.id}`, { sort: Number(e.target.value) })).then(reload)} className="in num w-[72px]" />
          <button className="b b-ghost" onClick={async () => { if (window.confirm(`Delete ${c.name}?`) && await act(() => adminApi.del(`/categories/${c.id}`), "Deleted")) reload(); }}>✕</button>
        </div>
      ))}
    </div>
  );
}

// ── Stock ─────────────────────────────────────────────────────────────────
type Key = { id: string; productId: string; planId: string; label: string; status: string; orderNo: string; soldAt: string | null; createdAt: string; addedBy: string };

export function Stock({ canEdit }: SectionProps) {
  const { data: products } = useLoad<Product[]>("/products");
  const [pid, setPid] = useState("");
  const [status, setStatus] = useState("free");
  const { data: keys, reload } = useLoad<Key[]>(pid ? `/keys?productId=${pid}&status=${status}` : null, [pid, status]);
  const [adding, setAdding] = useState(false);
  const [lines, setLines] = useState("");
  const [planId, setPlanId] = useState("");
  const [shown, setShown] = useState<Record<string, string>>({});
  useEffect(() => { if (!pid && products?.length) setPid((products.find((p) => p.delivery === "auto") || products[0]).id); }, [products, pid]);
  const prod = products?.find((p) => p.id === pid);
  const planName = (id: string) => prod?.plans.find((x) => x.id === id)?.label || "Any plan";
  const count = lines.split("\n").filter((l) => l.trim()).length;
  return (
    <>
      <PageHead title="Stock" sub="অটো ডেলিভারির জন্য কী বা অ্যাকাউন্ট। সব এনক্রিপ্ট করে রাখা হয়, বিক্রি হলে সাথে সাথে কাস্টমারের অর্ডার পেজে চলে যায়।">
        {canEdit && pid && <button className="b b-ink" onClick={() => { setAdding(true); setLines(""); setPlanId(""); }}>Add stock</button>}
      </PageHead>
      <div className="flex flex-wrap gap-3 mb-4">
        <select value={pid} onChange={(e) => setPid(e.target.value)} className="in w-auto min-w-[220px]">
          {products?.map((p) => <option key={p.id} value={p.id}>{p.name} · {p.stock} free{p.delivery === "manual" ? " (by hand)" : ""}</option>)}
        </select>
        <div className="seg">{[["free", "Available"], ["sold", "Sold"], ["void", "Removed"]].map(([k, l]) => <button key={k} data-on={status === k} onClick={() => setStatus(k)}>{l}</button>)}</div>
      </div>
      {prod?.delivery === "manual" && <p className="bn mb-4 text-[13px] text-[var(--mute)]">এই প্রোডাক্টের ডেলিভারি "By hand"। স্টক থেকে নিজে যেতে চাইলে প্রোডাক্টে Automatic করে দিন।</p>}
      <div className="card overflow-x-auto">
        {!products?.length ? <Empty>আগে একটা প্রোডাক্ট বানান।</Empty> : !keys ? <Empty>Loading…</Empty> : !keys.length ? <Empty>কিছু নেই।</Empty> : (
          <table>
            <thead><tr><th>Label</th><th>Plan</th><th>Secret</th><th>Status</th><th className="hidden sm:table-cell">Added</th><th /></tr></thead>
            <tbody>
              {keys.map((k) => (
                <tr key={k.id}>
                  <td className="font-medium">{k.label || <span className="text-[var(--mute)]">—</span>}</td>
                  <td className="bn text-[13px]">{planName(k.planId)}</td>
                  <td className="font-mono text-[12px] max-w-[280px] break-all">{shown[k.id] ?? "••••••••"}</td>
                  <td><Pill s={k.status} label={k.status === "free" ? "Available" : undefined} />{k.orderNo && <div className="text-[12px] num mt-1">{k.orderNo}</div>}</td>
                  <td className="hidden sm:table-cell text-[12px] text-[var(--mute)]">{ago(k.createdAt)}{k.addedBy && ` · ${k.addedBy}`}</td>
                  <td className="text-right whitespace-nowrap">
                    {canEdit && !shown[k.id] && <button className="b b-ghost" onClick={async () => { const r = await act(() => adminApi.get<{ secret: string }>(`/keys/${k.id}/reveal`)); if (r) setShown({ ...shown, [k.id]: (r as any).secret }); }}>Show</button>}
                    {canEdit && k.status === "free" && <button className="b b-ghost" onClick={async () => { if (window.confirm("Remove this from stock?") && await act(() => adminApi.post(`/keys/${k.id}/void`), "Removed")) reload(); }}>Remove</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Drawer open={adding} onClose={() => setAdding(false)} title={`Add stock · ${prod?.name || ""}`} width={560}>
        <div className="flex flex-col gap-4">
          <Field label="For plan" hint="Any plan = যেকোনো মেয়াদের অর্ডারে যাবে।">
            <select value={planId} onChange={(e) => setPlanId(e.target.value)} className="in"><option value="">Any plan</option>{prod?.plans.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}</select>
          </Field>
          <Field label="One per line" hint={<>প্রতি লাইনে একটা। চাইলে <b>লেবেল | সিক্রেট</b> লিখুন, লেবেল স্টাফরা দেখবে (যেমন অ্যাকাউন্টের ইমেইল)। একাধিক লাইনের অ্যাকাউন্ট হলে \n না দিয়ে এক লাইনে " · " দিয়ে লিখুন।</>}>
            <textarea rows={10} value={lines} onChange={(e) => setLines(e.target.value)} className="in font-mono text-[13px]" placeholder={"XXXX-XXXX-XXXX-XXXX\nacc1@mail.com | Email: acc1@mail.com · Pass: abc123 · Profile 2"} />
          </Field>
          <button className="b b-ink self-start" disabled={!count} onClick={async () => {
            const r = await act(() => adminApi.post<{ added: number }>("/keys", { productId: pid, planId, lines }));
            if (r) { toast(`${(r as any).added} added`); setAdding(false); reload(); }
          }}>Add {count || ""} to stock</button>
        </div>
      </Drawer>
    </>
  );
}

// ── Customers ─────────────────────────────────────────────────────────────
type Cust = { id: string; name: string; phone: string; email: string; orders: number; paidOrders: number; totalSpent: number; lastOrderAt: string; blocked: boolean; notes: string };

export function Customers({ canEdit }: SectionProps) {
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => { const t = setTimeout(() => setQuery(q), 300); return () => clearTimeout(t); }, [q]);
  const { data, reload } = useLoad<Cust[]>(`/customers?q=${encodeURIComponent(query)}`);
  const [openId, setOpenId] = useState<string | null>(null);
  const { data: c, reload: reloadOne } = useLoad<Cust & { orders: any[] }>(openId ? `/customers/${openId}` : null, [openId]);
  return (
    <>
      <PageHead title="Customers" sub="প্রতিটা মোবাইল নম্বর একজন কাস্টমার। অর্ডার করলেই নিজে থেকে যোগ হয়।">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name, phone, email" className="in w-[240px]" />
      </PageHead>
      <div className="card overflow-x-auto">
        {!data ? <Empty>Loading…</Empty> : !data.length ? <Empty>এখনো কোনো কাস্টমার নেই।</Empty> : (
          <table>
            <thead><tr><th>Customer</th><th>Orders</th><th>Spent</th><th className="hidden sm:table-cell">Last order</th></tr></thead>
            <tbody>
              {data.map((x) => (
                <tr key={x.id} className="click" onClick={() => setOpenId(x.id)}>
                  <td><div className="font-medium">{x.name || "—"} {x.blocked && <Pill s="refunded" label="Blocked" />}</div><div className="text-[12px] text-[var(--mute)] num">{x.phone}{x.email && ` · ${x.email}`}</div></td>
                  <td className="num">{x.paidOrders}<span className="text-[var(--mute)]"> / {x.orders}</span></td>
                  <td className="num font-medium">{taka(x.totalSpent)}</td>
                  <td className="hidden sm:table-cell text-[13px] text-[var(--mute)]">{ago(x.lastOrderAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <Drawer open={!!openId} onClose={() => setOpenId(null)} title={c?.name || "Customer"}>
        {c && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-4">
              <div><div className="eyebrow">Phone</div><div className="mt-1 num">{c.phone}</div><a className="text-[13px] underline" href={`https://wa.me/88${c.phone}`} target="_blank" rel="noreferrer">WhatsApp</a></div>
              <div><div className="eyebrow">Spent</div><div className="mt-1 serif text-[28px] num">{taka(c.totalSpent)}</div></div>
            </div>
            {canEdit && (
              <>
                <Field label="Notes"><textarea rows={3} defaultValue={c.notes} onBlur={(e) => e.target.value !== c.notes && act(() => adminApi.put(`/customers/${c.id}`, { notes: e.target.value }), "Saved")} className="in bn" /></Field>
                <Toggle on={c.blocked} label="Block new orders from this number" onChange={async (v) => { if (await act(() => adminApi.put(`/customers/${c.id}`, { blocked: v }), v ? "Blocked" : "Unblocked")) { reloadOne(); reload(); } }} />
              </>
            )}
            <div>
              <div className="eyebrow">Orders</div>
              {c.orders.map((o: any) => (
                <div key={o.id} className="py-2.5 border-b border-[var(--line)] flex items-center justify-between gap-3 text-[13px]">
                  <span className="num font-semibold">{o.orderNo}</span>
                  <span className="flex-1 truncate text-[var(--mute)]">{o.items.map((i: any) => i.name).join(", ")}</span>
                  <span className="num">{taka(o.total)}</span><Pill s={o.status} />
                  <span className="text-[var(--mute)] hidden sm:inline">{fmtDate(o.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Drawer>
    </>
  );
}
