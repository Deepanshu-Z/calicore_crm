import { addDays, differenceInCalendarDays, format, startOfDay, subDays } from "date-fns";
import { MembershipStatus, NotificationKind, NotificationStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  EXPIRED_ALERT_LOOKBACK_DAYS,
  NEAR_EXPIRY_DAYS,
  courseLabel,
} from "@/lib/constants";
import { getOutstandingByStudent } from "@/lib/fees";
import { formatCurrency } from "@/lib/utils";
import {
  getAdminRecipient,
  getWhatsAppConfig,
  sendWhatsApp,
  type WhatsAppMessage,
} from "@/lib/whatsapp";

const MAX_ATTEMPTS = 3;
/** A failed (or stuck "pending") alert is retried on a later run after this long. */
const RETRY_AFTER_MS = 30 * 60 * 1000;

export interface ExpiryAlertDetails {
  kind: "expiry_reminder" | "expired";
  daysDelta: number;
  studentName: string;
  phone: string;
  course: string | null;
  planName: string;
  expiryDate: Date;
  pendingAmount: number;
}

function headline(kind: ExpiryAlertDetails["kind"], daysDelta: number): string {
  if (kind === "expired") {
    const ago = Math.abs(daysDelta);
    return ago <= 1 ? "Plan EXPIRED" : `Plan EXPIRED (${ago} days ago)`;
  }
  if (daysDelta <= 0) return "Plan expires TODAY";
  if (daysDelta === 1) return "Plan expires TOMORROW";
  return `Plan expires in ${daysDelta} days`;
}

export function buildExpiryAlert(d: ExpiryAlertDetails): WhatsAppMessage {
  const title = headline(d.kind, d.daysDelta);
  const icon = d.kind === "expired" ? "🔴" : "⏰";
  const expiry = format(d.expiryDate, "dd MMM yyyy");
  const pending = d.pendingAmount > 0 ? formatCurrency(d.pendingAmount) : "Nil";

  const lines = [
    `${icon} *${title}*`,
    "",
    `*Student:* ${d.studentName}`,
    `*Mobile:* ${d.phone}`,
    `*Course:* ${courseLabel(d.course)}`,
    `*Plan:* ${d.planName}`,
    `*Expiry date:* ${expiry}`,
  ];
  if (d.pendingAmount > 0) lines.push(`*Pending payment:* ${pending}`);
  lines.push("", "— CALICORE CRM");

  return {
    text: lines.join("\n"),
    templateParams: [
      title,
      d.studentName,
      d.phone,
      courseLabel(d.course),
      d.planName,
      expiry,
      pending,
    ],
  };
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/**
 * Claims the right to send one alert. Returns the log id if this run should send it,
 * or null if it was already sent (or is being sent / retried too recently / gave up).
 */
async function claimAlert(input: {
  kind: NotificationKind;
  studentId: string;
  studentName: string;
  membershipId: string;
  expiryDate: Date;
  recipient: string;
  message: string;
}): Promise<string | null> {
  const key = {
    membershipId_kind_expiryDate: {
      membershipId: input.membershipId,
      kind: input.kind,
      expiryDate: input.expiryDate,
    },
  };

  // Check first so routine re-runs don't trip the unique constraint (Prisma logs those as errors).
  let existing = await prisma.notificationLog.findUnique({ where: key });
  if (!existing) {
    try {
      const log = await prisma.notificationLog.create({
        data: { ...input, status: NotificationStatus.pending, attempts: 1 },
      });
      return log.id;
    } catch (error) {
      // Another run claimed it between our check and insert.
      if (!isUniqueViolation(error)) throw error;
      existing = await prisma.notificationLog.findUnique({ where: key });
    }
  }
  if (!existing || existing.status === NotificationStatus.sent) return null;

  // Retry failed (or stuck) alerts with a compare-and-set so parallel runs can't both send.
  const claimed = await prisma.notificationLog.updateMany({
    where: {
      id: existing.id,
      status: { in: [NotificationStatus.failed, NotificationStatus.pending] },
      attempts: { lt: MAX_ATTEMPTS },
      updatedAt: { lt: new Date(Date.now() - RETRY_AFTER_MS) },
    },
    data: {
      status: NotificationStatus.pending,
      attempts: { increment: 1 },
      message: input.message,
      recipient: input.recipient,
    },
  });
  return claimed.count === 1 ? existing.id : null;
}

export interface NotificationRunResult {
  ok: boolean;
  configured: boolean;
  reason?: string;
  checked: number;
  sent: number;
  failed: number;
  skipped: number;
  results: {
    studentName: string;
    kind: "expiry_reminder" | "expired";
    status: "sent" | "failed" | "skipped";
    error?: string;
  }[];
}

let running = false;

/**
 * Sends WhatsApp alerts to the admin for members whose plan
 *   - expires within NEAR_EXPIRY_DAYS days (once per membership expiry date), and
 *   - has expired within the last EXPIRED_ALERT_LOOKBACK_DAYS days (once per expiry date).
 * Safe to call repeatedly: every alert is sent at most once.
 */
export async function runExpiryNotifications(now: Date = new Date()): Promise<NotificationRunResult> {
  const empty = { checked: 0, sent: 0, failed: 0, skipped: 0, results: [] };
  const config = getWhatsAppConfig();
  if (!config.configured) {
    return {
      ok: true,
      configured: false,
      reason: `WhatsApp not configured (missing: ${config.missing.join(", ")})`,
      ...empty,
    };
  }
  if (running) {
    return { ok: true, configured: true, reason: "A notification run is already in progress", ...empty };
  }

  running = true;
  try {
    const today = startOfDay(now);
    const recipient = getAdminRecipient();

    const memberships = await prisma.membership.findMany({
      where: {
        status: { not: MembershipStatus.cancelled },
        expiryDate: {
          gte: subDays(today, EXPIRED_ALERT_LOOKBACK_DAYS),
          lt: addDays(today, NEAR_EXPIRY_DAYS + 1),
        },
      },
      orderBy: { expiryDate: "asc" },
      include: {
        package: true,
        student: {
          select: {
            id: true,
            name: true,
            phone: true,
            course: true,
            memberships: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true } },
          },
        },
      },
    });

    // Only alert on each student's current (latest) membership.
    const current = memberships.filter((m) => m.student.memberships[0]?.id === m.id);
    const outstanding = await getOutstandingByStudent(current.map((m) => m.studentId));

    const result: NotificationRunResult = { ok: true, configured: true, ...empty, results: [] };

    for (const m of current) {
      const daysDelta = differenceInCalendarDays(startOfDay(m.expiryDate), today);
      const kind: "expiry_reminder" | "expired" = daysDelta < 0 ? "expired" : "expiry_reminder";
      result.checked += 1;

      const message = buildExpiryAlert({
        kind,
        daysDelta,
        studentName: m.student.name,
        phone: m.student.phone,
        course: m.student.course,
        planName: m.package.isCustom && m.customMonths ? `Custom (${m.customMonths} mo)` : m.package.name,
        expiryDate: m.expiryDate,
        pendingAmount: outstanding.get(m.studentId) ?? 0,
      });

      const logId = await claimAlert({
        kind,
        studentId: m.studentId,
        studentName: m.student.name,
        membershipId: m.id,
        expiryDate: m.expiryDate,
        recipient,
        message: message.text,
      });

      if (!logId) {
        result.skipped += 1;
        continue;
      }

      try {
        await sendWhatsApp(recipient, message);
        await prisma.notificationLog.update({
          where: { id: logId },
          data: { status: NotificationStatus.sent, sentAt: new Date(), error: null },
        });
        result.sent += 1;
        result.results.push({ studentName: m.student.name, kind, status: "sent" });
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        await prisma.notificationLog.update({
          where: { id: logId },
          data: { status: NotificationStatus.failed, error: msg.slice(0, 500) },
        });
        result.failed += 1;
        result.ok = false;
        result.results.push({ studentName: m.student.name, kind, status: "failed", error: msg });
      }
    }

    return result;
  } finally {
    running = false;
  }
}

