import { Component, type ReactNode } from "react";

/** Shows a friendly "something went wrong" screen instead of a blank page when a page crashes. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error("[page crash]", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-6">
        <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-center space-y-3">
          <p className="text-lg font-semibold text-white">Something went wrong on this page</p>
          <p className="text-sm text-slate-400">Your data is safe. Reload the page; if it keeps happening, go back to the dashboard.</p>
          <p className="text-[11px] text-slate-600 font-mono break-all">{this.state.error.message}</p>
          <div className="flex gap-2 justify-center pt-1">
            <button className="px-4 h-9 rounded-lg bg-primary text-primary-foreground text-sm font-medium" onClick={() => window.location.reload()}>Reload</button>
            <button className="px-4 h-9 rounded-lg border border-slate-700 text-slate-300 text-sm" onClick={() => { window.location.href = import.meta.env.BASE_URL || "/"; }}>Dashboard</button>
          </div>
        </div>
      </div>
    );
  }
}
