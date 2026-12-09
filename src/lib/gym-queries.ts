import { prisma } from "@/lib/prisma";
import {
  addDays,
  eachDayOfInterval,
  endOfDay,
  endOfMonth,
  format,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from "date-fns";
import { MembershipStatus, Prisma } from "@prisma/client";
import { NEAR_EXPIRY_DAYS, type FeeStatus } from "@/lib/constants";
import { getOutstandingByStudent, summarizeFee } from "@/lib/fees";
import { getAlertStatusForMemberships } from "@/lib/notifications";

export interface StudentRow {
  id: string;
  name: string;
  age: number;
  phone: string;
  email: string;
  gender: string | null;
  course: string | null;
  heightCm: number | null;
  weightKg: number | null;
  createdAt: string;
  membership: {
    id: string;
    packageId: string;
    packageName: string;
    durationMonths: number;
    customMonths: number | null;
    startDate: string;
    expiryDate: string;
    status: MembershipStatus;
  } | null;
  lastAmountPaid: number;
  pendingAmount: number;
}

export interface StudentFeeItem {
  id: string;
  description: string;
  type: string;
  billingDate: string;
  dueDate: string;
  total: number;
  paid: number;
  remaining: number;
  status: FeeStatus;
  isOverdue: boolean;
}

export interface StudentProfileDetail {
  id: string;
  name: string;
  age: number;
  phone: string;
  email: string;
  gender: string | null;
  course: string | null;
  heightCm: number | null;
  weightKg: number | null;
  createdAt: string;
  updatedAt: string;
  createdByName: string;
  membership: {
    id: string;
    packageId: string;
    packageName: string;
    durationMonths: number;
    customMonths: number | null;
    startDate: string;
    expiryDate: string;
    status: MembershipStatus;
  } | null;
  transactions: {
    id: string;
    amount: number;
    paymentMethod: string;
    type: string;
    transactionDate: string;
    createdByName: string;
  }[];
  renewalHistory: {
    id: string;
    previousExpiry: string;
    newExpiry: string;
    renewedAt: string;
  }[];
  fees: StudentFeeItem[];
  outstanding: number;
}

/**
 * Automated on-read expiry synchronization.
 * Marks any active membership whose expiryDate is strictly before today (00:00) as expired.
 */
export async function syncExpiredMemberships(): Promise<number> {
  const todayStart = startOfDay(new Date());
  const result = await prisma.membership.updateMany({
    where: {
      status: MembershipStatus.active,
      expiryDate: { lt: todayStart },
    },
    data: { status: MembershipStatus.expired },
  });
  return result.count;
}

export async function getPackages() {
  const pkgs = await prisma.package.findMany({
    orderBy: [{ isCustom: "asc" }, { durationMonths: "asc" }],
  });
  return pkgs.map((p) => ({
    id: p.id,
    name: p.name,
    durationMonths: p.durationMonths,
    defaultPrice: Number(p.defaultPrice),
    isCustom: p.isCustom,
  }));
}

export async function getPaginatedStudents(params: {
  search?: string;
  durationMonths?: string;
  page?: number;
  pageSize?: number;
}) {
  await syncExpiredMemberships();

  const search = params.search?.trim() ?? "";
  const durationFilter = params.durationMonths?.trim() ?? "";
  const page = Math.max(1, params.page ?? 1);
  const pageSize = Math.min(50, Math.max(5, params.pageSize ?? 10));

  const where: Prisma.StudentWhereInput = {};

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { phone: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  if (durationFilter && durationFilter !== "all") {
    if (durationFilter === "custom") {
      where.memberships = {
        some: {
          package: { isCustom: true },
        },
      };
    } else {
      const months = Number(durationFilter);
      if (!Number.isNaN(months) && months > 0) {
        where.memberships = {
          some: {
            OR: [
              { package: { durationMonths: months, isCustom: false } },
              { customMonths: months },
            ],
          },
        };
      }
    }
  }

  const [totalCount, students] = await Promise.all([
    prisma.student.count({ where }),
    prisma.student.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * pageSize,
      take: pageSize,
      include: {
        memberships: {
          orderBy: { createdAt: "desc" },
          take: 1,
          include: { package: true },
        },
        transactions: {
          orderBy: { transactionDate: "desc" },
          take: 1,
        },
      },
    }),
  ]);

  const outstanding = await getOutstandingByStudent(students.map((s) => s.id));

  const rows: StudentRow[] = students.map((s) => {
    const latest = s.memberships[0] ?? null;
    const lastTx = s.transactions[0] ?? null;
    return {
      id: s.id,
      name: s.name,
      age: s.age,
      phone: s.phone,
      email: s.email,
      gender: s.gender,
      course: s.course,
      heightCm: s.heightCm,
      weightKg: s.weightKg,
      createdAt: s.createdAt.toISOString(),
      membership: latest
        ? {
            id: latest.id,
            packageId: latest.packageId,
            packageName: latest.package.isCustom && latest.customMonths
              ? `Custom (${latest.customMonths} mo)`
              : latest.package.name,
            durationMonths: latest.customMonths ?? latest.package.durationMonths,
            customMonths: latest.customMonths,
            startDate: latest.startDate.toISOString(),
            expiryDate: latest.expiryDate.toISOString(),
            status: latest.status,
          }
        : null,
      lastAmountPaid: lastTx ? Number(lastTx.amount) : 0,
      pendingAmount: outstanding.get(s.id) ?? 0,
    };
  });

  return {
    rows,
    totalCount,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(totalCount / pageSize)),
  };
}

