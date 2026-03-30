import { pgTable, text, serial, timestamp, real } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const financeRecordsTable = pgTable("finance_records", {
  id: serial("id").primaryKey(),
  date: timestamp("date", { withTimezone: true }).notNull().defaultNow(),
  customerName: text("customer_name").notNull(),
  gmail: text("gmail").notNull().default(""),
  profileName: text("profile_name").notNull().default(""),
  product: text("product").notNull().default("Netflix"),
  price: real("price").notNull(),
  type: text("type").notNull().default("new"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertFinanceRecordSchema = createInsertSchema(financeRecordsTable).omit({ id: true, createdAt: true });
export type InsertFinanceRecord = z.infer<typeof insertFinanceRecordSchema>;
export type FinanceRecord = typeof financeRecordsTable.$inferSelect;
