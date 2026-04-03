import { Request, Response, NextFunction } from "express";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { getSessionFromToken } from "../lib/tokens";
import { getTenantConnection } from "../lib/tenantDb";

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

export function requirePermission(permission: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const user = (req as any).currentUser;
    if (!user) { res.status(401).json({ error: "Not authenticated" }); return; }
    if (user.role === "admin") { next(); return; }
    if (user.role === "employee" && user.isViewOnly) { next(); return; }
    if (user.role === "employee" && Array.isArray(user.permissions) && user.permissions.includes(permission)) { next(); return; }
    res.status(403).json({ error: "You don't have permission to access this feature.", permission });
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
  if (planStatus !== "expired" && s.planEndsAt && new Date() > new Date(s.planEndsAt)) {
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
