import app from "./app";
import { connectDB } from "./models/db";
import { User } from "./models/User";
import { logger } from "./lib/logger";

let initialized = false;

async function initialize() {
  if (initialized) return;
  await connectDB();
  logger.info("Connected to MongoDB");

  const defaults = [
    { username: "admin", password: "admin", role: "admin" as const, displayName: "Admin Owner" },
    { username: "emp", password: "emp", role: "employee" as const, displayName: "Employee" },
  ];
  for (const u of defaults) {
    const existing = await User.findOne({ username: u.username });
    if (!existing) {
      await User.create(u);
      logger.info({ username: u.username }, "Seeded default user");
    }
  }
  initialized = true;
}

const handler = async (req: any, res: any) => {
  await initialize();
  return app(req, res);
};

export default handler;
