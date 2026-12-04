import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Megaphone, X, AlertTriangle } from "lucide-react";
import { getAuthToken, useAuth } from "@/lib/auth";

interface Announcement { id: string; title: string; message: string; level: string }

const LEVEL: Record<string, string> = {
  info: "bg-sky-500/10 border-sky-500/25 text-sky-200",
  success: "bg-emerald-500/10 border-emerald-500/25 text-emerald-200",
  warning: "bg-amber-500/10 border-amber-500/30 text-amber-200",
};
const KEY = "dismissed_announcements";

/** Messages from SaaS Network > Plans & Rules > Announcements, plus a grace-period warning. */
export function AnnouncementBar() {
  const { user } = useAuth();
  const [dismissed, setDismissed] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; }
  });
  const { data = [] } = useQuery<Announcement[]>({
    queryKey: ["announcements"],
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.BASE_URL.replace(/\/$/, "")}/api/announcements`, { headers: { Authorization: `Bearer ${getAuthToken()}` } });
      return res.ok ? res.json() : [];
    },
    enabled: !!user,
    refetchInterval: 5 * 60 * 1000,
  });
  const dismiss = (id: string) => {
    const next = [...dismissed, id].slice(-50);
    setDismissed(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  };
  const visible = data.filter((a) => !dismissed.includes(a.id));
  const inGrace = Boolean((user as any)?.inGracePeriod) && user?.role === "admin";
  if (!visible.length && !inGrace) return null;
  return (
    <div className="shrink-0">
      {inGrace && (
        <div className="border-b px-4 py-2 flex items-center gap-2 text-xs bg-red-500/10 border-red-500/30 text-red-200">
          <AlertTriangle size={14} className="shrink-0" />
          <span className="flex-1">Your plan has ended. The panel stays open for a few more days, then it locks.</span>
          <Link href="/pricing" className="font-semibold underline shrink-0">Renew now</Link>
        </div>
      )}
      {visible.map((a) => (
        <div key={a.id} className={`border-b px-4 py-2 flex items-start gap-2 text-xs ${LEVEL[a.level] || LEVEL.info}`}>
          <Megaphone size={14} className="shrink-0 mt-0.5" />
          <p className="flex-1">{a.title && <b>{a.title}: </b>}{a.message}</p>
          <button onClick={() => dismiss(a.id)} aria-label="Hide this message" className="opacity-70 hover:opacity-100 shrink-0"><X size={14} /></button>
        </div>
      ))}
    </div>
  );
}
