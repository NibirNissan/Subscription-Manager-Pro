// Demo catalogue for the /shop front page preview (phase 0).
// Phase 1 replaces this with products from the shop CMS (/api/shop/products).

export type ShopPlan = { label: string; months: number; price: number };

export type ShopProduct = {
  id: string;
  name: string;
  category: "Streaming" | "Music" | "AI" | "Design" | "Productivity" | "Security";
  tagline: string;
  accent: string; // dot colour on the card
  badge?: "Hot" | "New" | "Best value";
  plans: ShopPlan[];
};

const plans = (monthly: number): ShopPlan[] => [
  { label: "1 মাস", months: 1, price: monthly },
  { label: "3 মাস", months: 3, price: Math.round((monthly * 2.8) / 10) * 10 },
  { label: "6 মাস", months: 6, price: Math.round((monthly * 5.3) / 10) * 10 },
];

export const SHOP_PRODUCTS: ShopProduct[] = [
  { id: "netflix", name: "Netflix Premium", category: "Streaming", tagline: "4K UHD · নিজস্ব প্রোফাইল", accent: "#ff2d55", badge: "Hot", plans: plans(350) },
  { id: "prime", name: "Prime Video", category: "Streaming", tagline: "মুভি ও সিরিজ · HD", accent: "#38bdf8", plans: plans(200) },
  { id: "spotify", name: "Spotify Premium", category: "Music", tagline: "অ্যাড ছাড়া · অফলাইন", accent: "#22c55e", plans: plans(180) },
  { id: "youtube", name: "YouTube Premium", category: "Streaming", tagline: "অ্যাড-ফ্রি · ব্যাকগ্রাউন্ড প্লে", accent: "#f43f5e", badge: "Best value", plans: plans(220) },
  { id: "chatgpt", name: "ChatGPT Plus", category: "AI", tagline: "লেটেস্ট মডেল · ইমেজ", accent: "#10b981", badge: "New", plans: plans(2400) },
  { id: "canva", name: "Canva Pro", category: "Design", tagline: "প্রিমিয়াম টেমপ্লেট", accent: "#a78bfa", plans: plans(250) },
  { id: "hotstar", name: "Disney+ Hotstar", category: "Streaming", tagline: "খেলা · সিরিজ · মুভি", accent: "#60a5fa", plans: plans(300) },
  { id: "m365", name: "Microsoft 365", category: "Productivity", tagline: "Word · Excel · 1TB", accent: "#fb923c", plans: plans(450) },
  { id: "capcut", name: "CapCut Pro", category: "Design", tagline: "প্রো এডিটিং টুল", accent: "#e2e8f0", plans: plans(350) },
  { id: "vpn", name: "Premium VPN", category: "Security", tagline: "দ্রুত · নিরাপদ", accent: "#facc15", plans: plans(300) },
];

export const SHOP_CATEGORIES = ["All", "Streaming", "Music", "AI", "Design", "Productivity", "Security"] as const;

export const taka = (n: number) => `৳${n.toLocaleString("en-IN")}`;
