import app from "./app";
import { logger } from "./lib/logger";
import { connectDB } from "./models/db";
import { Seller } from "./models/Seller";
import { Employee } from "./models/Employee";
import { startSellerReminderLoop } from "./lib/sellerReminders";
import { startKeepAlive } from "./lib/keepAlive";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

async function seedDefaultUsers() {
  const mongoUri = process.env.MONGO_URI!;

  let adminSeller = await Seller.findOne({ username: "admin" });
  if (!adminSeller) {
    adminSeller = await Seller.create({
      username: "admin",
      password: "admin",
      displayName: "Admin Owner",
      businessName: "The Subspot Pro",
      phone: "",
      estimatedCustomers: 0,
      tenantMongoUri: mongoUri,
      isSuperAdmin: true,
    });
    logger.info({ username: "admin" }, "Seeded default admin seller");
  } else if (!(adminSeller as any).isSuperAdmin) {
    await Seller.updateOne({ username: "admin" }, { $set: { isSuperAdmin: true, tenantMongoUri: mongoUri } });
    logger.info({ username: "admin" }, "Upgraded admin seller to superAdmin");
  }

  // No default employee: a built-in "emp"/"emp" login was recreated on every
  // start and could read the dashboard. Owners add staff on the Employees page.
}

async function start() {
  await connectDB();
  logger.info("Connected to MongoDB");

  await seedDefaultUsers();

  app.listen(port, (err?: Error) => {
    if (err) {
      logger.error({ err }, "Error listening on port");
      process.exit(1);
    }
    logger.info({ port }, "Server listening");
    startSellerReminderLoop();
    startKeepAlive();
    if (process.env.RESEND_API_KEY) {
      console.log("[Resend] ✅ RESEND_API_KEY detected — mailer ready for OTP delivery.");
    } else {
      console.error("[Resend] ❌ RESEND_API_KEY is NOT set — OTP emails will fail.");
    }
  });
}

start().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
