import { useMemo, useState } from "react";
import { ArrowLeftRight, Check, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DeviceTypeBadge } from "@/components/device-type-badge";
import { getAuthToken } from "@/lib/auth";
import { useToast } from "@/hooks/use-toast";

type SharedAccount = { product: string; gmail: string; profiles: any[]; totalSlots: number; usedSlots: number; isDead?: boolean };

/**
 * Swap a customer with a customer on another account of the same product.
 * Works even when both accounts are full, because each customer takes the other's place.
 */
export function SwapAccountPanel({
  sub,
  sharedAccounts,
  initialGmail = "",
  onDone,
}: {
  sub: any;
  sharedAccounts: SharedAccount[];
  initialGmail?: string;
  onDone: () => void;
}) {
  const { toast } = useToast();
  const [query, setQuery] = useState(initialGmail);
  const [targetGmail, setTargetGmail] = useState(initialGmail);
  const [target, setTarget] = useState<any | null>(null);
  const [swapProfiles, setSwapProfiles] = useState(false);
  const [pending, setPending] = useState(false);

  const currentGmail = (sub.gmail || "").trim().toLowerCase();
  const accounts = useMemo(
    () =>
      sharedAccounts.filter(
        (a) => a.product === sub.product && (a.gmail || "").trim().toLowerCase() !== currentGmail && a.profiles.length > 0,
      ),
    [sharedAccounts, sub.product, currentGmail],
  );

  const q = query.trim().toLowerCase();
  const matches = useMemo(() => {
    if (!q) return accounts;
    return accounts.filter(
      (a) =>
        a.gmail.toLowerCase().includes(q) ||
        a.profiles.some(
          (p: any) =>
            (p.customerName || "").toLowerCase().includes(q) ||
            (p.profileName || "").toLowerCase().includes(q) ||
            (p.whatsappNumber || "").replace(/\D/g, "").includes(q.replace(/\D/g, "") || "\u0000"),
        ),
    );
  }, [accounts, q]);

  const chosenAccount = accounts.find((a) => a.gmail.toLowerCase() === targetGmail.trim().toLowerCase()) || null;

  const handleSwap = async () => {
    if (!target) return;
    setPending(true);
    try {
      const base = import.meta.env.BASE_URL.replace(/\/$/, "");
      const res = await fetch(`${base}/api/subscriptions/${sub.id}/swap`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${getAuthToken()}` },
        body: JSON.stringify({ targetId: target.id, swapProfiles }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Swap failed");
      }
      toast({ title: "Swapped", description: `${sub.customerName} and ${target.customerName} exchanged accounts.` });
      onDone();
    } catch (e: any) {
      toast({ title: "Swap failed", description: e.message, variant: "destructive" });
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {!chosenAccount ? (
        <div className="space-y-2">
          <Label>Find the other account</Label>
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Gmail, customer name or number…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              autoFocus
            />
          </div>
          <div className="max-h-64 overflow-y-auto rounded-md border border-border divide-y divide-border">
            {matches.length === 0 && <p className="p-3 text-xs text-muted-foreground">No other {sub.product} account matches.</p>}
            {matches.slice(0, 40).map((a) => (
              <button
                key={a.gmail}
                type="button"
                onClick={() => { setTargetGmail(a.gmail); setTarget(null); }}
                className="w-full text-left px-3 py-2 hover:bg-muted/50 flex items-center justify-between gap-2"
              >
                <span className="truncate text-sm">{a.gmail}</span>
                <span className={`shrink-0 text-[10px] font-mono ${a.isDead ? "text-red-400" : a.usedSlots >= a.totalSlots ? "text-amber-400" : "text-emerald-400"}`}>
                  {a.isDead ? "dead" : `${a.usedSlots}/${a.totalSlots}`}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Label className="truncate">Swap with whom on {chosenAccount.gmail}?</Label>
            <button type="button" className="text-xs text-primary shrink-0" onClick={() => { setTargetGmail(""); setTarget(null); }}>
              Change
            </button>
          </div>
          {chosenAccount.isDead && <p className="text-xs text-red-400">This account is marked dead.</p>}
          <div className="max-h-64 overflow-y-auto space-y-1.5">
            {chosenAccount.profiles.map((p: any) => {
              const selected = target?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setTarget(p)}
                  className={`w-full text-left rounded-md border px-3 py-2 flex items-center gap-2 ${selected ? "border-primary bg-primary/10" : "border-border hover:bg-muted/50"}`}
                >
                  <span className={`h-4 w-4 rounded-full border flex items-center justify-center shrink-0 ${selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground"}`}>
                    {selected && <Check size={10} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium truncate">{p.customerName}</span>
                    <span className="block text-[11px] text-muted-foreground truncate">
                      Profile: {p.profileName || "—"} · {p.daysLeft > 0 ? `${p.daysLeft}d left` : "expired"}
                    </span>
                  </span>
                  <DeviceTypeBadge sub={p} />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {target && chosenAccount && (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/5 p-3 space-y-1.5 text-xs">
          <p className="flex items-center gap-1.5 font-semibold text-foreground"><ArrowLeftRight size={13} className="text-amber-400" /> After the swap</p>
          <p><span className="font-medium text-foreground">{sub.customerName}</span> → {chosenAccount.gmail}</p>
          <p><span className="font-medium text-foreground">{target.customerName}</span> → {sub.gmail}</p>
          <label className="flex items-start gap-2 pt-1 cursor-pointer">
            <input type="checkbox" className="mt-0.5" checked={swapProfiles} onChange={(e) => setSwapProfiles(e.target.checked)} />
            <span className="text-muted-foreground">
              Also swap profile name and PIN (each customer takes the other's profile slot as it is). Leave off if you will rename the profiles in Netflix.
            </span>
          </label>
          <p className="text-muted-foreground">Expiry dates, payments and numbers stay with each customer. Slot counts don't change.</p>
        </div>
      )}

      <Button onClick={handleSwap} className="w-full gap-2" disabled={!target || pending}>
        <ArrowLeftRight size={14} /> {pending ? "Swapping…" : "Swap customers"}
      </Button>
    </div>
  );
}
