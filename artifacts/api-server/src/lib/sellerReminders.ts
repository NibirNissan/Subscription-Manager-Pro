import { Seller } from "../models/Seller";
import { getPlatform } from "./platform";
import { sendPlanReminderEmail } from "./mailer";
import { logger } from "./logger";

/**
 * Emails sellers whose plan or trial ends in one of the "days before" set on
 * SaaS Network > Platform. Each reminder is sent once per plan end date.
 */
export async function runSellerReminders(): Promise<{ sent: number }> {
  const p = await getPlatform(true);
  if (!p.reminders?.enabled || !process.env.RESEND_API_KEY) return { sent: 0 };
  const days: number[] = (p.reminders.daysBefore || []).filter((d: number) => d > 0);
  if (!days.length) return { sent: 0 };
  const now = Date.now();
  const horizon = new Date(now + (Math.max(...days) + 1) * 86400000);
  const sellers: any[] = await Seller.find({
    isSuperAdmin: { $ne: true }, suspended: { $ne: true }, email: { $ne: "" },
    approvalStatus: { $ne: "pending" }, planEndsAt: { $gt: new Date(now), $lte: horizon },
  }).select("email businessName planEndsAt planStatus remindersSent").lean();
  let sent = 0;
  for (const s of sellers) {
    const daysLeft = Math.ceil((new Date(s.planEndsAt).getTime() - now) / 86400000);
    // The largest reminder day that has been reached and not yet sent for this end date.
    const due = days.filter((d) => daysLeft <= d).sort((a, b) => a - b)[0];
    if (!due) continue;
    const key = `${new Date(s.planEndsAt).toISOString().slice(0, 10)}:${due}`;
    if ((s.remindersSent || []).includes(key)) continue;
    try {
      await sendPlanReminderEmail(s.email, { businessName: s.businessName, daysLeft, planEndsAt: new Date(s.planEndsAt), isTrial: s.planStatus === "trial" });
      await Seller.updateOne({ _id: s._id }, { $push: { remindersSent: { $each: [key], $slice: -20 } } });
      sent++;
    } catch (err) {
      logger.error({ err, seller: String(s._id) }, "Plan reminder email failed");
    }
  }
  if (sent) logger.info({ sent }, "Seller plan reminders sent");
  return { sent };
}

/** Checks every hour while the server runs. */
export function startSellerReminderLoop(): void {
  const tick = () => runSellerReminders().catch((err) => logger.error({ err }, "Seller reminders failed"));
  setTimeout(tick, 60_000);
  setInterval(tick, 60 * 60 * 1000);
}
