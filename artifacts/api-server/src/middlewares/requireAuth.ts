import { Request, Response, NextFunction } from "express";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { getSessionFromToken } from "../lib/tokens";
import { getTenantConnection } from "../lib/tenantDb";
import { isPastGrace } from "../lib/platform";

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  const session = await getSessionFromToken(authHeader.slice(7));
  if (!session) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }

  if (session.userType === "seller") {
    const seller = await Seller.findById(session.userId);
    if (!seller) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    if ((seller as any).suspended) {
      res.status(403).json({ error: "Your account has been suspended. Please contact the platform administrator." });
      return;
    }
    const tenantDb = await getTenantConnection((seller as any).tenantMongoUri);
    (req as any).currentUser = {
      id: seller._id.toString(),
      username: (seller as any).username,
      role: "admin",
      isSuperAdmin: (seller as any).isSuperAdmin || false,
      displayName: (seller as any).displayName,
      sellerId: seller._id.toString(),
    };
    (req as any).tenantDb = tenantDb;
  } else {
    const employee = await Employee.findById(session.userId);
    if (!employee) {
      res.status(401).json({ error: "Not authenticated" });
      return;
    }
    const seller = await Seller.findById((employee as any).sellerId);
    if (!seller) {
      res.status(401).json({ error: "Seller account not found" });
      return;
    }
    const tenantDb = await getTenantConnection((seller as any).tenantMongoUri);
    (req as any).currentUser = {
      id: employee._id.toString(),
      username: (employee as any).username,
      role: "employee",
      isSuperAdmin: false,
      displayName: (employee as any).displayName,
      sellerId: (employee as any).sellerId.toString(),
      permissions: Array.isArray((employee as any).permissions) ? (employee as any).permissions : [],
      isViewOnly: (employee as any).isViewOnly || false,
      // Lets the owner's staff open owner-only pages (Netflix Code, SaaS Network)
      // when they have that permission.
      sellerIsSuperAdmin: (seller as any).isSuperAdmin || false,
    };
    (req as any).tenantDb = tenantDb;
  }

  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = (req as any).currentUser;
  if (!user || user.role !== "admin") {
    res.status(403).json({ error: "Admin access required" });
    return;
  }
  next();
}

/**
 * Page permissions an owner can give an employee (Employees page checkboxes).
 * Keep in sync with artifacts/subspot-pro/src/lib/permissions.ts.
 * "employees" is deliberately absent: only the owner manages staff.
 */
export const EMPLOYEE_PERMISSIONS = [
  "subscriptions", "finance", "customers", "payments", "categories", "pricing", "shop",
  "saas", "whatsapp_bot", "netflix_code", "settings", "feature_requests", "billing", "trash",
] as const;

function isReadOnlyMethod(req: Request): boolean {
  return req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
}

/** True when the current user may use this permission for this request. */
export function hasAccess(req: Request, permission: string): boolean {
  const user = (req as any).currentUser;
  if (!user) return false;
  if (user.role === "admin") return true;
  if (user.role !== "employee") return false;
  // View Only: every page, reading only.
  if (user.isViewOnly) return isReadOnlyMethod(req);
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}

/** Owner, or an employee with this permission. View Only employees can read. */
export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).currentUser;
    if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
    if (hasAccess(req, permission)) { next(); return; }
    res.status(403).json({ error: "You don't have permission to access this feature.", permission });
  };
}

/** Super admin, or an employee of the super admin with this permission. */
export function requireSuperPermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).currentUser;
    if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
    if (user.isSuperAdmin) { next(); return; }
    if (user.role === "employee" && user.sellerIsSuperAdmin && hasAccess(req, permission)) { next(); return; }
    res.status(403).json({ error: "Super admin access required", permission });
  };
}

export async function requireSuperAdmin(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = (req as any).currentUser;
  if (!user || !user.isSuperAdmin) {
    res.status(403).json({ error: "Super admin access required" });
    return;
  }
  next();
}

export async function requireActivePlan(req: Request, res: Response, next: NextFunction): Promise<void> {
  const user = (req as any).currentUser;
  if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
  if (user.isSuperAdmin) { next(); return; }
  if (user.role === "employee") { next(); return; }

  const seller = await Seller.findById(user.sellerId || user.id);
  if (!seller) { res.status(404).json({ error: "Seller not found" }); return; }

  const s = seller as any;
  let planStatus = s.planStatus || "trial";
  if (planStatus !== "expired" && s.planEndsAt && await isPastGrace(s.planEndsAt)) {
    planStatus = "expired";
    await Seller.findByIdAndUpdate(s._id, { planStatus: "expired" });
  }

  if (planStatus === "trial" || planStatus === "expired") {
    res.status(402).json({
      error: planStatus === "expired"
        ? "Your plan has expired. Please renew to access this feature."
        : "This feature requires an active paid plan. Please upgrade to access it.",
      planStatus,
      requiresUpgrade: true,
    });
    return;
  }

  next();
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    next();
    return;
  }
  try {
    const session = await getSessionFromToken(authHeader.slice(7));
    if (!session) { next(); return; }
    if (session.userType === "seller") {
      const seller = await Seller.findById(session.userId);
      if (seller) {
        const tenantDb = await getTenantConnection((seller as any).tenantMongoUri);
        (req as any).currentUser = { id: seller._id.toString(), username: (seller as any).username, role: "admin", isSuperAdmin: (seller as any).isSuperAdmin || false, displayName: (seller as any).displayName };
        (req as any).tenantDb = tenantDb;
      }
    } else {
      const employee = await Employee.findById(session.userId);
      if (employee) {
        const seller = await Seller.findById((employee as any).sellerId);
        if (seller) {
          const tenantDb = await getTenantConnection((seller as any).tenantMongoUri);
          (req as any).currentUser = { id: employee._id.toString(), username: (employee as any).username, role: "employee", isSuperAdmin: false, displayName: (employee as any).displayName };
          (req as any).tenantDb = tenantDb;
        }
      }
    }
  } catch {}
  next();
}
