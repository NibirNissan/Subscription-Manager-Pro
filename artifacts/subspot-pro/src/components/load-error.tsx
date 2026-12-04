import { AlertTriangle, RefreshCw } from "lucide-react";

/** Red banner shown when a page's data could not be loaded, instead of a silent empty list. */
export function LoadError({ error, onRetry, what = "data" }: { error: unknown; onRetry?: () => void; what?: string }) {
  if (!error) return null;
  const msg = error instanceof Error ? error.message : String(error);
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm">
      <AlertTriangle size={16} className="text-red-400 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <p className="text-red-300 font-medium">Could not load {what}.</p>
        <p className="text-red-300/70 text-xs break-words">{msg || "Check your internet and try again."}</p>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="shrink-0 inline-flex items-center gap-1.5 rounded-lg border border-red-500/40 px-2.5 h-8 text-xs text-red-200 hover:bg-red-500/15">
          <RefreshCw size={12} /> Try again
        </button>
      )}
    </div>
  );
}
