import { Router, type IRouter } from "express";
import OpenAI from "openai";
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

function buildClient() {
  // Prefer Gemini if GEMINI_API_KEY is set AND a billing-enabled project is confirmed.
  // For now, use Replit AI Integration proxy (OpenAI-compatible) which is always available.
  const base = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const key = process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  if (!base || !key) {
    throw new Error("AI integration is not configured. AI_INTEGRATIONS_OPENAI_BASE_URL and AI_INTEGRATIONS_OPENAI_API_KEY must be set.");
  }
  return new OpenAI({ baseURL: base, apiKey: key });
}

router.post("/ai/chat", async (req, res): Promise<void> => {
  let client: OpenAI;
  try {
    client = buildClient();
  } catch (err: any) {
    console.error("[AI chat] Init error:", err.message);
    res.status(500).json({ error: err.message });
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

  const systemPrompt = `You are the AI assistant for ${businessName}, a subscription service reseller. Your job is to help customers resolve issues with their subscriptions quickly and clearly.

TROUBLESHOOTING GUIDE:
${kbContext}

RULES:
1. Always check the troubleshooting guide above first. If a match is found, use that answer directly.
2. Be friendly, concise, and use simple language. Avoid technical jargon.
3. If you cannot find a solution in the guide, say exactly: "I'm not able to resolve this issue. I recommend submitting a support ticket so our team can assist you directly."
4. Never invent credentials, passwords, or account details that aren't in the guide.
5. Keep responses under 200 words unless a step-by-step guide is truly needed.`;

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: "system", content: systemPrompt },
    ...(history as any[])
      .slice(-10)
      .filter((m: any) => m.content?.trim())
      .map((m: any) => ({
        role: m.role === "assistant" ? ("assistant" as const) : ("user" as const),
        content: m.content as string,
      })),
    { role: "user", content: message.trim() },
  ];

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const stream = await client.chat.completions.create({
      model: "gpt-4o-mini",
      messages,
      stream: true,
      max_tokens: 400,
    });

    for await (const chunk of stream) {
      const text = chunk.choices[0]?.delta?.content;
      if (text) {
        res.write(`data: ${JSON.stringify({ content: text })}\n\n`);
      }
    }

    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
    console.log(`[AI chat] ✅ Streamed response for sellerUsername="${sellerUsername || "none"}"`);
  } catch (err: any) {
    console.error("[AI chat] Stream error:", err?.message, err?.status);
    const fallback =
      "I'm having trouble connecting right now. Please submit a support ticket and our team will help you shortly.";
    res.write(`data: ${JSON.stringify({ content: fallback })}\n\n`);
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
    res.end();
  }
});

export default router;
