import { Smartphone, X, Download } from "lucide-react";
import { useState } from "react";
import { usePWAInstall } from "@/hooks/use-pwa-install";

export function PWAInstallBanner() {
  const { canInstall, triggerInstall } = usePWAInstall();
  const [dismissed, setDismissed] = useState(false);

  if (!canInstall || dismissed) return null;

  return (
    <div className="fixed bottom-24 right-4 z-40 max-w-[280px] animate-in slide-in-from-bottom-4 fade-in duration-300">
      <div
        className="relative rounded-2xl overflow-hidden border border-indigo-500/30 shadow-2xl"
        style={{ background: "linear-gradient(135deg, var(--color-indigo-950) 0%, #0f172a 60%, #0B0F1A 100%)" }}
      >
        {/* Top shimmer */}
        <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-indigo-500 via-violet-400 to-transparent" />
        {/* Glow orb */}
        <div className="absolute -top-8 -right-8 w-28 h-28 bg-indigo-600/20 rounded-full blur-2xl pointer-events-none" />

        <div className="relative p-4 pr-9">
          {/* Dismiss */}
          <button
            onClick={() => setDismissed(true)}
            className="absolute top-3 right-3 text-slate-500 hover:text-slate-300 transition-colors"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>

          <div className="flex items-center gap-3 mb-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ background: "linear-gradient(135deg, var(--color-indigo-500), var(--color-indigo-600))", boxShadow: "0 0 16px 0 color-mix(in oklab, var(--color-indigo-500) 40%, transparent)" }}
            >
              <Smartphone size={18} className="text-white" />
            </div>
            <div>
              <p className="text-white font-semibold text-sm leading-tight">Install App</p>
              <p className="text-slate-400 text-[11px]">Works offline · No App Store needed</p>
            </div>
          </div>

          <button
            onClick={triggerInstall}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-sm font-semibold text-white transition-all duration-200 hover:opacity-90 active:scale-95"
            style={{ background: "linear-gradient(135deg, var(--color-indigo-500) 0%, var(--color-indigo-600) 100%)", boxShadow: "0 4px 14px 0 color-mix(in oklab, var(--color-indigo-500) 40%, transparent)" }}
          >
            <Download size={15} />
            Download Official App
          </button>
        </div>
      </div>
    </div>
  );
}
