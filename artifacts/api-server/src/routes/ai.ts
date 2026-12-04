import { Router, type IRouter } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Seller } from "../models/Seller";
import { getTenantConnection, getKnowledgeBaseModel } from "../lib/tenantDb";
import { decrypt } from "../lib/crypto";
import { ipLimit, limitChatBody } from "../lib/rateLimit";
const aiChatLimit = ipLimit("ai-chat", 30, 10 * 60 * 1000);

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

function sseMsg(res: any, content: string) {
  res.write(`data: ${JSON.stringify({ content })}\n\n`);
}

function sseDone(res: any) {
  res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  res.end();
}

function classifyGeminiError(err: any): "quota" | "invalid_key" | "other" {
  const status = err?.status ?? err?.statusCode ?? err?.httpStatus ?? err?.code;
  const msg = (err?.message || err?.errorDetails?.[0]?.reason || String(err)).toLowerCase();
  if (status === 429 || msg.includes("429") || msg.includes("quota") || msg.includes("resource_exhausted")) return "quota";
  if (status === 400 || status === 403 || msg.includes("api_key") || msg.includes("api key") || msg.includes("invalid") || msg.includes("unauthorized")) return "invalid_key";
  return "other";
}

router.post("/ai/chat", aiChatLimit, limitChatBody, async (req, res): Promise<void> => {
  const { message, history = [], sellerUsername } = req.body;

  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  if (!sellerUsername) {
    sseMsg(res, "💡 Please configure your AI API Key in Settings to start chatting.");
    sseDone(res);
    return;
  }

  let businessName = sellerUsername;
  let kbContext = "No troubleshooting entries configured yet.";
  let geminiKey: string | null = null;

  try {
    const { seller, kbEntries, geminiKey: key } = await getSellerData(sellerUsername);
    geminiKey = key;
    if (seller) {
      businessName = (seller as any).publicBrandName || (seller as any).businessName || (seller as any).displayName || sellerUsername;
      if (kbEntries.length > 0) {
        kbContext = kbEntries
          .map((e: any) => `Topic: ${e.topic}\nQ: ${e.question}\nA: ${e.answer}`)
          .join("\n\n");
      }
    }
  } catch (err) {
    console.error("[AI chat] Seller/KB load error:", err);
  }

  if (!geminiKey && process.env.GEMINI_API_KEY) {
    geminiKey = process.env.GEMINI_API_KEY;
    console.log(`[AI chat] Using env GEMINI_API_KEY fallback for seller="${sellerUsername}"`);
  }

  if (!geminiKey) {
    sseMsg(res, "💡 AI Support is not configured yet. Please ask the seller to add a Gemini API key in their Settings to activate the chatbot.");
    sseDone(res);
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

    sseDone(res);
    console.log(`[AI chat] ✅ Gemini response streamed for seller="${sellerUsername}"`);
  } catch (err: any) {
    const kind = classifyGeminiError(err);
    const rawMsg = err?.message || String(err);
    console.error(`[AI chat] Gemini error (${kind}) for seller="${sellerUsername}":`, rawMsg.slice(0, 300));

    if (kind === "quota") {
      sseMsg(res, "⚠️ The AI is temporarily unavailable (usage limit reached). Please try again later, or ask the seller to upgrade their Gemini plan.");
    } else if (kind === "invalid_key") {
      sseMsg(res, "⚠️ The AI API key appears to be invalid or expired. Please ask the seller to update their API key in Settings.");
    } else {
      sseMsg(res, "⚠️ There was an issue connecting to the AI service. Please try again in a moment, or submit a support ticket.");
    }
    sseDone(res);
  }
});

export default router;
