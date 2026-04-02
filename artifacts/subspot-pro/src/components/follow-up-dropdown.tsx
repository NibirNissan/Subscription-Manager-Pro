import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, Check, MessageCircle, RefreshCw, XCircle, Clock } from "lucide-react";
import { getAuthToken } from "@/lib/auth";

export type FollowUpStatus = "Pending" | "Messaged" | "Will Renew" | "Cancelled";

const BASE = () => import.meta.env.BASE_URL.replace(/\/$/, "");

export const STATUS_CONFIG: Record<FollowUpStatus, {
  label: string;
  icon: any;
  badgeClass: string;
  rowClass: string;
  menuClass: string;
}> = {
  Pending: {
    label: "Pending",
    icon: Clock,
    badgeClass: "bg-slate-700/60 text-slate-400 border-slate-600/40",
    rowClass: "",
    menuClass: "text-slate-300",
  },
  Messaged: {
    label: "Messaged",
    icon: MessageCircle,
    badgeClass: "bg-blue-500/15 text-blue-400 border-blue-500/30",
    rowClass: "bg-blue-500/5 border-l-2 border-l-blue-500/50",
    menuClass: "text-blue-400",
  },
  "Will Renew": {
    label: "Will Renew",
    icon: RefreshCw,
    badgeClass: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    rowClass: "bg-emerald-500/5 border-l-2 border-l-emerald-500/50",
    menuClass: "text-emerald-400",
  },
  Cancelled: {
    label: "Cancelled",
    icon: XCircle,
    badgeClass: "bg-red-500/15 text-red-400 border-red-500/30",
    rowClass: "bg-red-500/5 border-l-2 border-l-red-500/50",
    menuClass: "text-red-400",
  },
};

const ALL_STATUSES: FollowUpStatus[] = ["Pending", "Messaged", "Will Renew", "Cancelled"];

interface FollowUpDropdownProps {
  subscriptionId: string;
  currentStatus: FollowUpStatus;
  onStatusChange: (id: string, status: FollowUpStatus) => void;
}

export async function patchFollowUpStatus(id: string, status: FollowUpStatus): Promise<void> {
  const token = getAuthToken();
  const res = await fetch(`${BASE()}/api/subscriptions/${id}/follow-up-status`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify({ followUpStatus: status }),
  });
  if (!res.ok) throw new Error("Failed to update status");
}

export function FollowUpDropdown({ subscriptionId, currentStatus, onStatusChange }: FollowUpDropdownProps) {
  const [isUpdating, setIsUpdating] = useState(false);
  const cfg = STATUS_CONFIG[currentStatus] ?? STATUS_CONFIG.Pending;
  const Icon = cfg.icon;

  const handleSelect = async (status: FollowUpStatus) => {
    if (status === currentStatus || isUpdating) return;
    setIsUpdating(true);
    try {
      onStatusChange(subscriptionId, status);
      await patchFollowUpStatus(subscriptionId, status);
    } catch {
      onStatusChange(subscriptionId, currentStatus);
    } finally {
      setIsUpdating(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className={`h-7 px-2 gap-1 text-xs border ${cfg.badgeClass} hover:opacity-80`}
          disabled={isUpdating}
        >
          <Icon size={11} />
          <span className="hidden sm:inline">{cfg.label}</span>
          <ChevronDown size={10} className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        <DropdownMenuLabel className="text-xs text-muted-foreground">Follow-up Status</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {ALL_STATUSES.map(status => {
          const s = STATUS_CONFIG[status];
          const SIcon = s.icon;
          const isActive = status === currentStatus;
          return (
            <DropdownMenuItem
              key={status}
              onClick={() => handleSelect(status)}
              className={`gap-2 text-sm cursor-pointer ${s.menuClass}`}
            >
              <SIcon size={13} />
              <span>{s.label}</span>
              {isActive && <Check size={12} className="ml-auto opacity-70" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function FollowUpBadge({ status }: { status: FollowUpStatus }) {
  if (!status || status === "Pending") return null;
  const cfg = STATUS_CONFIG[status];
  const Icon = cfg.icon;
  return (
    <Badge className={`text-[10px] gap-1 border px-1.5 py-0.5 font-medium ${cfg.badgeClass}`}>
      <Icon size={9} /> {cfg.label}
    </Badge>
  );
}
