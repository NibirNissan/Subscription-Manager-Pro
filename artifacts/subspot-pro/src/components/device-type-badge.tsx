import { Monitor, Tv } from "lucide-react";

export type DeviceKind = "TV" | "TV+All" | "Mobile/PC";

/** Same rule as the server: saved Device Type wins; old entries that only wrote "TV" in Device Name count as TV. */
export function deviceKind(sub: { deviceType?: string; deviceName?: string }): DeviceKind {
  if (sub.deviceType === "TV" || sub.deviceType === "TV+All") return sub.deviceType;
  const name = sub.deviceName || "";
  if (/tv/i.test(name)) return /all|\+|phone|mobile|pc/i.test(name.replace(/tv/ig, "")) ? "TV+All" : "TV";
  return "Mobile/PC";
}

const STYLE: Record<DeviceKind, { label: string; cls: string; icon: typeof Tv }> = {
  "TV": { label: "TV", cls: "bg-fuchsia-500/10 text-fuchsia-300 border-fuchsia-500/30", icon: Tv },
  "TV+All": { label: "TV + All", cls: "bg-violet-500/10 text-violet-300 border-violet-500/30", icon: Tv },
  "Mobile/PC": { label: "Phone/PC", cls: "bg-slate-500/10 text-slate-400 border-slate-600/40", icon: Monitor },
};

export function DeviceTypeBadge({ sub, className = "" }: { sub: { deviceType?: string; deviceName?: string }; className?: string }) {
  const k = deviceKind(sub);
  const s = STYLE[k];
  const Icon = s.icon;
  return (
    <span title={`Device type: ${s.label}`} className={`inline-flex items-center gap-1 rounded border px-1.5 py-px text-[10px] font-semibold whitespace-nowrap ${s.cls} ${className}`}>
      <Icon size={10} /> {s.label}
    </span>
  );
}
