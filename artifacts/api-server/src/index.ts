import app from "./app";
import { logger } from "./lib/logger";
import { connectDB } from "./models/db";
import { User } from "./models/User";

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
  });
}

start().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