export async function getStudentProfile(
  studentId: string
): Promise<StudentProfileDetail | null> {
  await syncExpiredMemberships();

  const student = await prisma.student.findUnique({
    where: { id: studentId },
    include: {
      creator: { select: { name: true } },
      memberships: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { package: true },
      },
      transactions: {
        orderBy: { transactionDate: "desc" },
        include: { creator: { select: { name: true } } },
      },
      renewalHistories: {
        orderBy: { renewedAt: "desc" },
      },
      fees: {
        orderBy: { billingDate: "desc" },
        include: { payments: { select: { amount: true, transactionDate: true } } },
      },
    },
  });

  if (!student) return null;

  const latest = student.memberships[0] ?? null;
  const todayStart = startOfDay(new Date());
  const fees: StudentFeeItem[] = student.fees.map((f) => {
    const s = summarizeFee(f);
    return {
      id: f.id,
      description: f.description,
      type: f.type,
      billingDate: f.billingDate.toISOString(),
      dueDate: f.dueDate.toISOString(),
      total: s.total,
      paid: s.paid,
      remaining: s.remaining,
      status: s.status,
      isOverdue: s.remaining > 0 && f.dueDate < todayStart,
    };
  });

  return {
    id: student.id,
    name: student.name,
    age: student.age,
    phone: student.phone,
    email: student.email,
    gender: student.gender,
    course: student.course,
    heightCm: student.heightCm,
    weightKg: student.weightKg,
    createdAt: student.createdAt.toISOString(),
    updatedAt: student.updatedAt.toISOString(),
    createdByName: student.creator.name,
    membership: latest
      ? {
          id: latest.id,
          packageId: latest.packageId,
          packageName:
            latest.package.isCustom && latest.customMonths
              ? `Custom (${latest.customMonths} mo)`
              : latest.package.name,
          durationMonths: latest.customMonths ?? latest.package.durationMonths,
          customMonths: latest.customMonths,
          startDate: latest.startDate.toISOString(),
          expiryDate: latest.expiryDate.toISOString(),
          status: latest.status,
        }
      : null,
    transactions: student.transactions.map((t) => ({
      id: t.id,
      amount: Number(t.amount),
      paymentMethod: t.paymentMethod,
      type: t.type,
      transactionDate: t.transactionDate.toISOString(),
      createdByName: t.creator.name,
    })),
    renewalHistory: student.renewalHistories.map((r) => ({
      id: r.id,
      previousExpiry: r.previousExpiry.toISOString(),
      newExpiry: r.newExpiry.toISOString(),
      renewedAt: r.renewedAt.toISOString(),
    })),
    fees,
    outstanding: fees.reduce((sum, f) => sum + f.remaining, 0),
  };
}

export type AlertState = "sent" | "failed" | "pending" | "none";

export interface ExpiryStudentItem {
  id: string;
  membershipId: string;
  name: string;
  phone: string;
  email: string;
  course: string | null;
  packageId: string;
  packageName: string;
  expiryDate: string;
  daysDelta: number; // >= 0 for near expiry, < 0 for expired/overdue
  pendingAmount: number;
  /** WhatsApp alert state for this list's alert kind and the current expiry date. */
  alertState: AlertState;
}

