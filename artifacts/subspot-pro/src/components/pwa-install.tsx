import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Compass, MoreHorizontal, Share, Smartphone, SquarePlus, X } from "lucide-react";
import { isInAppBrowser, usePwaInstall } from "@/lib/pwa";

const HIDE_KEY = "install_hidden_until";
const HIDE_MS = 7 * 24 * 60 * 60 * 1000;

function useDismiss() {
  const [hidden, setHidden] = useState(() => {
    try { return Number(localStorage.getItem(HIDE_KEY)) > Date.now(); } catch { return false; }
  });
  const hide = () => {
    setHidden(true);
    try { localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_MS)); } catch {}
  };
  return { hidden, hide };
}

/** iPhone and iPad have no install button, so show the steps. */
function IosGuide({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const steps: { icon: ReactNode; bn: string; en: string }[] = [
    ...(isInAppBrowser
      ? [{ icon: <Compass size={20} />, bn: "আগে পেজটি Safari তে খুলুন", en: "First open this page in Safari" }]
      : []),
    { icon: <Share size={20} />, bn: "Share বাটনে চাপ দিন", en: "Tap the Share button" },
    { icon: <SquarePlus size={20} />, bn: "\"Add to Home Screen\" বেছে নিন", en: "Choose Add to Home Screen" },
    { icon: <Smartphone size={20} />, bn: "উপরে \"Add\" চাপ দিন, শেষ!", en: "Tap Add, and you are done" },
  ];

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-black/60 sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Install on iPhone" onClick={e => e.stopPropagation()}
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl p-5 pb-8 shadow-2xl"
        style={{ background: "#fff", color: "#0f172a", fontFamily: "'Hind Siliguri', Inter, system-ui, sans-serif" }}>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-lg font-bold">iPhone এ অ্যাপ ইনস্টল করুন</p>
            <p className="text-sm" style={{ color: "#64748b" }}>Install on your iPhone</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="w-9 h-9 -mr-1 -mt-1 flex items-center justify-center rounded-full" style={{ background: "#f1f5f9" }}>
            <X size={18} />
          </button>
        </div>
        <ol className="mt-5 space-y-4">
          {steps.map((s, i) => (
            <li key={s.en} className="flex items-center gap-3">
              <span className="w-11 h-11 shrink-0 rounded-xl flex items-center justify-center" style={{ background: "#e8f0fe", color: "#0a66d8" }}>{s.icon}</span>
              <span>
                <span className="block font-semibold leading-snug">{i + 1}. {s.bn}</span>
                <span className="block text-sm" style={{ color: "#64748b" }}>{s.en}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-5 text-sm flex items-center gap-1.5 flex-wrap" style={{ color: "#475569" }}>
          Share বাটন না দেখলে আগে <MoreHorizontal size={16} aria-label="More" /> চাপ দিন।
        </p>
      </div>
    </div>,
    document.body,
  );
}

function useInstallAction() {
  const { mode, install } = usePwaInstall();
  const [guide, setGuide] = useState(false);
  return {
    available: mode !== null,
    start: () => { if (mode === "ios") setGuide(true); else void install(); },
    guide: guide ? <IosGuide onClose={() => setGuide(false)} /> : null,
  };
}

/** A plain button for menus and headers. Renders nothing when the app cannot be installed. */
export function InstallLink({ className, children }: { className?: string; children: ReactNode }) {
  const { available, start, guide } = useInstallAction();
  if (!available) return null;
  return <><button type="button" onClick={start} className={className}>{children}</button>{guide}</>;
}

/** Slim bar under the customer portal header. */
export function InstallStrip() {
  const { available, start, guide } = useInstallAction();
  const { hidden, hide } = useDismiss();
  if (!available || hidden) return null;
  return (
    <div className="relative max-w-5xl mx-auto px-4">
      <div className="flex items-center gap-2 rounded-2xl border border-white/15 bg-white/10 pl-3 pr-1.5 py-1.5">
        <Smartphone size={18} className="shrink-0 text-white/80" />
        <p className="flex-1 min-w-0 text-sm leading-snug text-white/90">মোবাইলে অ্যাপের মতো ব্যবহার করুন</p>
        <button type="button" onClick={start} className="shrink-0 h-9 px-3.5 rounded-full text-sm font-semibold" style={{ background: "#fff", color: "#0f172a" }}>
          ইনস্টল
        </button>
        <button type="button" onClick={hide} aria-label="বন্ধ করুন" className="shrink-0 w-8 h-9 flex items-center justify-center text-white/60 hover:text-white">
          <X size={16} />
        </button>
      </div>
      {guide}
    </div>
  );
}
