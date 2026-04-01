import { Router, type IRouter } from "express";
import { Seller } from "../models/Seller";
import { Employee } from "../models/Employee";
import { createToken, deleteToken, getSessionFromToken } from "../lib/tokens";
import { getTenantConnection } from "../lib/tenantDb";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const { username, password } = req.body;
  if (!username || !password) {
    res.status(400).json({ error: "Username and password are required" });
    return;
  }

  const seller = await Seller.findOne({ username });
  if (seller && (seller as any).password === password) {
    const token = await createToken(seller._id.toString(), "seller");
    res.json({
      user: {
        id: seller._id,
        username: (seller as any).username,
        role: "admin",
        displayName: (seller as any).displayName,
        businessName: (seller as any).businessName || "",
        logoUrl: (seller as any).logoUrl || "",
        phone: (seller as any).phone || "",
        isSuperAdmin: (seller as any).isSuperAdmin || false,
      },
      token,
      message: "Login successful",
    });
    return;
  }

  const employee = await Employee.findOne({ username });
  if (employee && (employee as any).password === password) {
    const token = await createToken(employee._id.toString(), "employee");
    res.json({
      user: {
        id: employee._id,
        username: (employee as any).username,
        role: "employee",
        displayName: (employee as any).displayName,
        businessName: "",
        logoUrl: "",
        phone: "",
        isSuperAdmin: false,
      },
      token,
      message: "Login successful",
    });
    return;
  }

  res.status(401).json({ error: "Invalid username or password" });
});

router.post("/auth/register", async (req, res): Promise<void> => {
  const { username, password, displayName, businessName, phone, estimatedCustomers, tenantMongoUri } = req.body;

  if (!username || !password || !businessName || !tenantMongoUri) {
    res.status(400).json({ error: "username, password, businessName, and tenantMongoUri are required" });
    return;
  }

  const existing = await Seller.findOne({ username });
  if (existing) {
    res.status(400).json({ error: "Username already taken" });
    return;
  }

  try {
    await getTenantConnection(tenantMongoUri);
  } catch {
    res.status(400).json({ error: "Could not connect to the provided MongoDB URI. Please verify it and try again." });
    return;
  }

  const seller = await Seller.create({
    username,
    password,
    displayName: displayName || businessName,
    businessName,
    phone: phone || "",
    estimatedCustomers: estimatedCustomers || 0,
    tenantMongoUri,
    isSuperAdmin: false,
  });

  const token = await createToken(seller._id.toString(), "seller");
  res.status(201).json({
    user: {
      id: seller._id,
      username: (seller as any).username,
      role: "admin",
      displayName: (seller as any).displayName,
      isSuperAdmin: false,
    },
    token,
    message: "Registration successful",
  });
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    await deleteToken(authHeader.slice(7));
  }
  res.json({ message: "Logged out successfully" });
});

router.get("/auth/me", async (req, res): Promise<void> => {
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
    if (!seller) { res.status(404).json({ error: "User not found" }); return; }
    res.json({
      id: seller._id,
      username: (seller as any).username,
      role: "admin",
      displayName: (seller as any).displayName,
      businessName: (seller as any).businessName || "",
      logoUrl: (seller as any).logoUrl || "",
      phone: (seller as any).phone || "",
      isSuperAdmin: (seller as any).isSuperAdmin || false,
    });
  } else {
    const employee = await Employee.findById(session.userId);
    if (!employee) { res.status(404).json({ error: "User not found" }); return; }
    res.json({
      id: employee._id,
      username: (employee as any).username,
      role: "employee",
      displayName: (employee as any).displayName,
      businessName: "",
      logoUrl: "",
      phone: "",
      isSuperAdmin: false,
    });
  }
});

export default router;
