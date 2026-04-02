import { createCipheriv, createDecipheriv, randomBytes } from "crypto";

function getKey(): Buffer {
  const secret = process.env.SESSION_SECRET || "subspot-default-encryption-key!";
  return Buffer.from(secret.slice(0, 32).padEnd(32, "0"), "utf8");
}

export function encrypt(text: string): string {
  const key = getKey();
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-cbc", key, iv);
  let encrypted = cipher.update(text, "utf8", "hex");
  encrypted += cipher.final("hex");
  return iv.toString("hex") + ":" + encrypted;
}

export function decrypt(encrypted: string): string {
  const [ivHex, data] = encrypted.split(":");
  if (!ivHex || !data) throw new Error("Invalid encrypted value");
  const key = getKey();
  const iv = Buffer.from(ivHex, "hex");
  const decipher = createDecipheriv("aes-256-cbc", key, iv);
  let decrypted = decipher.update(data, "hex", "utf8");
  decrypted += decipher.final("utf8");
  return decrypted;
}

export function maskKey(raw: string): string {
  if (!raw) return "";
  if (raw.length <= 8) return "••••••••";
  return raw.slice(0, 4) + "••••••••••••" + raw.slice(-4);
}
