/**
 * The customer portal link to share. The main business (super admin, and its
 * staff) uses the new portal at /customer; other sellers keep /portal/<slug>.
 */
export function customerPortalLink(user: any): string {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  if (!user || user.isSuperAdmin || user.sellerIsSuperAdmin) return `${origin}/customer`;
  const slug = user.brandSlug || user.username;
  return slug ? `${origin}/portal/${encodeURIComponent(slug)}` : `${origin}/customer`;
}
