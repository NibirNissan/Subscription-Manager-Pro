import { logger } from "./logger";

/**
 * Render's free plan puts the service to sleep after ~15 minutes without
 * incoming traffic. While the server is awake, this pings its own public
 * /api/healthz every 10 minutes so it never reaches that idle limit.
 *
 * It cannot wake a service that is already asleep: use an outside pinger
 * (e.g. UptimeRobot) on the same URL for that.
 *
 * Runs only when a public URL is known (Render sets RENDER_EXTERNAL_URL
 * automatically; KEEP_ALIVE_URL overrides). Set KEEP_ALIVE=off to disable.
 */
const INTERVAL_MS = 10 * 60 * 1000;

export function startKeepAlive(): void {
  if (process.env.KEEP_ALIVE === "off") return;
  const base = (process.env.KEEP_ALIVE_URL || process.env.RENDER_EXTERNAL_URL || "").replace(/\/$/, "");
  if (!base || process.env.NODE_ENV === "development") return;
  const url = `${base}/api/healthz`;
  logger.info({ intervalMin: INTERVAL_MS / 60000 }, "Keep-alive ping enabled");

  const ping = async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000), headers: { "User-Agent": "subspot-keepalive" } });
      if (!res.ok) logger.warn({ status: res.status }, "Keep-alive ping got a non-OK status");
    } catch (err) {
      logger.warn({ err: (err as Error).message }, "Keep-alive ping failed");
    }
  };

  const timer = setInterval(ping, INTERVAL_MS);
  timer.unref?.();
}
