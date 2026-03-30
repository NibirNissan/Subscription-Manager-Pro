import app from "./app";
import { logger } from "./lib/logger";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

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
    const [existing] = await db.select().from(usersTable).where(eq(usersTable.username, u.username));
    if (!existing) {
      await db.insert(usersTable).values(u);
      logger.info({ username: u.username }, "Seeded default user");
    }
  }
}

seedDefaultUsers()
  .then(() => {
    app.listen(port, (err) => {
      if (err) {
        logger.error({ err }, "Error listening on port");
        process.exit(1);
      }
      logger.info({ port }, "Server listening");
    });
  })
  .catch((err) => {
    logger.error({ err }, "Failed to seed default users");
    process.exit(1);
  });
