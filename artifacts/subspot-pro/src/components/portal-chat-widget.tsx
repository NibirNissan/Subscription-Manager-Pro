import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MessageCircle, X, Send, Loader2, Bot, User,
  Ticket, CheckCircle2, ChevronDown,
} from "lucide-react";

interface Message {
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

interface PortalChatWidgetProps {
  sellerUsername: string;
  sellerBusinessName: string;
  customerPhone?: string;
}

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

export function PortalChatWidget({ sellerUsername, sellerBusinessName, customerPhone }: PortalChatWidgetProps) {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content: `Hi! I'm the AI support assistant for ${sellerBusinessName}. How can I help you today?\n\nYou can ask me about:\n• Login or access issues\n• Account expired / not working\n• Device or profile setup\n• Renewal & payment help`,
    },
  ]);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [showTicketForm, setShowTicketForm] = useState(false);
  const [ticketData, setTicketData] = useState({ name: "", phone: customerPhone || "", issue: "" });
  const [ticketSubmitting, setTicketSubmitting] = useState(false);
  const [ticketSubmitted, setTicketSubmitted] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 300);
  }, [open]);

  const botCantSolve = messages.some(
    (m) => m.role === "assistant" && m.content.toLowerCase().includes("support ticket")
  );

  async function sendMessage() {
    if (!inputValue.trim() || loading) return;
    const userMsg = inputValue.trim();
    setInputValue("");
    setLoading(true);

    const newMessages: Message[] = [...messages, { role: "user", content: userMsg }];
    setMessages(newMessages);
    setMessages((prev) => [...prev, { role: "assistant", content: "", streaming: true }]);

    let fullContent = "";

    try {
      const res = await fetch(`${getApiBase()}/api/ai/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg,
          sellerUsername,
          history: newMessages.slice(-8).map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      if (!res.body) {
        throw new Error("No response body");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let partial = "";

      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          partial += decoder.decode(value, { stream: true });
          const lines = partial.split("\n");
          partial = lines.pop()!;
          for (const line of lines) {
            if (line.startsWith("data: ")) {
              try {
                const json = JSON.parse(line.slice(6));
                if (json.content) {
                  fullContent += json.content;
                  setMessages((prev) => [
                    ...prev.slice(0, -1),
                    { role: "assistant", content: fullContent, streaming: true },
                  ]);
                }
              } catch {}
            }
          }
        }
      } catch (streamErr) {
        console.warn("[chat] Stream read error (content so far preserved):", streamErr);
      }

      setMessages((prev) => [
        ...prev.slice(0, -1),
        {
          role: "assistant",
          content: fullContent || "I couldn't process that. Please try again.",
        },
      ]);
    } catch (err) {
      console.error("[chat] Fetch error:", err);
      setMessages((prev) => [
        ...prev.slice(0, -1),
        {
          role: "assistant",
          content: fullContent
            ? fullContent
            : "⚠️ Could not reach the AI service right now. Please check your connection or submit a support ticket.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  async function submitTicket() {
    if (!ticketData.name.trim() || !ticketData.issue.trim()) return;
    setTicketSubmitting(true);
    try {
      const conversationSummary = messages
        .map((m) => `${m.role === "user" ? "Customer" : "Bot"}: ${m.content}`)
        .join("\n");
      await fetch(`${getApiBase()}/api/portal/${sellerUsername}/support/ticket`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...ticketData, conversationSummary }),
      });
      setTicketSubmitted(true);
    } catch {
    } finally {
      setTicketSubmitting(false);
    }
  }

  return (
    <>
      <button
        onClick={() => setOpen((o) => !o)}
        className={`fixed bottom-24 sm:bottom-6 right-4 sm:right-6 z-50 w-14 h-14 rounded-full shadow-2xl flex items-center justify-center transition-all duration-300 ${
          open ? "bg-slate-700 scale-95" : "bg-indigo-600 hover:bg-indigo-500 hover:scale-110"
        }`}
        style={open ? undefined : { boxShadow: "0 0 28px 4px color-mix(in oklab, var(--color-indigo-500) 45%, transparent)" }}
        aria-label="Open support chat"
      >
        {open ? (
          <X size={22} className="text-white" />
        ) : (
          <MessageCircle size={22} className="text-white" />
        )}
      </button>

      {open && (
        <div
          className="fixed bottom-44 sm:bottom-24 right-4 sm:right-6 z-50 w-[calc(100vw-32px)] sm:w-[380px] rounded-2xl border border-slate-700/80 bg-slate-900/97 backdrop-blur-xl flex flex-col overflow-hidden"
          style={{
            maxHeight: "540px",
            boxShadow: "0 28px 72px rgba(0,0,0,0.65), 0 0 0 1px color-mix(in oklab, var(--color-indigo-500) 25%, transparent)",
          }}
        >
          <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-800/80 bg-slate-900/70 shrink-0">
            <div className="w-8 h-8 rounded-full bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center shrink-0">
              <Bot size={15} className="text-indigo-400" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-white text-sm font-semibold leading-tight">AI Support</p>
              <p className="text-[10px] text-emerald-400 flex items-center gap-1 mt-0.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block animate-pulse" />
                Online · Always available
              </p>
            </div>
            <button
              onClick={() => setOpen(false)}
              className="text-slate-500 hover:text-slate-300 transition-colors p-1 rounded-lg hover:bg-slate-800/50"
            >
              <ChevronDown size={18} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-0">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex gap-2.5 ${msg.role === "user" ? "flex-row-reverse" : "flex-row"}`}
              >
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                    msg.role === "user"
                      ? "bg-indigo-600/30 border border-indigo-500/40"
                      : "bg-slate-700/60 border border-slate-600/40"
                  }`}
                >
                  {msg.role === "user" ? (
                    <User size={11} className="text-indigo-300" />
                  ) : (
                    <Bot size={11} className="text-slate-400" />
                  )}
                </div>
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                    msg.role === "user"
                      ? "bg-indigo-600/80 text-white rounded-tr-sm"
                      : "bg-slate-800/80 text-slate-200 rounded-tl-sm"
                  }`}
                >
                  {msg.content}
                  {msg.streaming && (
                    <span className="inline-block w-1.5 h-3.5 bg-indigo-400/80 animate-pulse ml-0.5 rounded-sm align-middle" />
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {botCantSolve && !showTicketForm && !ticketSubmitted && (
            <div className="px-4 pb-3 shrink-0">
              <button
                onClick={() => setShowTicketForm(true)}
                className="w-full py-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 text-amber-400 text-xs font-semibold hover:bg-amber-500/18 transition-colors flex items-center justify-center gap-2"
              >
                <Ticket size={13} />
                Submit a Support Ticket
              </button>
            </div>
          )}

          {showTicketForm && !ticketSubmitted && (
            <div className="px-4 pb-4 pt-3 space-y-2.5 shrink-0 border-t border-slate-800/80">
              <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Submit Support Ticket</p>
              <Input
                value={ticketData.name}
                onChange={(e) => setTicketData((d) => ({ ...d, name: e.target.value }))}
                placeholder="Your full name *"
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 text-sm h-9"
              />
              <Input
                value={ticketData.phone}
                onChange={(e) => setTicketData((d) => ({ ...d, phone: e.target.value }))}
                placeholder="WhatsApp number"
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 text-sm h-9"
              />
              <Input
                value={ticketData.issue}
                onChange={(e) => setTicketData((d) => ({ ...d, issue: e.target.value }))}
                placeholder="Describe your issue *"
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 text-sm h-9"
              />
              <div className="flex gap-2">
                <button
                  onClick={() => setShowTicketForm(false)}
                  className="flex-1 py-2 rounded-lg border border-slate-700 text-slate-400 text-xs hover:text-slate-300 hover:border-slate-600 transition-colors"
                >
                  Cancel
                </button>
                <Button
                  onClick={submitTicket}
                  disabled={ticketSubmitting || !ticketData.name.trim() || !ticketData.issue.trim()}
                  className="flex-[2] bg-indigo-600 hover:bg-indigo-500 text-white text-sm h-9"
                >
                  {ticketSubmitting ? (
                    <Loader2 size={13} className="animate-spin" />
                  ) : (
                    "Submit Ticket"
                  )}
                </Button>
              </div>
            </div>
          )}

          {ticketSubmitted && (
            <div className="px-4 py-4 shrink-0 border-t border-slate-800/80">
              <div className="flex items-center gap-2.5 text-emerald-400 text-sm">
                <CheckCircle2 size={17} className="shrink-0" />
                <span>Ticket submitted! Our support team will reach out to you soon.</span>
              </div>
            </div>
          )}

          {!showTicketForm && !ticketSubmitted && (
            <div className="flex gap-2 p-3 border-t border-slate-800/80 shrink-0">
              <Input
                ref={inputRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && sendMessage()}
                placeholder="Ask about your subscription..."
                disabled={loading}
                className="bg-slate-800/60 border-slate-700 text-white placeholder:text-slate-500 text-sm flex-1"
              />
              <Button
                onClick={sendMessage}
                disabled={loading || !inputValue.trim()}
                size="icon"
                className="bg-indigo-600 hover:bg-indigo-500 text-white h-10 w-10 shrink-0 rounded-xl"
              >
                {loading ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  <Send size={14} />
                )}
              </Button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