export async function getStudentsDataByExpiry() {
  await syncExpiredMemberships();

  const todayStart = startOfDay(new Date());
  const nearExpiryEnd = endOfDay(addDays(todayStart, NEAR_EXPIRY_DAYS));

  const students = await prisma.student.findMany({
    include: {
      memberships: {
        orderBy: { createdAt: "desc" },
        take: 1,
        include: { package: true },
      },
    },
    orderBy: { name: "asc" },
  });

  const [outstanding, alertMap] = await Promise.all([
    getOutstandingByStudent(),
    getAlertStatusForMemberships(
      students.map((s) => s.memberships[0]?.id).filter((id): id is string => Boolean(id))
    ),
  ]);

  const nearExpiry: ExpiryStudentItem[] = [];
  const expired: ExpiryStudentItem[] = [];

  for (const s of students) {
    const m = s.memberships[0];
    if (!m || m.status === MembershipStatus.cancelled) continue;

    const expiryStart = startOfDay(m.expiryDate);
    const diffMs = expiryStart.getTime() - todayStart.getTime();
    const daysDelta = Math.round(diffMs / (1000 * 60 * 60 * 24));

    const alertKind = m.expiryDate < todayStart ? "expired" : "expiry_reminder";
    const alertLog = (alertMap.get(m.id) ?? []).find(
      (l) => l.kind === alertKind && l.expiryDate?.getTime() === m.expiryDate.getTime()
    );

    const item: ExpiryStudentItem = {
      id: s.id,
      membershipId: m.id,
      name: s.name,
      phone: s.phone,
      email: s.email,
      course: s.course,
      pendingAmount: outstanding.get(s.id) ?? 0,
      alertState: alertLog ? alertLog.status : "none",
      packageId: m.packageId,
      packageName:
        m.package.isCustom && m.customMonths
          ? `Custom (${m.customMonths} mo)`
          : m.package.name,
      expiryDate: m.expiryDate.toISOString(),
      daysDelta,
    };

    // 1. Near Expiry: expires today through the next NEAR_EXPIRY_DAYS days
    if (m.expiryDate >= todayStart && m.expiryDate <= nearExpiryEnd) {
      nearExpiry.push(item);
    }

    // 2. Expired: expiry date has passed (< todayStart)
    if (m.expiryDate < todayStart) {
      expired.push(item);
    }
  }

  nearExpiry.sort((a, b) => a.daysDelta - b.daysDelta);
  expired.sort((a, b) => b.daysDelta - a.daysDelta); // most recently expired first

  return {
    nearExpiry,
    expired,
  };
}

export type DateRangePreset =
  | "today"
  | "7d"
  | "30d"
  | "this_month"
  | "3m"
  | "custom";

export function resolveDateRange(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): { from: Date; to: Date; preset: DateRangePreset } {
  const now = new Date();
  switch (preset) {
    case "today":
      return { from: startOfDay(now), to: endOfDay(now), preset };
    case "7d":
      return { from: startOfDay(subDays(now, 6)), to: endOfDay(now), preset };
    case "this_month":
      return { from: startOfMonth(now), to: endOfMonth(now), preset };
    case "3m":
      return { from: startOfDay(subMonths(now, 3)), to: endOfDay(now), preset };
    case "custom": {
      const from = customStart ? startOfDay(new Date(customStart)) : startOfDay(subDays(now, 29));
      const to = customEnd ? endOfDay(new Date(customEnd)) : endOfDay(now);
      if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from > to) {
        return { from: startOfDay(subDays(now, 29)), to: endOfDay(now), preset: "30d" };
      }
      return { from, to, preset: "custom" };
    }
    case "30d":
    default:
      return { from: startOfDay(subDays(now, 29)), to: endOfDay(now), preset: "30d" };
  }
}

