import { useQuery } from "@tanstack/react-query";
import { getAuthToken } from "@/lib/auth";

export interface Category {
  id: string;
  name: string;
  slotCount: number;
  isShared: boolean;
  order: number;
}

export const CATEGORIES_QUERY_KEY = ["seller-categories"];

const BASE = () => import.meta.env.BASE_URL.replace(/\/$/, "");

export function useCategories() {
  return useQuery<Category[]>({
    queryKey: CATEGORIES_QUERY_KEY,
    queryFn: async () => {
      const token = getAuthToken();
      const res = await fetch(`${BASE()}/api/sellers/categories`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) return [];
      return res.json();
    },
    staleTime: 30_000,
  });
}

export async function saveCategories(categories: Omit<Category, "id">[]): Promise<Category[]> {
  const token = getAuthToken();
  const base = BASE();
  const res = await fetch(`${base}/api/sellers/categories`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ categories }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || "Failed to save categories");
  }
  return res.json();
}
