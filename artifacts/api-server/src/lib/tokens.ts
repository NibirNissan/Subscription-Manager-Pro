import crypto from "crypto";
import { Session } from "../models/Session";

export async function createToken(userId: string, userType: string = "seller"): Promise<string> {
  const token = crypto.randomBytes(32).toString("hex");
  await Session.create({ token, userId, userType });
  return token;
}

export async function getSessionFromToken(token: string): Promise<{ userId: string; userType: string } | null> {
  const session = await Session.findOne({ token });
  if (!session) return null;
  return {
    userId: session.userId.toString(),
    userType: (session as any).userType || "seller",
  };
}

export async function getUserIdFromToken(token: string): Promise<string | null> {
  const result = await getSessionFromToken(token);
  return result?.userId ?? null;
}

export async function deleteToken(token: string): Promise<void> {
  await Session.deleteOne({ token });
}
