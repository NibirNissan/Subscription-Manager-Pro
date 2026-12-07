// Small UI kit for the shop CMS: same type and colours as the store, but calm
// and dense enough for daily work.
import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";

export const ADMIN_CSS = `
.sa{--ink:#0c0b0d;--paper:#f3efe8;--card:#fbf9f5;--red:#c50337;--red2:#e0103f;--line:rgba(12,11,13,.1);--mute:rgba(12,11,13,.55);background:var(--paper);color:var(--ink);font-family:'Inter Tight',Inter,system-ui,sans-serif;-webkit-font-smoothing:antialiased;font-size:14px}
.sa .bn{font-family:'Hind Siliguri','Inter Tight',sans-serif}
.sa .serif{font-family:'Instrument Serif',Georgia,serif;font-style:italic;font-weight:400}
.sa .num{font-variant-numeric:tabular-nums}
.sa .eyebrow{font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--mute);font-weight:600}
.sa .b{display:inline-flex;align-items:center;justify-content:center;gap:.4rem;height:36px;padding:0 14px;border-radius:999px;font-weight:600;font-size:13px;border:1px solid var(--line);background:var(--card);transition:background .15s,border-color .15s,color .15s;white-space:nowrap}
.sa .b:hover{border-color:rgba(12,11,13,.3)}
.sa .b:disabled{opacity:.45;pointer-events:none}
.sa .b-ink{background:var(--ink);color:var(--paper);border-color:var(--ink)}
.sa .b-ink:hover{background:#2a272d}
.sa .b-red{background:var(--red);color:#fff;border-color:var(--red)}
.sa .b-red:hover{background:var(--red2)}
.sa .b-ghost{background:transparent;border-color:transparent}
.sa .b-ghost:hover{background:rgba(12,11,13,.05)}
.sa .in{height:38px;width:100%;border:1px solid var(--line);border-radius:10px;background:#fff;padding:0 12px;outline:none;transition:border-color .15s}
.sa textarea.in{height:auto;padding:10px 12px;line-height:1.5}
.sa .in:focus{border-color:var(--ink)}
.sa .card{background:var(--card);border:1px solid var(--line);border-radius:16px}
.sa table{width:100%;border-collapse:collapse}
.sa th{font-size:11px;letter-spacing:.1em;text-transform:uppercase;color:var(--mute);font-weight:600;text-align:left;padding:10px 12px;border-bottom:1px solid var(--line);white-space:nowrap}
.sa td{padding:12px;border-bottom:1px solid var(--line);vertical-align:middle}
.sa tbody tr{transition:background .12s}
.sa tbody tr.click:hover{background:rgba(12,11,13,.03);cursor:pointer}
.sa .seg{display:inline-flex;border:1px solid var(--line);border-radius:999px;padding:2px;background:#fff}
.sa .seg button{height:28px;padding:0 10px;border-radius:999px;font-size:12px;font-weight:600;color:var(--mute)}
.sa .seg button[data-on="true"]{background:var(--ink);color:var(--paper)}
`;

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow">{label}</span>
      <div className="mt-1.5">{children}</div>
      {hint && <span className="bn block mt-1 text-[12px] text-[var(--mute)]">{hint}</span>}
    </label>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="inline-flex items-center gap-2.5">
      <span className={`relative block shrink-0 h-6 w-10 rounded-full transition-colors ${on ? "bg-[var(--ink)]" : "bg-[rgba(12,11,13,.15)]"}`}>
        <span className={`absolute left-0 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${on ? "translate-x-[18px]" : "translate-x-0.5"}`} />
      </span>
      {label && <span className="text-[14px]">{label}</span>}
    </button>
  );
}

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.7)]",
  review: "bg-[#fff1d6] text-[#7a4b00]",
  paid: "bg-[#e3efff] text-[#0b4aa2]",
  delivered: "bg-[#e1f5e7] text-[#11643a]",
  cancelled: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.45)] line-through",
  refunded: "bg-[#fde4ea] text-[#9b0f33]",
  matched: "bg-[#e1f5e7] text-[#11643a]",
  unmatched: "bg-[#fff1d6] text-[#7a4b00]",
  ignored: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.45)]",
  free: "bg-[#e1f5e7] text-[#11643a]",
  sold: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.6)]",
  void: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.4)] line-through",
  active: "bg-[#e1f5e7] text-[#11643a]",
  draft: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.6)]",
  hidden: "bg-[rgba(12,11,13,.06)] text-[rgba(12,11,13,.45)]",
};
const STATUS_LABEL: Record<string, string> = { pending: "Awaiting payment", review: "Check payment", paid: "Paid · to deliver" };
export function Pill({ s, label }: { s: string; label?: string }) {
  return <span className={`inline-flex items-center h-6 px-2.5 rounded-full text-[12px] font-semibold whitespace-nowrap ${STATUS_STYLE[s] || STATUS_STYLE.pending}`}>{label ?? STATUS_LABEL[s] ?? s[0].toUpperCase() + s.slice(1)}</span>;
}

export function Drawer({ open, onClose, title, children, width = 560 }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; width?: number }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div className="fixed inset-0 z-[80] bg-black/30" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.aside role="dialog" className="fixed right-0 top-0 bottom-0 z-[81] w-full bg-[var(--paper)] flex flex-col shadow-2xl" style={{ maxWidth: width }}
            initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.35, ease: [0.2, 0.7, 0.2, 1] }}>
            <div className="flex items-center justify-between gap-4 px-6 h-16 border-b border-[var(--line)] shrink-0">
              <div className="text-[17px] font-semibold tracking-[-0.01em] truncate">{title}</div>
              <button onClick={onClose} className="b b-ghost">Close</button>
            </div>
            <div className="flex-1 overflow-y-auto p-6">{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 mb-6">
      <div>
        <h1 className="text-[30px] sm:text-[36px] leading-[1.05] tracking-[-0.035em] font-medium">{title}</h1>
        {sub && <p className="bn mt-1.5 text-[14px] text-[var(--mute)] max-w-[640px]">{sub}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="bn py-14 text-center text-[var(--mute)]">{children}</div>;
}

// Tiny toast for the CMS
let pushToast: (m: string, bad?: boolean) => void = () => {};
export const toast = (m: string, bad = false) => pushToast(m, bad);
export function Toasts() {
  const [items, setItems] = useState<{ id: number; m: string; bad: boolean }[]>([]);
  useEffect(() => {
    pushToast = (m, bad = false) => {
      const id = Date.now() + Math.random();
      setItems((x) => [...x, { id, m, bad }]);
      setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 3200);
    };
  }, []);
  return (
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-[100] flex flex-col items-center gap-2">
      <AnimatePresence>
        {items.map((i) => (
          <motion.div key={i.id} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
            className={`bn px-4 h-10 rounded-full flex items-center text-[13px] font-medium shadow-lg ${i.bad ? "bg-[var(--red)] text-white" : "bg-[var(--ink)] text-[var(--paper)]"}`}>{i.m}</motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export const fmtDate = (d?: string | null) => (d ? new Date(d).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const ago = (d?: string | null) => {
  if (!d) return "never";
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};
