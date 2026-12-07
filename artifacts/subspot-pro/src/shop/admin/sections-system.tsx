// CMS: Staff & roles, Settings, Activity log
import { useEffect, useState } from "react";
import { adminApi } from "../api";
import { Drawer, Empty, Field, PageHead, Pill, Toggle, ago, fmtDate, toast } from "./kit";
import { act, useLoad } from "./sections-sales";
import type { SectionProps } from "./ShopAdmin";

type Access = "none" | "view" | "edit";
type Role = { id: string; name: string; key: string; system: boolean; perms: Record<string, Access>; members: number };
type StaffRow = { id: string; name: string; username: string; roleId: string; isOwner: boolean; active: boolean; lastLoginAt: string | null; viaPortal: boolean };

const MODULE_LABEL: Record<string, string> = {
  dashboard: "Overview", orders: "Orders", payments: "Payments", products: "Products", keys: "Stock (keys & accounts)",
  customers: "Customers", staff: "Staff & roles", settings: "Settings", audit: "Activity log",
};

// ── Staff & roles ─────────────────────────────────────────────────────────
export function Staff({ me, canEdit }: SectionProps) {
  const { data, reload } = useLoad<{ modules: string[]; roles: Role[]; staff: StaffRow[] }>("/staff");
  const [person, setPerson] = useState<Partial<StaffRow> & { password?: string } | null>(null);
  const [role, setRole] = useState<Partial<Role> | null>(null);
  const roleName = (id: string) => data?.roles.find((r) => r.id === id)?.name || "—";
  if (!data) return <Empty>Loading…</Empty>;
  return (
    <>
      <PageHead title="Staff & roles" sub="প্রতিটা রোলে কোন পেজ কে দেখতে বা বদলাতে পারবে, টিক দিয়ে ঠিক করুন। নিজের মতো নতুন রোলও বানানো যায়।">
        {canEdit && <><button className="b" onClick={() => setRole({ name: "", perms: Object.fromEntries(data.modules.map((m) => [m, "view"])) as any })}>New role</button><button className="b b-ink" onClick={() => setPerson({ name: "", username: "", password: "", roleId: data.roles.find((r) => r.key === "orders")?.id })}>Add staff</button></>}
      </PageHead>

      <div className="card overflow-x-auto">
        <table>
          <thead><tr><th>Person</th><th>Role</th><th className="hidden sm:table-cell">Last sign-in</th><th>Status</th></tr></thead>
          <tbody>
            {data.staff.map((s) => (
              <tr key={s.id} className={canEdit ? "click" : ""} onClick={() => canEdit && setPerson({ ...s, password: "" })}>
                <td><div className="font-medium">{s.name}{s.id === me.id && <span className="text-[var(--mute)] font-normal"> (you)</span>}</div><div className="text-[12px] text-[var(--mute)]">{s.viaPortal ? "Signs in with Subspot Pro" : `@${s.username}`}</div></td>
                <td>{s.isOwner ? "Owner" : roleName(s.roleId)}</td>
                <td className="hidden sm:table-cell text-[13px] text-[var(--mute)]">{ago(s.lastLoginAt)}</td>
                <td><Pill s={s.active ? "active" : "hidden"} label={s.active ? "Active" : "Off"} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h2 className="mt-10 mb-3 text-[20px] font-medium tracking-[-0.02em]">Roles</h2>
      <div className="card overflow-x-auto">
        <table>
          <thead><tr><th>Page</th>{data.roles.map((r) => <th key={r.id} className="text-center"><button disabled={!canEdit || (r.system && r.key === "owner")} onClick={() => setRole({ ...r })} className="uppercase tracking-[.1em] hover:text-[var(--ink)] disabled:hover:text-inherit">{r.name}</button><div className="normal-case tracking-normal font-normal">{r.members} {r.members === 1 ? "person" : "people"}</div></th>)}</tr></thead>
          <tbody>
            {data.modules.map((m) => (
              <tr key={m}><td className="font-medium whitespace-nowrap">{MODULE_LABEL[m] || m}</td>
                {data.roles.map((r) => <td key={r.id} className="text-center text-[12px]">{r.perms[m] === "edit" ? <b>Edit</b> : r.perms[m] === "view" ? <span>View</span> : <span className="text-[rgba(12,11,13,.3)]">—</span>}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <PersonDrawer value={person} roles={data.roles} me={me} onClose={() => setPerson(null)} onSaved={() => { setPerson(null); reload(); }} />
      <RoleDrawer value={role} modules={data.modules} onClose={() => setRole(null)} onSaved={() => { setRole(null); reload(); }} />
    </>
  );
}

function PersonDrawer({ value, roles, me, onClose, onSaved }: { value: (Partial<StaffRow> & { password?: string }) | null; roles: Role[]; me: SectionProps["me"]; onClose: () => void; onSaved: () => void }) {
  const [p, setP] = useState(value);
  useEffect(() => setP(value), [value]);
  const set = (k: string, v: any) => setP((x) => (x ? { ...x, [k]: v } : x));
  const choosable = roles.filter((r) => me.isOwner || r.key !== "owner");
  return (
    <Drawer open={!!value} onClose={onClose} title={p?.id ? p.name : "Add staff"} width={460}>
      {p && (
        <div className="flex flex-col gap-4">
          <Field label="Name"><input value={p.name || ""} onChange={(e) => set("name", e.target.value)} className="in" /></Field>
          {!p.id && <Field label="Username" hint="ছোট হাতের অক্ষর, সংখ্যা, . _ -"><input value={p.username || ""} onChange={(e) => set("username", e.target.value.toLowerCase())} className="in" autoComplete="off" /></Field>}
          {!p.viaPortal && <Field label={p.id ? "New password" : "Password"} hint={p.id ? "খালি রাখলে আগেরটাই থাকবে। বদলালে সব ডিভাইস থেকে লগআউট হবে।" : "কমপক্ষে ৮ অক্ষর।"}><input type="text" value={p.password || ""} onChange={(e) => set("password", e.target.value)} className="in font-mono" autoComplete="new-password" /></Field>}
          <Field label="Role"><select value={p.roleId || ""} onChange={(e) => set("roleId", e.target.value)} className="in">{choosable.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select></Field>
          {p.id && p.id !== me.id && <Toggle on={p.active !== false} onChange={(v) => set("active", v)} label="Can sign in" />}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
            <button className="b b-ink" onClick={async () => {
              const body: any = { name: p.name, roleId: p.roleId, active: p.active };
              if (p.password) body.password = p.password;
              const r = await act(() => (p.id ? adminApi.put(`/staff/${p.id}`, body) : adminApi.post("/staff", { ...body, username: p.username })), "Saved");
              if (r) onSaved();
            }}>{p.id ? "Save" : "Add staff"}</button>
            {p.id && p.id !== me.id && <button className="b b-ghost text-[var(--red)]" onClick={async () => { if (window.confirm(`Remove ${p.name}?`) && await act(() => adminApi.del(`/staff/${p.id}`), "Removed")) onSaved(); }}>Remove</button>}
          </div>
        </div>
      )}
    </Drawer>
  );
}

function RoleDrawer({ value, modules, onClose, onSaved }: { value: Partial<Role> | null; modules: string[]; onClose: () => void; onSaved: () => void }) {
  const [r, setR] = useState(value);
  useEffect(() => setR(value ? { ...value, perms: { ...(value.perms || {}) } } : null), [value]);
  const setAll = (lvl: Access) => setR((x) => (x ? { ...x, perms: Object.fromEntries(modules.map((m) => [m, lvl])) as any } : x));
  return (
    <Drawer open={!!value} onClose={onClose} title={r?.id ? `Role · ${r.name}` : "New role"} width={520}>
      {r && (
        <div className="flex flex-col gap-5">
          <Field label="Role name"><input value={r.name || ""} onChange={(e) => setR({ ...r, name: e.target.value })} className="in" placeholder="e.g. Night shift" /></Field>
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="eyebrow">Access per page</span>
              <div className="flex gap-1"><button className="b b-ghost" onClick={() => setAll("edit")}>All edit</button><button className="b b-ghost" onClick={() => setAll("view")}>All view</button><button className="b b-ghost" onClick={() => setAll("none")}>None</button></div></div>
            <div className="mt-2 card">
              {modules.map((m) => (
                <div key={m} className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--line)] last:border-0">
                  <span className="font-medium">{MODULE_LABEL[m] || m}</span>
                  <div className="seg">{(["none", "view", "edit"] as Access[]).map((lvl) => <button key={lvl} data-on={(r.perms?.[m] || "none") === lvl} onClick={() => setR({ ...r, perms: { ...r.perms, [m]: lvl } })}>{lvl === "none" ? "No access" : lvl === "view" ? "View" : "Edit"}</button>)}</div>
                </div>
              ))}
            </div>
            <p className="bn mt-2 text-[12px] text-[var(--mute)]">View = শুধু দেখবে। Edit = বদলাতেও পারবে। "All edit" দিয়ে সব দিয়ে তারপর ১-২টা সরিয়ে দিতে পারেন।</p>
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[var(--line)]">
            <button className="b b-ink" disabled={!r.name?.trim()} onClick={async () => { const x = await act(() => (r.id ? adminApi.put(`/roles/${r.id}`, r) : adminApi.post("/roles", r)), "Role saved"); if (x) onSaved(); }}>Save role</button>
            {r.id && !r.system && <button className="b b-ghost text-[var(--red)]" onClick={async () => { if (window.confirm("Delete this role?") && await act(() => adminApi.del(`/roles/${r.id}`), "Deleted")) onSaved(); }}>Delete</button>}
          </div>
        </div>
      )}
    </Drawer>
  );
}

// ── Settings ──────────────────────────────────────────────────────────────
type S = {
  storeOpen: boolean; notice: string; bkashEnabled: boolean; bkashNumber: string; bkashType: string; nagadEnabled: boolean; nagadNumber: string; nagadType: string;
  uniqueAmount: boolean; orderExpiryMinutes: number; autoDeliver: boolean; supportWhatsapp: string; emailReceipts: boolean;
  smsPath: string; smsSet: boolean; smsLastAt: string | null; couriers: Record<string, { enabled: boolean; hasKey: boolean }>;
};

function Section({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="text-[18px] font-medium tracking-[-0.02em]">{title}</h2>
      {sub && <p className="bn mt-1 text-[13px] text-[var(--mute)]">{sub}</p>}
      <div className="mt-5 flex flex-col gap-5">{children}</div>
    </section>
  );
}

export function Settings({ canEdit }: SectionProps) {
  const { data, setData } = useLoad<S>("/settings");
  const [s, setS] = useState<S | null>(null);
  const [courierKeys, setCourierKeys] = useState<Record<string, { apiKey: string; secret: string }>>({});
  useEffect(() => setS(data), [data]);
  if (!s) return <Empty>Loading…</Empty>;
  const set = (k: keyof S, v: any) => setS({ ...s, [k]: v });
  const save = async () => {
    const couriers: any = {};
    for (const k of Object.keys(s.couriers)) couriers[k] = { enabled: s.couriers[k].enabled, ...(courierKeys[k] || {}) };
    const r = await act(() => adminApi.put<S>("/settings", { ...s, couriers }), "Settings saved");
    if (r) { setData(r as S); setCourierKeys({}); }
  };
  const smsUrl = s.smsPath ? `${window.location.origin}${s.smsPath}` : "";
  return (
    <fieldset disabled={!canEdit}>
      <PageHead title="Settings">{canEdit && <button className="b b-ink" onClick={save}>Save changes</button>}</PageHead>
      <div className="grid xl:grid-cols-2 gap-4 items-start">
        <div className="flex flex-col gap-4">
          <Section title="Store">
            <Toggle on={s.storeOpen} onChange={(v) => set("storeOpen", v)} label="Shop is open for orders" />
            <Field label="Notice on the shop" hint="ক্যাটালগের উপরে ছোট করে দেখাবে। খালি রাখলে কিছু দেখাবে না।"><input value={s.notice} onChange={(e) => set("notice", e.target.value)} className="in bn" placeholder="ঈদের ছুটিতে ডেলিভারি একটু দেরি হতে পারে।" /></Field>
            <Field label="WhatsApp for help" hint="অর্ডার পেজে Help বাটনে যাবে।"><input value={s.supportWhatsapp} onChange={(e) => set("supportWhatsapp", e.target.value)} className="in num" placeholder="01XXXXXXXXX" /></Field>
          </Section>
          <Section title="Payment numbers" sub="কাস্টমার এই নম্বরে Send Money করবে।">
            {(["bkash", "nagad"] as const).map((m) => (
              <div key={m} className="grid sm:grid-cols-[auto_1fr_150px] gap-3 items-end">
                <div className="pb-2"><Toggle on={(s as any)[`${m}Enabled`]} onChange={(v) => set(`${m}Enabled` as keyof S, v)} label={m === "bkash" ? "bKash" : "Nagad"} /></div>
                <Field label="Number"><input value={(s as any)[`${m}Number`]} onChange={(e) => set(`${m}Number` as keyof S, e.target.value)} className="in num" placeholder="01XXXXXXXXX" /></Field>
                <Field label="Account"><select value={(s as any)[`${m}Type`]} onChange={(e) => set(`${m}Type` as keyof S, e.target.value)} className="in"><option value="personal">Personal</option><option value="agent">Agent</option><option value="merchant">Merchant</option></select></Field>
              </div>
            ))}
            <Toggle on={s.uniqueAmount} onChange={(v) => set("uniqueAmount", v)} label="Add a few taka so every open order has its own amount" />
            <p className="bn -mt-3 text-[12px] text-[var(--mute)]">চালু থাকলে TrxID ছাড়াই শুধু টাকার অংক দেখে পেমেন্ট মিলে যায়। দুইটা অর্ডার একই অংক চাইবে না।</p>
            <Field label="Payment window (minutes)" hint="এই সময়ের মধ্যে পেমেন্ট করতে বলা হবে। ৪৮ ঘণ্টা পর আনপেইড অর্ডার নিজে বাতিল হয়।"><input type="number" min={15} value={s.orderExpiryMinutes} onChange={(e) => set("orderExpiryMinutes", Number(e.target.value))} className="in num w-[120px]" /></Field>
          </Section>
          <Section title="Delivery">
            <Toggle on={s.autoDeliver} onChange={(v) => set("autoDeliver", v)} label="Deliver from stock as soon as payment is verified" />
          </Section>
        </div>
        <div className="flex flex-col gap-4">
          <Section title="Automatic payment check (SMS)" sub="bKash/Nagad সিম যে Android ফোনে আছে, সেখানে একটা SMS ফরওয়ার্ডার অ্যাপ বসালে প্রতিটা টাকা আসার SMS এখানে আসবে, আর অর্ডার নিজে থেকে Paid হবে।">
            <div className="flex items-center gap-3 text-[13px]">
              <span className={`h-2.5 w-2.5 rounded-full ${s.smsLastAt && Date.now() - new Date(s.smsLastAt).getTime() < 864e5 ? "bg-[#1f9d55]" : "bg-[rgba(12,11,13,.25)]"}`} />
              Last SMS received: <b>{ago(s.smsLastAt)}</b>
            </div>
            {canEdit && (smsUrl ? (
              <Field label="Forward SMS to this URL (POST)" hint="এই লিংক গোপন রাখুন। কেউ জেনে গেলে নতুন লিংক বানান।">
                <div className="flex gap-2"><input readOnly value={smsUrl} className="in text-[12px] font-mono" /><button type="button" className="b" onClick={() => navigator.clipboard?.writeText(smsUrl).then(() => toast("Copied"))}>Copy</button></div>
              </Field>
            ) : <p className="bn text-[13px]">এখনো লিংক বানানো হয়নি।</p>)}
            {canEdit && <button type="button" className="b self-start" onClick={async () => { if (s.smsSet && !window.confirm("Make a new link? The old one stops working.")) return; const r = await act(() => adminApi.post<S>("/settings/sms-token"), "New link ready"); if (r) { setData(r as S); } }}>{s.smsSet ? "Make a new link" : "Create link"}</button>}
            <ol className="bn list-decimal pl-5 text-[13px] leading-relaxed text-[rgba(12,11,13,.75)] space-y-1">
              <li>ফোনে Play Store থেকে একটা "SMS to URL / SMS Forwarder" অ্যাপ নিন (যেমন "SMS Forwarder" বা "Forward SMS to URL")।</li>
              <li>ফিল্টার: প্রেরক <b>bKash</b> ও <b>NAGAD</b>। Method POST, URL উপরেরটা।</li>
              <li>বডি JSON: <code className="font-mono text-[12px]">{`{"from":"%from%","text":"%text%"}`}</code> (অ্যাপ অনুযায়ী নাম আলাদা হতে পারে; from/sender আর text/message দুটোই চলে)।</li>
              <li>ফোনে ব্যাটারি সেভারে অ্যাপটা বাদ দিন, ইন্টারনেট চালু রাখুন। নিজে ১০ টাকা পাঠিয়ে "Last SMS" আপডেট হয় কিনা দেখুন।</li>
            </ol>
            <p className="bn text-[12px] text-[var(--mute)]">শুধু bKash/NAGAD থেকে আসা "টাকা পেয়েছেন" ধরনের SMS নেওয়া হয়। একই TrxID দুইবার গোনা হয় না। না মিললে Payments পেজে অপেক্ষা করে।</p>
          </Section>
          <Section title="Couriers" sub="এখন সব ডিজিটাল প্রোডাক্ট, তাই কুরিয়ার বন্ধ। পরে ফিজিক্যাল কিছু বেচলে চালু করবেন।">
            {Object.entries(s.couriers).map(([k, c]) => (
              <div key={k} className="flex flex-col gap-2 border-b border-[var(--line)] pb-4 last:border-0 last:pb-0">
                <Toggle on={c.enabled} onChange={(v) => set("couriers", { ...s.couriers, [k]: { ...c, enabled: v } })} label={k === "redx" ? "RedX" : k[0].toUpperCase() + k.slice(1)} />
                {c.enabled && (
                  <div className="grid sm:grid-cols-2 gap-2">
                    <input placeholder={c.hasKey ? "API key saved · type to replace" : "API key"} value={courierKeys[k]?.apiKey || ""} onChange={(e) => setCourierKeys({ ...courierKeys, [k]: { ...(courierKeys[k] || { secret: "" }), apiKey: e.target.value } })} className="in font-mono text-[12px]" />
                    <input placeholder="Secret" value={courierKeys[k]?.secret || ""} onChange={(e) => setCourierKeys({ ...courierKeys, [k]: { ...(courierKeys[k] || { apiKey: "" }), secret: e.target.value } })} className="in font-mono text-[12px]" />
                  </div>
                )}
              </div>
            ))}
          </Section>
        </div>
      </div>
    </fieldset>
  );
}

// ── Activity log ──────────────────────────────────────────────────────────
export function Audit() {
  const { data } = useLoad<{ id: string; staffName: string; action: string; target: string; meta: any; at: string }[]>("/audit");
  return (
    <>
      <PageHead title="Activity log" sub="কে কখন কী করেছে। শেষ ৩০০টা।" />
      <div className="card overflow-x-auto">
        {!data ? <Empty>Loading…</Empty> : !data.length ? <Empty>এখনো কিছু নেই।</Empty> : (
          <table>
            <thead><tr><th>When</th><th>Who</th><th>What</th><th>On</th></tr></thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id}>
                  <td className="text-[13px] whitespace-nowrap">{fmtDate(r.at)}</td>
                  <td className="font-medium">{r.staffName}</td>
                  <td className="text-[13px] font-mono">{r.action}</td>
                  <td className="text-[13px] text-[var(--mute)] max-w-[320px] truncate" title={JSON.stringify(r.meta)}>{r.target}{r.meta?.orderNo ? ` → ${r.meta.orderNo}` : ""}{r.meta?.count ? ` (${r.meta.count})` : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
