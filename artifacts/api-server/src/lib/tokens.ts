import crypto from "crypto";

const tokenStore = new Map<string, number>();

export function createToken(userId: number): string {
  const token = crypto.randomBytes(32).toString("hex");
  tokenStore.set(token, userId);
  return token;
}

export function getUserIdFromToken(token: string): number | null {
  return tokenStore.get(token) ?? null;
}

export function deleteToken(token: string): void {
  tokenStore.delete(token);
}
