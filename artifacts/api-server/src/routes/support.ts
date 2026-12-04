import { Router, type IRouter } from "express";
import OpenAI from "openai";
import { Seller } from "../models/Seller";
import { getTenantConnection, getKnowledgeBaseModel, getSupportTicketModel } from "../lib/tenantDb";
import { requireAuth, requireAdmin } from "../middlewares/requireAuth";
import { ipLimit, limitChatBody } from "../lib/rateLimit";
const aiChatLimit = ipLimit("support-chat", 30, 10 * 60 * 1000);
const ticketLimit = ipLimit("support-ticket", 5, 60 * 60 * 1000);

const openai = new OpenAI({
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY || "dummy",
});

const router: IRouter = Router();

async function getSellerDb(sellerUsername: string) {
  const seller = await Seller.findOne({ username: sellerUsername });
  if (!seller) return null;
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  return { db, seller };
}

router.get("/portal/:sellerUsername/support/kb", async (req, res): Promise<void> => {
  const sellerUsername = String(req.params.sellerUsername);
  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }
  const KB = getKnowledgeBaseModel(result.db);
  const entries = await KB.find({}).sort({ createdAt: 1 });
  res.json(entries);
});

router.post("/portal/:sellerUsername/support/chat", aiChatLimit, limitChatBody, async (req, res): Promise<void> => {
  const sellerUsername = String(req.params.sellerUsername);
  const { message, history = [] } = req.body;

  if (!message?.trim()) { res.status(400).json({ error: "Message is required" }); return; }

  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }

  const KB = getKnowledgeBaseModel(result.db);
  const kbEntries = await KB.find({});
  const businessName = (result.seller as any).businessName || (result.seller as any).displayName || sellerUsername;

  const kbContext = kbEntries.length > 0
    ? kbEntries.map((e: any) => `Topic: ${e.topic}\nQ: ${e.question}\nA: ${e.answer}`).join("\n\n")
    : "No specific knowledge base entries configured yet. Use general subscription troubleshooting knowledge.";

  const systemPrompt = `You are a friendly technical support assistant for ${businessName}, a subscription service reseller. Help customers solve issues with their subscriptions.

KNOWLEDGE BASE:
${kbContext}

RULES:
1. Always check the knowledge base first. If a match is found, use that answer directly.
2. Be concise and friendly. Use simple language.
3. If you cannot find a solution, say exactly: "I'm not able to resolve this issue. I recommend submitting a support ticket so our team can assist you directly."
4. Never make up credentials, passwords, or technical details that aren't in the knowledge base.
5. Keep responses under 200 words unless a step-by-step guide is truly needed.`;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const chatMessages: any[] = [
    { role: "system", content: systemPrompt },
    ...history.slice(-10).map((m: any) => ({ role: m.role, content: m.content })),
    { role: "user", content: message },
  ];

  try {
    const stream = await openai.chat.completions.create({
      model: "gpt-5-mini",
      max_completion_tokens: 512,
      messages: chatMessages,
      stream: true,
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch {
    res.write(`data: ${JSON.stringify({ content: "I'm having trouble connecting right now. Please submit a support ticket and our team will help you shortly." })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
});

router.post("/portal/:sellerUsername/support/ticket", ticketLimit, async (req, res): Promise<void> => {
  const sellerUsername = String(req.params.sellerUsername);
  const { customerName, phone, product, issue, conversationSummary } = req.body;

  if (!customerName?.trim() || !issue?.trim()) {
    res.status(400).json({ error: "Name and issue are required" });
    return;
  }

  const result = await getSellerDb(sellerUsername);
  if (!result) { res.status(404).json({ error: "Seller not found" }); return; }

  const Ticket = getSupportTicketModel(result.db);
  await Ticket.create({
    customerName: customerName.trim(),
    phone: phone || "",
    product: product || "",
    issue: issue.trim(),
    conversationSummary: conversationSummary || "",
    status: "open",
  });

  res.json({ success: true });
});

router.get("/support/kb", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const KB = getKnowledgeBaseModel((req as any).tenantDb);
  const entries = await KB.find({}).sort({ createdAt: -1 });
  res.json(entries);
});

router.post("/support/kb", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { topic, question, answer } = req.body;
  if (!topic?.trim() || !question?.trim() || !answer?.trim()) {
    res.status(400).json({ error: "Topic, question, and answer are required" });
    return;
  }
  const KB = getKnowledgeBaseModel((req as any).tenantDb);
  const entry = await KB.create({ topic: topic.trim(), question: question.trim(), answer: answer.trim() });
  res.status(201).json(entry);
});

router.put("/support/kb/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { topic, question, answer } = req.body;
  if (!topic?.trim() || !question?.trim() || !answer?.trim()) {
    res.status(400).json({ error: "Topic, question, and answer are required" });
    return;
  }
  const KB = getKnowledgeBaseModel((req as any).tenantDb);
  const entry = await KB.findByIdAndUpdate(
    req.params.id,
    { topic: topic.trim(), question: question.trim(), answer: answer.trim(), updatedAt: new Date() },
    { new: true }
  );
  if (!entry) { res.status(404).json({ error: "Entry not found" }); return; }
  res.json(entry);
});

router.delete("/support/kb/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const KB = getKnowledgeBaseModel((req as any).tenantDb);
  await KB.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

router.get("/support/tickets", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const Ticket = getSupportTicketModel((req as any).tenantDb);
  const tickets = await Ticket.find({}).sort({ createdAt: -1 });
  res.json(tickets);
});

router.patch("/support/tickets/:id", requireAuth, requireAdmin, async (req, res): Promise<void> => {
  const { status } = req.body;
  const Ticket = getSupportTicketModel((req as any).tenantDb);
  const ticket = await Ticket.findByIdAndUpdate(req.params.id, { status }, { new: true });
  if (!ticket) { res.status(404).json({ error: "Ticket not found" }); return; }
  res.json(ticket);
});

export default router;
