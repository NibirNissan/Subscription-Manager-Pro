import { Router, type IRouter } from "express";
import { GoogleGenerativeAI } from "@google/generative-ai";
import { Seller } from "../models/Seller";
import { getTenantConnection, getKnowledgeBaseModel } from "../lib/tenantDb";

const router: IRouter = Router();

async function getSellerKB(sellerUsername: string) {
  const seller = await Seller.findOne({ username: sellerUsername });
  if (!seller) return { seller: null, kbEntries: [] };
  const db = await getTenantConnection((seller as any).tenantMongoUri);
  const KB = getKnowledgeBaseModel(db);
  const kbEntries = await KB.find({});
  return { seller, kbEntries };
}

router.post("/ai/chat", async (req, res): Promise<void> => {
  const apiKey = process.env.GEMINI_API_KEY;
  console.log(`[AI chat] GEMINI_API_KEY present: ${!!apiKey}`);
  if (!apiKey) {
    console.error("[AI chat] GEMINI_API_KEY is missing from environment.");
    res.status(500).json({ error: "GEMINI_API_KEY is not configured. Add it to Replit Secrets and restart the server." });
    return;
  }

  const { message, history = [], sellerUsername } = req.body;
  if (!message?.trim()) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  let businessName = "The Subspot";
  let kbContext = "No specific troubleshooting entries configured yet.";

  if (sellerUsername) {
    try {
      const { seller, kbEntries } = await getSellerKB(sellerUsername);
      if (seller) {
        businessName = (seller as any).businessName || (seller as any).displayName || sellerUsername;
        if (kbEntries.length > 0) {
          kbContext = kbEntries
            .map((e: any) => `Topic: ${e.topic}\nQ: ${e.question}\nA: ${e.answer}`)
            .join("\n\n");
        }
      }
    } catch (err) {
      console.error("[AI chat] KB load error:", err);
    }
  }

  const systemInstruction = `You are the AI assistant for ${businessName}, a subscription service reseller. Your job is to help customers resolve issues with their subscriptions quickly and clearly.

TROUBLESHOOTING GUIDE:
${kbContext}

RULES:
1. Always check the troubleshooting guide above first. If a match is found, use that answer directly.
2. Be friendly, concise, and use simple language. Avoid technical jargon.
3. If you cannot find a solution in the guide, say exactly: "I'm not able to resolve this issue. I recommend submitting a support ticket so our team can assist you directly."
4. Never invent credentials, passwords, or account details that aren't in the guide.
5. Keep responses under 200 words unless a step-by-step guide is truly needed.`;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const genAI = new GoogleGenerativeAI(apiKey);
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
      if (text) {
        res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  } catch (err: any) {
    console.error("[AI chat] Gemini error — status:", err?.status, "| message:", err?.message, "| details:", JSON.stringify(err?.errorDetails ?? err?.body ?? ""));
    const fallback =
      "I'm having trouble connecting right now. Please submit a support ticket and our team will help you shortly.";
    res.write(`data: ${JSON.stringify({ content: fallback })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
});

export default router;
