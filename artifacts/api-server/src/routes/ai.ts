import { Router, type IRouter } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Seller } from "../models/Seller";
import { getTenantConnection, getKnowledgeBaseModel } from "../lib/tenantDb";
import { decrypt } from "../lib/crypto";

const router: IRouter = Router();

async function getSellerData(sellerUsername: string) {
  let seller = await Seller.findOne({ brandSlug: sellerUsername });
  if (!seller) seller = await Seller.findOne({ username: sellerUsername });
  if (!seller) return { seller: null, kbEntries: [], geminiKey: null };
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  const KB = getKnowledgeBaseModel(db);
  const kbEntries = await KB.find({});
  let geminiKey: string | null = null;
  if ((seller as any).geminiApiKey) {
    try {
      geminiKey = decrypt((seller as any).geminiApiKey);
    } catch {
      geminiKey = null;
    }
  }
  return { seller, kbEntries, geminiKey };
}

function streamMsg(res: any, content: string, done = false) {
  if (content) res.write(`data: ${JSON.stringify({ content })}\n\n`);
  if (done) res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
}

router.post("/ai/chat", async (req, res): Promise<void> => {
  const { message, history = [], sellerUsername } = req.body;

  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  if (!sellerUsername) {
    streamMsg(res, "⚠️ AI Support is currently disabled. Please contact the administrator or add your API key in settings.");
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
    return;
  }

  let businessName = sellerUsername;
  let kbContext = "No troubleshooting entries configured yet.";
  let geminiKey: string | null = null;

  try {
    const { seller, kbEntries, geminiKey: key } = await getSellerData(sellerUsername);
    geminiKey = key;
    if (seller) {
      businessName = (seller as any).businessName || (seller as any).displayName || sellerUsername;
      if (kbEntries.length > 0) {
        kbContext = kbEntries
          .map((e: any) => `Topic: ${e.topic}\nQ: ${e.question}\nA: ${e.answer}`)
          .join("\n\n");
      }
    }
  } catch (err) {
    console.error("[AI chat] Seller/KB load error:", err);
  }

  if (!geminiKey) {
    streamMsg(res, "⚠️ AI Support is currently disabled. Please contact the administrator or add your API key in settings.");
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
    return;
  }

  const systemInstruction = `You are the AI assistant for ${businessName}, a subscription service reseller. Your job is to help customers resolve issues with their subscriptions quickly and clearly.

TROUBLESHOOTING GUIDE (SELLER-SPECIFIC — only use the entries below):
${kbContext}

RULES:
1. Always check the troubleshooting guide above first. If a match is found, use that answer directly.
2. Be friendly, concise, and use simple language. Avoid technical jargon.
3. If you cannot find a solution in the guide, say exactly: "I'm not able to resolve this issue. I recommend submitting a support ticket so our team can assist you directly."
4. Never invent credentials, passwords, or account details that aren't in the guide.
5. Keep responses under 200 words unless a step-by-step guide is truly needed.`;

  try {
    const genAI = new GoogleGenerativeAI(geminiKey);
    const model = genAI.getGenerativeModel({
      model: "gemini-2.0-flash",
      systemInstruction,
    });

    const formattedHistory = (history as any[])
      .slice(-10)
      .filter((m: any) => m.content?.trim())
      .map((m: any) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const chat = model.startChat({ history: formattedHistory });
    const result = await chat.sendMessageStream(message.trim());

    for await (const chunk of result.stream) {
      const text = chunk.text();
      if (text) res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
    console.log(`[AI chat] ✅ Gemini response streamed for seller="${sellerUsername}"`);
  } catch (err: any) {
    const status = err?.status;
    const msg = err?.message || "";
    if (status === 429) {
      console.error(`[AI chat] Gemini quota exceeded for seller="${sellerUsername}":`, msg.slice(0, 200));
      streamMsg(res, "⚠️ The AI service is temporarily unavailable (quota exceeded). Please try again later or contact the administrator.");
    } else {
      console.error(`[AI chat] Gemini error [${status}] for seller="${sellerUsername}":`, msg.slice(0, 200));
      streamMsg(res, "I'm having trouble connecting right now. Please submit a support ticket and our team will help you shortly.");
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
});

export default router;
