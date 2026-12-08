// Catalogue types for the /shop front end. Real products come from the shop
// CMS (/api/shop/catalogue); the demo list below only shows while the shop has
// no active products yet, so the page never looks empty.

export type ShopPlan = { id: string; label: string; months: number; price: number; comparePrice?: number };

export type ShopProduct = {
  id: string;
  name: string;
  category: string;
  tagline: string;
  description?: string;
  accent: string; // dot colour on the card
  badge?: string;
  inStock?: boolean;
  plans: ShopPlan[];
};

const plans = (id: string, monthly: number): ShopPlan[] => [
  { id: `${id}-1`, label: "1 মাস", months: 1, price: monthly },
  { id: `${id}-3`, label: "3 মাস", months: 3, price: Math.round((monthly * 2.8) / 10) * 10 },
  { id: `${id}-6`, label: "6 মাস", months: 6, price: Math.round((monthly * 5.3) / 10) * 10 },
];

const demo = (id: string, name: string, category: string, tagline: string, accent: string, monthly: number, badge?: string): ShopProduct =>
  ({ id, name, category, tagline, accent, badge, inStock: true, plans: plans(id, monthly) });

export const DEMO_PRODUCTS: ShopProduct[] = [
  demo("netflix", "Netflix Premium", "Streaming", "4K UHD · নিজস্ব প্রোফাইল", "#ff2d55", 350, "Hot"),
  demo("prime", "Prime Video", "Streaming", "মুভি ও সিরিজ · HD", "#38bdf8", 200),
  demo("spotify", "Spotify Premium", "Music", "অ্যাড ছাড়া · অফলাইন", "#22c55e", 180),
  demo("youtube", "YouTube Premium", "Streaming", "অ্যাড-ফ্রি · ব্যাকগ্রাউন্ড প্লে", "#f43f5e", 220, "Best value"),
  demo("chatgpt", "ChatGPT Plus", "AI", "লেটেস্ট মডেল · ইমেজ", "#10b981", 2400, "New"),
  demo("canva", "Canva Pro", "Design", "প্রিমিয়াম টেমপ্লেট", "#a78bfa", 250),
  demo("hotstar", "Disney+ Hotstar", "Streaming", "খেলা · সিরিজ · মুভি", "#60a5fa", 300),
  demo("m365", "Microsoft 365", "Productivity", "Word · Excel · 1TB", "#fb923c", 450),
  demo("capcut", "CapCut Pro", "Design", "প্রো এডিটিং টুল", "#e2e8f0", 350),
  demo("vpn", "Premium VPN", "Security", "দ্রুত · নিরাপদ", "#facc15", 300),
];

export const taka = (n: number) => `৳${Math.round(n).toLocaleString("en-IN")}`;
