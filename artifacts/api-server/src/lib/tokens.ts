import crypto from "crypto";
import { Session } from "../models/Session";

export async function createToken(userId: string): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  await Session.create({ token, userId });
  return token;
}

export async function getUserIdFromToken(token: string): Promise<string | null> {
  const session = await Session.findOne({ token });
  return session?.userId?.toString() ?? null;
}

export async function deleteToken(token: string): Promise<void> {
  await Session.deleteOne({ token });
}
