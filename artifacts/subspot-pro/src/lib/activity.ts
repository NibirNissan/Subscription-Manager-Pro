import { getAuthToken } from "@/lib/auth";

function getApiBase() {
  return import.meta.env.BASE_URL.replace(/\/$/, "");
}

export async function logActivity(action: string, details: string = ""): Promise<void> {
  const token = getAuthToken();
  if (!token) return;
  try {
    await fetch(`${getApiBase()}/api/activity-logs`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ action, details }),
    });
  } catch {
  }
}