export async function sendTestNotification(sentByName: string) {
  const recipient = getAdminRecipient();
  const title = "Test alert from CALICORE CRM";
  const message: WhatsAppMessage = {
    text: `✅ *${title}*\n\nWhatsApp alerts are working. Sent by ${sentByName} on ${format(new Date(), "dd MMM yyyy, hh:mm a")}.\n\n— CALICORE CRM`,
    templateParams: [title, "Test Student", recipient, "Calisthenics", "1 Month", format(new Date(), "dd MMM yyyy"), "Nil"],
  };

  const log = await prisma.notificationLog.create({
    data: {
      kind: NotificationKind.test,
      recipient,
      message: message.text,
      status: NotificationStatus.pending,
      attempts: 1,
    },
  });

  try {
    await sendWhatsApp(recipient, message);
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: NotificationStatus.sent, sentAt: new Date() },
    });
    return { ok: true as const };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    await prisma.notificationLog.update({
      where: { id: log.id },
      data: { status: NotificationStatus.failed, error: msg.slice(0, 500) },
    });
    return { ok: false as const, error: msg };
  }
}

export async function getNotificationLog(limit = 100) {
  const logs = await prisma.notificationLog.findMany({
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return logs.map((l) => ({
    id: l.id,
    kind: l.kind,
    studentId: l.studentId,
    studentName: l.studentName,
    expiryDate: l.expiryDate?.toISOString() ?? null,
    status: l.status,
    attempts: l.attempts,
    error: l.error,
    message: l.message,
    sentAt: l.sentAt?.toISOString() ?? null,
    createdAt: l.createdAt.toISOString(),
  }));
}

/** Latest alert status per membership+kind for the given memberships (used by the Students Data lists). */
export async function getAlertStatusForMemberships(membershipIds: string[]) {
  if (membershipIds.length === 0) return new Map<string, { kind: NotificationKind; status: NotificationStatus; expiryDate: Date | null }[]>();
  const logs = await prisma.notificationLog.findMany({
    where: { membershipId: { in: membershipIds } },
    select: { membershipId: true, kind: true, status: true, expiryDate: true },
  });
  const map = new Map<string, { kind: NotificationKind; status: NotificationStatus; expiryDate: Date | null }[]>();
  for (const log of logs) {
    if (!log.membershipId) continue;
    const list = map.get(log.membershipId) ?? [];
    list.push({ kind: log.kind, status: log.status, expiryDate: log.expiryDate });
    map.set(log.membershipId, list);
  }
  return map;
}
