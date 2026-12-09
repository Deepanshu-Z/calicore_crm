import { syncExpiredMemberships } from "@/lib/gym-queries";
import { currentMonthKey, ensurePayrollForMonth } from "@/lib/finance";
import { runExpiryNotifications } from "@/lib/notifications";

/**
 * Everything that should happen automatically once a day. Idempotent: running it
 * many times a day is safe (alerts are de-duplicated, payroll rows are only added once).
 */
export async function runDailyJobs() {
  const expiredUpdated = await syncExpiredMemberships();
  const payrollRowsCreated = await ensurePayrollForMonth(currentMonthKey());
  const notifications = await runExpiryNotifications();
  return {
    ok: notifications.ok,
    expiredUpdated,
    payrollRowsCreated,
    notifications,
    syncedAt: new Date().toISOString(),
  };
}

const CHECK_EVERY_MS = 30 * 60 * 1000;

function hourFromEnv(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isInteger(n) && n >= 0 && n <= 24 ? n : fallback;
}

declare global {
  var __calicoreSchedulerStarted: boolean | undefined;
}

/**
 * In-process scheduler for long-running servers (`next start` / `next dev`).
 * Checks every 30 minutes, but only sends during WHATSAPP_SEND_FROM_HOUR..WHATSAPP_SEND_TO_HOUR
 * (server local time, default 9:00–21:00) so nobody is woken up at midnight.
 * Disable with NOTIFICATION_SCHEDULER=off (e.g. on serverless hosts — use the cron endpoint there).
 */
export function startScheduler() {
  if (globalThis.__calicoreSchedulerStarted) return;
  if ((process.env.NOTIFICATION_SCHEDULER ?? "on").toLowerCase() === "off") return;
  globalThis.__calicoreSchedulerStarted = true;

  const fromHour = hourFromEnv("WHATSAPP_SEND_FROM_HOUR", 9);
  const toHour = hourFromEnv("WHATSAPP_SEND_TO_HOUR", 21);

  const tick = async () => {
    const hour = new Date().getHours();
    if (hour < fromHour || hour >= toHour) return;
    try {
      const result = await runDailyJobs();
      const n = result.notifications;
      if (n.sent || n.failed) {
        console.info(`[scheduler] WhatsApp alerts: ${n.sent} sent, ${n.failed} failed`);
      }
    } catch (error) {
      console.error("[scheduler] daily jobs failed:", error);
    }
  };

  setTimeout(tick, 60 * 1000).unref?.();
  setInterval(tick, CHECK_EVERY_MS).unref?.();
  console.info(
    `[scheduler] expiry alerts scheduler started (every 30 min, ${fromHour}:00–${toHour}:00 server time)`
  );
}
