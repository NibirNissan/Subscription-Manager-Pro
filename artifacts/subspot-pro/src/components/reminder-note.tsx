import { useState, useRef, useEffect, useCallback } from "react";
import { StickyNote, Check, RefreshCw, X } from "lucide-react";
import { getAuthToken } from "@/lib/auth";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

interface ReminderNoteProps {
  subscriptionId: string;
  initialNote: string;
  onNoteChange: (id: string, note: string) => void;
}

export function ReminderNote({ subscriptionId, initialNote, onNoteChange }: ReminderNoteProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(initialNote);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const hasNote = initialNote.trim().length > 0;
  const isDirty = text !== initialNote;

  useEffect(() => {
    setText(initialNote);
  }, [initialNote]);

  useEffect(() => {
    if (open) {
      setTimeout(() => textareaRef.current?.focus(), 50);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleClick = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  const save = useCallback(async (note: string) => {
    setSaving(true);
    setError(false);
    try {
      const token = getAuthToken();
      const res = await fetch(`${getApiBase()}/api/subscriptions/${subscriptionId}/reminder-note`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ reminderNote: note }),
      });
      if (!res.ok) throw new Error();
      const updated = await res.json();
      onNoteChange(subscriptionId, updated.reminderNote ?? note);
      setSaved(true);
      setTimeout(() => setSaved(false), 1500);
    } catch {
      setError(true);
      setTimeout(() => setError(false), 2000);
    } finally {
      setSaving(false);
    }
  }, [subscriptionId, onNoteChange]);

  const handleSave = () => {
    save(text);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      handleSave();
    }
    if (e.key === "Escape") {
      setOpen(false);
      setText(initialNote);
    }
  };

  return (
    <div className="relative inline-block">
      <button
        onClick={() => setOpen(o => !o)}
        title={hasNote ? `Note: ${initialNote}` : "Add reminder note"}
        className={`p-1.5 rounded-lg transition-all ${
          hasNote
            ? "text-yellow-400 hover:text-yellow-300 bg-yellow-500/10 hover:bg-yellow-500/20"
            : "text-slate-600 hover:text-slate-400 hover:bg-slate-700/40"
        }`}
      >
        <StickyNote size={14} />
      </button>

      {open && (
        <div
          ref={panelRef}
          className="absolute left-0 top-8 z-30 w-60 rounded-xl border border-slate-700 bg-slate-900 shadow-2xl shadow-black/60 p-2.5"
          style={{ minWidth: "240px" }}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-yellow-500/80 flex items-center gap-1">
              <StickyNote size={10} /> Quick Note
            </span>
            <button
              onClick={() => { setOpen(false); setText(initialNote); }}
              className="text-slate-600 hover:text-slate-400 p-0.5 rounded"
            >
              <X size={12} />
            </button>
          </div>

          <textarea
            ref={textareaRef}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="e.g. Will pay tomorrow, Waiting for bKash…"
            maxLength={500}
            rows={3}
            className="w-full resize-none bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-yellow-500/50 focus:ring-1 focus:ring-yellow-500/20 transition-colors"
          />

          <div className="flex items-center justify-between mt-2">
            <span className={`text-[10px] ${text.length > 450 ? "text-amber-400" : "text-slate-600"}`}>
              {text.length}/500
            </span>
            <div className="flex items-center gap-1.5">
              {hasNote && text.trim() !== "" && (
                <button
                  onClick={() => { setText(""); save(""); }}
                  className="px-2 py-1 text-[11px] text-slate-500 hover:text-red-400 rounded transition-colors"
                  title="Clear note"
                >
                  Clear
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving || !isDirty}
                className={`px-2.5 py-1 text-[11px] rounded flex items-center gap-1 font-medium transition-all ${
                  error
                    ? "bg-red-500/20 text-red-400"
                    : saved
                    ? "bg-emerald-500/20 text-emerald-400"
                    : "bg-yellow-500/20 text-yellow-300 hover:bg-yellow-500/30 disabled:opacity-40 disabled:cursor-not-allowed"
                }`}
              >
                {saving ? (
                  <><RefreshCw size={10} className="animate-spin" /> Saving</>
                ) : error ? (
                  <>Failed</>
                ) : saved ? (
                  <><Check size={10} /> Saved!</>
                ) : (
                  <><Check size={10} /> Save</>
                )}
              </button>
            </div>
          </div>
          <p className="text-[10px] text-slate-700 mt-1.5 text-right">Ctrl+Enter to save</p>
        </div>
      )}
    </div>
  );
}
