import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { getAuthToken } from "@/lib/auth";
import {
  BookOpen, Plus, Pencil, Trash2, Ticket, ChevronRight,
  AlertCircle, Loader2, Clock, CheckCircle2, CircleDot,
  Settings, Key, Eye, EyeOff, ShieldCheck, ShieldX, XCircle,
} from "lucide-react";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${getAuthToken()}`,
  };
}

interface KBEntry {
  _id: string;
  topic: string;
  question: string;
  answer: string;
  createdAt: string;
}

interface SupportTicket {
  _id: string;
  customerName: string;
  phone: string;
  product: string;
  issue: string;
  conversationSummary: string;
  status: "open" | "in_progress" | "resolved";
  createdAt: string;
}

const STATUS_CONFIG = {
  open: { label: "Open", icon: AlertCircle, className: "bg-red-500/15 text-red-400 border-red-500/30" },
  in_progress: { label: "In Progress", icon: CircleDot, className: "bg-amber-500/15 text-amber-400 border-amber-500/30" },
  resolved: { label: "Resolved", icon: CheckCircle2, className: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" },
};

const TICKET_STATUS_OPTIONS = ["open", "in_progress", "resolved"] as const;

export default function KnowledgeBase() {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<"kb" | "tickets" | "settings">("kb");

  const [kbDialog, setKbDialog] = useState<{ open: boolean; entry?: KBEntry }>({ open: false });
  const [kbForm, setKbForm] = useState({ topic: "", question: "", answer: "" });
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [ticketDetailId, setTicketDetailId] = useState<string | null>(null);

  const [apiKeyInput, setApiKeyInput] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const kbQuery = useQuery<KBEntry[]>({
    queryKey: ["support-kb"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/support/kb`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });

  const ticketsQuery = useQuery<SupportTicket[]>({
    queryKey: ["support-tickets"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/support/tickets`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Failed to load");
      return res.json();
    },
  });

  const geminiKeyQuery = useQuery<{ configured: boolean; maskedKey: string }>({
    queryKey: ["gemini-key"],
    queryFn: async () => {
      const res = await fetch(`${getApiBase()}/api/sellers/gemini-key`, { headers: authHeaders() });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: typeof kbForm) => {
      const url = kbDialog.entry
        ? `${getApiBase()}/api/support/kb/${kbDialog.entry._id}`
        : `${getApiBase()}/api/support/kb`;
      const method = kbDialog.entry ? "PUT" : "POST";
      const res = await fetch(url, { method, headers: authHeaders(), body: JSON.stringify(data) });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed"); }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support-kb"] });
      setKbDialog({ open: false });
      toast({ title: kbDialog.entry ? "Entry updated" : "Entry created" });
    },
    onError: (e: any) => toast({ title: "Error", description: e.message, variant: "destructive" }),
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`${getApiBase()}/api/support/kb/${id}`, {
        method: "DELETE", headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support-kb"] });
      setDeleteId(null);
      toast({ title: "Entry deleted" });
    },
  });

  const updateTicketMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await fetch(`${getApiBase()}/api/support/tickets/${id}`, {
        method: "PATCH", headers: authHeaders(), body: JSON.stringify({ status }),
      });
      if (!res.ok) throw new Error("Failed");
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["support-tickets"] });
      toast({ title: "Ticket status updated" });
    },
  });

  const saveKeyMutation = useMutation({
    mutationFn: async (apiKey: string) => {
      const res = await fetch(`${getApiBase()}/api/sellers/gemini-key`, {
        method: "PUT",
        headers: authHeaders(),
        body: JSON.stringify({ apiKey }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error || "Failed to save"); }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gemini-key"] });
      setApiKeyInput("");
      setShowKey(false);
      toast({ title: "API key saved", description: "Gemini AI is now active for your portal." });
    },
    onError: (e: any) => toast({ title: "Failed to save", description: e.message, variant: "destructive" }),
  });

  const removeKeyMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${getApiBase()}/api/sellers/gemini-key`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      if (!res.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["gemini-key"] });
      setConfirmRemove(false);
      toast({ title: "API key removed", description: "AI Support has been disabled." });
    },
  });

  function openAdd() {
    setKbForm({ topic: "", question: "", answer: "" });
    setKbDialog({ open: true });
  }

  function openEdit(entry: KBEntry) {
    setKbForm({ topic: entry.topic, question: entry.question, answer: entry.answer });
    setKbDialog({ open: true, entry });
  }

  const tickets = ticketsQuery.data || [];
  const openCount = tickets.filter((t) => t.status === "open").length;
  const selectedTicket = tickets.find((t) => t._id === ticketDetailId);
  const geminiConfigured = geminiKeyQuery.data?.configured ?? false;

  return (
    <Layout>
      <div className="p-4 sm:p-6 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center">
              <BookOpen size={20} className="text-indigo-400" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">AI Support Center</h1>
              <p className="text-slate-500 text-xs">Manage your chatbot knowledge base & support tickets</p>
            </div>
          </div>
        </div>

        <div className="flex gap-1 mb-6 bg-slate-900/60 border border-slate-800 rounded-xl p-1 w-fit max-w-full overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:shrink-0 [&>button]:whitespace-nowrap [&>button]:px-3 sm:[&>button]:px-4">
          <button
            onClick={() => setActiveTab("kb")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === "kb"
                ? "bg-indigo-600/80 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <BookOpen size={14} />
            Knowledge Base
          </button>
          <button
            onClick={() => setActiveTab("tickets")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === "tickets"
                ? "bg-indigo-600/80 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Ticket size={14} />
            Support Tickets
            {openCount > 0 && (
              <span className="bg-red-500/80 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none">
                {openCount}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("settings")}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeTab === "settings"
                ? "bg-indigo-600/80 text-white shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            <Settings size={14} />
            Settings
            {!geminiConfigured && geminiKeyQuery.isFetched && (
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 inline-block" />
            )}
          </button>
        </div>

        {activeTab === "kb" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-slate-400 text-sm">
                {kbQuery.data?.length || 0} entries · AI uses these to answer customer questions
              </p>
              <Button
                onClick={openAdd}
                size="sm"
                className="bg-indigo-600 hover:bg-indigo-500 text-white gap-2"
              >
                <Plus size={14} />
                Add Entry
              </Button>
            </div>

            {kbQuery.isLoading && (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={24} className="animate-spin text-indigo-400" />
              </div>
            )}

            {!kbQuery.isLoading && kbQuery.data?.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-12 text-center">
                <BookOpen size={32} className="mx-auto text-slate-600 mb-3" />
                <p className="text-slate-400 font-medium mb-1">No knowledge base entries yet</p>
                <p className="text-slate-600 text-sm mb-4">
                  Add common questions & answers so the AI can help your customers automatically.
                </p>
                <Button onClick={openAdd} size="sm" className="bg-indigo-600 hover:bg-indigo-500 text-white gap-2">
                  <Plus size={14} /> Add First Entry
                </Button>
              </div>
            )}

            <div className="space-y-2">
              {(kbQuery.data || []).map((entry) => (
                <div
                  key={entry._id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 text-[10px] font-semibold uppercase tracking-wide">
                          {entry.topic}
                        </span>
                      </div>
                      <p className="text-slate-200 text-sm font-medium mb-1 leading-snug">{entry.question}</p>
                      <p className="text-slate-500 text-xs leading-relaxed line-clamp-2">{entry.answer}</p>
                    </div>
                    <div className="flex gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-slate-500 hover:text-indigo-400 hover:bg-indigo-500/10 h-8 w-8 p-0"
                        onClick={() => openEdit(entry)}
                      >
                        <Pencil size={13} />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-slate-500 hover:text-red-400 hover:bg-red-500/10 h-8 w-8 p-0"
                        onClick={() => setDeleteId(entry._id)}
                      >
                        <Trash2 size={13} />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeTab === "tickets" && (
          <div className="space-y-4">
            <p className="text-slate-400 text-sm">
              {tickets.length} total · {openCount} open
            </p>

            {ticketsQuery.isLoading && (
              <div className="flex items-center justify-center py-16">
                <Loader2 size={24} className="animate-spin text-indigo-400" />
              </div>
            )}

            {!ticketsQuery.isLoading && tickets.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-12 text-center">
                <Ticket size={32} className="mx-auto text-slate-600 mb-3" />
                <p className="text-slate-400 font-medium">No support tickets yet</p>
                <p className="text-slate-600 text-sm mt-1">
                  Tickets from your client portal will appear here.
                </p>
              </div>
            )}

            <div className="space-y-2">
              {tickets.map((ticket) => {
                const cfg = STATUS_CONFIG[ticket.status];
                const StatusIcon = cfg.icon;
                return (
                  <div
                    key={ticket._id}
                    className="rounded-xl border border-slate-800 bg-slate-900/60 p-4 hover:border-slate-700 transition-colors cursor-pointer"
                    onClick={() => setTicketDetailId(ticket._id === ticketDetailId ? null : ticket._id)}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <p className="text-slate-200 text-sm font-semibold truncate">{ticket.customerName}</p>
                          {ticket.phone && (
                            <span className="text-slate-500 text-xs font-mono">{ticket.phone}</span>
                          )}
                        </div>
                        <p className="text-slate-400 text-xs leading-relaxed line-clamp-2">{ticket.issue}</p>
                        <div className="flex items-center gap-3 mt-2">
                          <Badge className={`${cfg.className} text-[10px] border gap-1 py-0`}>
                            <StatusIcon size={9} />
                            {cfg.label}
                          </Badge>
                          <span className="text-slate-600 text-[10px] flex items-center gap-1">
                            <Clock size={9} />
                            {new Date(ticket.createdAt).toLocaleDateString()}
                          </span>
                          {ticket.product && (
                            <span className="text-slate-600 text-[10px]">{ticket.product}</span>
                          )}
                        </div>
                      </div>
                      <ChevronRight
                        size={16}
                        className={`text-slate-600 shrink-0 mt-1 transition-transform ${
                          ticketDetailId === ticket._id ? "rotate-90" : ""
                        }`}
                      />
                    </div>

                    {ticketDetailId === ticket._id && (
                      <div
                        className="mt-4 pt-4 border-t border-slate-800 space-y-3"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">
                            Issue Description
                          </p>
                          <p className="text-slate-300 text-sm leading-relaxed">{ticket.issue}</p>
                        </div>
                        {ticket.conversationSummary && (
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-1">
                              Chat Conversation
                            </p>
                            <pre className="text-slate-500 text-[11px] leading-relaxed whitespace-pre-wrap bg-slate-800/50 rounded-lg p-3 max-h-40 overflow-y-auto font-mono">
                              {ticket.conversationSummary}
                            </pre>
                          </div>
                        )}
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mb-2">
                            Update Status
                          </p>
                          <div className="flex gap-2 flex-wrap">
                            {TICKET_STATUS_OPTIONS.map((s) => {
                              const c = STATUS_CONFIG[s];
                              return (
                                <button
                                  key={s}
                                  onClick={() => updateTicketMutation.mutate({ id: ticket._id, status: s })}
                                  disabled={ticket.status === s || updateTicketMutation.isPending}
                                  className={`px-3 py-1.5 rounded-lg border text-[11px] font-semibold transition-all ${
                                    ticket.status === s
                                      ? c.className + " opacity-100"
                                      : "border-slate-700 text-slate-500 hover:border-slate-600 hover:text-slate-300"
                                  }`}
                                >
                                  {c.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === "settings" && (
          <div className="space-y-6 max-w-xl">
            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-5">
              <div className="flex items-center gap-3 mb-5">
                <div className="w-8 h-8 rounded-lg bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
                  <Key size={15} className="text-indigo-400" />
                </div>
                <div>
                  <p className="text-white text-sm font-semibold">Gemini API Key</p>
                  <p className="text-slate-500 text-xs">Powers the AI chatbot on your client portal</p>
                </div>
              </div>

              {geminiKeyQuery.isLoading ? (
                <div className="flex items-center gap-2 py-4">
                  <Loader2 size={14} className="animate-spin text-indigo-400" />
                  <span className="text-slate-500 text-sm">Loading...</span>
                </div>
              ) : (
                <>
                  <div className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg mb-4 ${
                    geminiConfigured
                      ? "bg-emerald-500/10 border border-emerald-500/25"
                      : "bg-amber-500/10 border border-amber-500/25"
                  }`}>
                    {geminiConfigured ? (
                      <ShieldCheck size={15} className="text-emerald-400 shrink-0" />
                    ) : (
                      <ShieldX size={15} className="text-amber-400 shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className={`text-xs font-semibold ${geminiConfigured ? "text-emerald-400" : "text-amber-400"}`}>
                        {geminiConfigured ? "AI Support Active" : "AI Support Disabled"}
                      </p>
                      {geminiConfigured && geminiKeyQuery.data?.maskedKey ? (
                        <p className="text-slate-400 text-[11px] font-mono mt-0.5">
                          {geminiKeyQuery.data.maskedKey}
                        </p>
                      ) : (
                        <p className="text-slate-500 text-[11px] mt-0.5">
                          Add your Gemini API key to activate the AI chatbot
                        </p>
                      )}
                    </div>
                    {geminiConfigured && (
                      <button
                        onClick={() => setConfirmRemove(true)}
                        className="text-slate-500 hover:text-red-400 transition-colors p-1 rounded shrink-0"
                        title="Remove API key"
                      >
                        <XCircle size={15} />
                      </button>
                    )}
                  </div>

                  <div className="space-y-3">
                    <label className="text-slate-400 text-xs font-medium block">
                      {geminiConfigured ? "Replace with a new key" : "Enter your Gemini API Key"}
                    </label>
                    <div className="relative">
                      <Input
                        type={showKey ? "text" : "password"}
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder="AIzaSy..."
                        className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-600 pr-10 font-mono text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowKey((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                      >
                        {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                    <Button
                      onClick={() => saveKeyMutation.mutate(apiKeyInput)}
                      disabled={saveKeyMutation.isPending || !apiKeyInput.trim()}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white w-full gap-2"
                    >
                      {saveKeyMutation.isPending ? (
                        <Loader2 size={14} className="animate-spin" />
                      ) : (
                        <>
                          <Key size={14} />
                          {geminiConfigured ? "Update API Key" : "Save API Key"}
                        </>
                      )}
                    </Button>
                  </div>
                </>
              )}
            </div>

            <div className="rounded-xl border border-slate-800/60 bg-slate-900/30 p-4 space-y-2">
              <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">How it works</p>
              <div className="space-y-2 text-slate-500 text-xs leading-relaxed">
                <p>• Your key is encrypted before being stored — it is never shown in plain text after saving.</p>
                <p>• The AI only uses <span className="text-slate-300">your own Knowledge Base entries</span> to answer questions — no other seller's data is ever used.</p>
                <p>• If no key is configured, the chat widget shows a disabled notice to customers.</p>
                <p>• Get your free key at <span className="text-indigo-400">aistudio.google.com/app/apikey</span> — enable billing on the linked Google Cloud project for production use.</p>
              </div>
            </div>
          </div>
        )}
      </div>

      <Dialog open={kbDialog.open} onOpenChange={(v) => setKbDialog({ open: v })}>
        <DialogContent className="bg-slate-900 border-slate-700 max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-white">
              {kbDialog.entry ? "Edit KB Entry" : "Add KB Entry"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-slate-400 text-xs font-medium block mb-1.5">Topic</label>
              <Input
                value={kbForm.topic}
                onChange={(e) => setKbForm((f) => ({ ...f, topic: e.target.value }))}
                placeholder="e.g. TV Login, Account Expired, Netflix"
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="text-slate-400 text-xs font-medium block mb-1.5">Question</label>
              <Input
                value={kbForm.question}
                onChange={(e) => setKbForm((f) => ({ ...f, question: e.target.value }))}
                placeholder="e.g. Why can't I log in to my Netflix account?"
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500"
              />
            </div>
            <div>
              <label className="text-slate-400 text-xs font-medium block mb-1.5">Answer / Fix</label>
              <textarea
                value={kbForm.answer}
                onChange={(e) => setKbForm((f) => ({ ...f, answer: e.target.value }))}
                placeholder="e.g. Go to netflix.com, click Sign In, enter the Gmail and password provided by your seller. If it fails, contact your seller to reset the profile."
                rows={5}
                className="w-full rounded-md bg-slate-800/60 border border-slate-700 text-white placeholder:text-slate-500 px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setKbDialog({ open: false })} className="text-slate-400">
              Cancel
            </Button>
            <Button
              onClick={() => saveMutation.mutate(kbForm)}
              disabled={saveMutation.isPending || !kbForm.topic || !kbForm.question || !kbForm.answer}
              className="bg-indigo-600 hover:bg-indigo-500 text-white"
            >
              {saveMutation.isPending ? (
                <Loader2 size={14} className="animate-spin" />
              ) : kbDialog.entry ? (
                "Save Changes"
              ) : (
                "Add Entry"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={(v) => !v && setDeleteId(null)}>
        <AlertDialogContent className="bg-slate-900 border-slate-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Delete Entry</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              This KB entry will be permanently deleted. The AI will no longer use it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-700 text-slate-300">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteId && deleteMutation.mutate(deleteId)}
              className="bg-red-600 hover:bg-red-500 text-white border-0"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <AlertDialogContent className="bg-slate-900 border-slate-700">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-white">Remove Gemini API Key</AlertDialogTitle>
            <AlertDialogDescription className="text-slate-400">
              This will disable AI Support on your client portal. Customers will see a "disabled" notice instead of the chatbot. You can re-add a key at any time.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="border-slate-700 text-slate-300">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => removeKeyMutation.mutate()}
              disabled={removeKeyMutation.isPending}
              className="bg-red-600 hover:bg-red-500 text-white border-0"
            >
              {removeKeyMutation.isPending ? <Loader2 size={14} className="animate-spin" /> : "Remove Key"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Layout>
  );
}