export async function getAnalyticsData(
  preset: DateRangePreset = "30d",
  customStart?: string,
  customEnd?: string
) {
  await syncExpiredMemberships();

  const { from, to, preset: resolvedPreset } = resolveDateRange(
    preset,
    customStart,
    customEnd
  );
  const todayStart = startOfDay(new Date());

  const [
    transactionsInRange,
    feesInRange,
    allPackages,
    totalStudents,
    activeStudents,
    newStudentsInRange,
    expiredStudentsCount,
    renewalsInRange,
  ] = await Promise.all([
    prisma.transaction.findMany({
      where: {
        transactionDate: { gte: from, lte: to },
      },
      include: {
        membership: { select: { packageId: true } },
        fee: { select: { packageId: true, type: true } },
      },
      orderBy: { transactionDate: "asc" },
    }),
    prisma.studentFee.findMany({
      where: { billingDate: { gte: from, lte: to } },
      select: { packageId: true },
    }),
    prisma.package.findMany({
      orderBy: [{ isCustom: "asc" }, { durationMonths: "asc" }],
    }),
    prisma.student.count(),
    prisma.student.count({
      where: {
        memberships: {
          some: {
            status: MembershipStatus.active,
            expiryDate: { gte: todayStart },
          },
        },
      },
    }),
    prisma.student.count({
      where: {
        createdAt: { gte: from, lte: to },
      },
    }),
    prisma.student.count({
      where: {
        memberships: {
          some: { status: MembershipStatus.expired },
          none: { status: MembershipStatus.active },
        },
      },
    }),
    prisma.renewalHistory.count({
      where: {
        renewedAt: { gte: from, lte: to },
      },
    }),
  ]);

  let totalRevenue = 0;
  const payingStudentIds = new Set<string>();

  const packageStatsMap = new Map<
    string,
    {
      packageId: string;
      packageName: string;
      shortLabel: string;
      durationMonths: number;
      count: number;
      revenue: number;
    }
  >();

  for (const p of allPackages) {
    const shortLabel = p.isCustom ? "Custom" : `${p.durationMonths}M`;
    packageStatsMap.set(p.id, {
      packageId: p.id,
      packageName: p.name,
      shortLabel,
      durationMonths: p.durationMonths,
      count: 0,
      revenue: 0,
    });
  }

  const dailyBuckets = new Map<
    string,
    { date: string; label: string; revenue: number; newRevenue: number; renewalRevenue: number }
  >();

  // Pre-fill days in range (cap bucket list cleanly)
  const dayInterval = eachDayOfInterval({ start: startOfDay(from), end: startOfDay(to) });
  for (const day of dayInterval) {
    const key = format(day, "yyyy-MM-dd");
    dailyBuckets.set(key, {
      date: key,
      label: format(day, dayInterval.length > 45 ? "MMM dd" : "MMM d"),
      revenue: 0,
      newRevenue: 0,
      renewalRevenue: 0,
    });
  }

  // A package counts as "sold" once per enrollment/renewal fee, not once per installment.
  for (const fee of feesInRange) {
    const pkgStat = packageStatsMap.get(fee.packageId);
    if (pkgStat) pkgStat.count += 1;
  }

  for (const tx of transactionsInRange) {
    const amt = Number(tx.amount);
    totalRevenue += amt;
    payingStudentIds.add(tx.studentId);

    const pkgStat = packageStatsMap.get(tx.fee?.packageId ?? tx.membership.packageId);
    if (pkgStat) {
      // Legacy payments recorded before fee tracking existed still count as a sale.
      if (!tx.feeId && tx.type !== "installment") pkgStat.count += 1;
      pkgStat.revenue += amt;
    }

    const dayKey = format(tx.transactionDate, "yyyy-MM-dd");
    const bucket = dailyBuckets.get(dayKey);
    if (bucket) {
      bucket.revenue += amt;
      if ((tx.fee?.type ?? tx.type) === "renewal") {
        bucket.renewalRevenue += amt;
      } else {
        bucket.newRevenue += amt;
      }
    }
  }

  const packagesArray = Array.from(packageStatsMap.values());
  const maxSoldCount = Math.max(0, ...packagesArray.map((p) => p.count));

  const packagesBreakdown = packagesArray.map((p) => ({
    ...p,
    revenue: Number(p.revenue.toFixed(2)),
    isTopSeller: maxSoldCount > 0 && p.count === maxSoldCount,
  }));

  const averageRevenuePerStudent =
    payingStudentIds.size > 0
      ? Number((totalRevenue / payingStudentIds.size).toFixed(2))
      : 0;

  const renewalDenominator = renewalsInRange + expiredStudentsCount;
  const renewalRate =
    renewalDenominator > 0
      ? Number(((renewalsInRange / renewalDenominator) * 100).toFixed(1))
      : 0;

  const revenueOverTime = Array.from(dailyBuckets.values()).map((b) => ({
    ...b,
    revenue: Number(b.revenue.toFixed(2)),
    newRevenue: Number(b.newRevenue.toFixed(2)),
    renewalRevenue: Number(b.renewalRevenue.toFixed(2)),
  }));

  const packageDistribution = packagesBreakdown
    .filter((p) => p.count > 0)
    .map((p) => ({
      name: p.packageName,
      shortLabel: p.shortLabel,
      value: p.count,
      revenue: p.revenue,
    }));

  return {
    range: {
      preset: resolvedPreset,
      from: from.toISOString(),
      to: to.toISOString(),
    },
    metrics: {
      totalRevenue: Number(totalRevenue.toFixed(2)),
      transactionCount: transactionsInRange.length,
      totalStudents,
      activeStudents,
      newStudentsInRange,
      averageRevenuePerStudent,
      renewalRate,
      renewalsInRange,
      churnCount: expiredStudentsCount,
    },
    packagesBreakdown,
    revenueOverTime,
    packageDistribution,
  };
}
