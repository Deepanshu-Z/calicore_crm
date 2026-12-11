import {
  addDays,
  endOfDay,
  endOfYear,
  format,
  startOfDay,
  startOfMonth,
  startOfYear,
  subMonths,
} from "date-fns";
import { MembershipStatus, TransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { syncExpiredMemberships } from "@/lib/gym-queries";
import { summarizeFee } from "@/lib/fees";
import { monthKey, monthRange, parseMonthKey } from "@/lib/finance";
import {
  AGE_GROUPS,
  COURSE_OPTIONS,
  COURSE_VALUES,
  GENDER_OPTIONS,
  GENDER_VALUES,
  NEAR_EXPIRY_DAYS,
  STUDENT_STATUS_OPTIONS,
  ageGroupOf,
  roundMoney,
  type AgeGroupValue,
  type StudentStatus,
} from "@/lib/constants";

// ---------------------------------------------------------------------------
// Per-student facts (shared by the month-wise Students Data page and Students Analytics)
// ---------------------------------------------------------------------------

const DAY_MS = 24 * 60 * 60 * 1000;

/** A stretch of days (inclusive) during which the student held an active plan. */
interface Period {
  start: Date;
  end: Date;
}

/** The day a plan term ended (or ends), and whether the student renewed it. */
interface TermEnd {
  date: Date;
  renewed: boolean;
}

interface StudentFact {
  id: string;
  name: string;
  phone: string;
  email: string;
  age: number;
  ageGroup: AgeGroupValue;
  gender: string | null;
  course: string | null;
  joinedDate: Date;
  membershipId: string | null;
  packageId: string | null;
  /** Display name, e.g. "Custom (4 mo)". */
  packageName: string | null;
  /** The package's own name, used to group by package. */
  packageBaseName: string | null;
  expiryDate: Date | null;
  status: StudentStatus;
  daysToExpiry: number | null;
  periods: Period[];
  termEnds: TermEnd[];
  renewals: Date[];
  payments: { amount: number; date: Date }[];
  fees: { total: number; billingDate: Date }[];
  outstanding: number;
}

function within(date: Date, from: Date, to: Date) {
  return date >= from && date <= to;
}

function overlaps(period: Period, from: Date, to: Date) {
  return period.start <= to && period.end >= from;
}

function sumMoney(values: number[]) {
  return roundMoney(values.reduce((sum, v) => sum + v, 0));
}

/**
 * Rebuilds a membership's history. Renewals extend the same membership row, so the
 * history lives in RenewalHistory: a renewal after the plan lapsed starts a new period
 * on the renewal day; a renewal before expiry simply continues the current period.
 * If the admission fee is dated before the membership start (older/imported data),
 * the admission date is treated as the start.
 */
function buildPeriods(
  membership: { startDate: Date; expiryDate: Date },
  renewals: { previousExpiry: Date; renewedAt: Date }[],
  admissionDate: Date | null
) {
  const periods: Period[] = [];
  const termEnds: TermEnd[] = [];
  const start = startOfDay(membership.startDate);
  const admission = admissionDate ? startOfDay(admissionDate) : null;
  const memberStart = admission && admission < start ? admission : start;
  let currentStart = memberStart;

  for (const r of renewals) {
    const previousEnd = startOfDay(r.previousExpiry);
    const renewDay = startOfDay(r.renewedAt);
    // When a renewal had to create the membership, there was no earlier term to end.
    if (previousEnd > memberStart) termEnds.push({ date: previousEnd, renewed: true });
    if (renewDay > previousEnd) {
      if (previousEnd >= currentStart) periods.push({ start: currentStart, end: previousEnd });
      currentStart = renewDay;
    }
  }

  const finalEnd = startOfDay(membership.expiryDate);
  if (finalEnd >= currentStart) periods.push({ start: currentStart, end: finalEnd });
  termEnds.push({ date: finalEnd, renewed: false });
  return { periods, termEnds, memberStart };
}

async function loadStudentFacts(): Promise<StudentFact[]> {
  await syncExpiredMemberships();

  const todayStart = startOfDay(new Date());
  const nearExpiryEnd = endOfDay(addDays(todayStart, NEAR_EXPIRY_DAYS));

  const students = await prisma.student.findMany({
    select: {
      id: true,
      name: true,
      phone: true,
      email: true,
      age: true,
      gender: true,
      course: true,
      createdAt: true,
      memberships: {
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          packageId: true,
          customMonths: true,
          startDate: true,
          expiryDate: true,
          status: true,
          package: { select: { name: true, isCustom: true } },
        },
      },
      renewalHistories: {
        orderBy: { renewedAt: "asc" },
        select: { membershipId: true, previousExpiry: true, renewedAt: true },
      },
      transactions: { select: { amount: true, transactionDate: true } },
      fees: {
        select: {
          membershipId: true,
          type: true,
          totalAmount: true,
          billingDate: true,
          payments: { select: { amount: true, transactionDate: true } },
        },
      },
    },
    orderBy: { name: "asc" },
  });

  return students.map((s) => {
    const periods: Period[] = [];
    const termEnds: TermEnd[] = [];
    let firstStart: Date | null = null;
    for (const m of s.memberships) {
      const admissionDate = s.fees
        .filter((f) => f.membershipId === m.id && f.type === TransactionType.new)
        .reduce<Date | null>((min, f) => (!min || f.billingDate < min ? f.billingDate : min), null);
      const built = buildPeriods(
        m,
        s.renewalHistories.filter((r) => r.membershipId === m.id),
        admissionDate
      );
      periods.push(...built.periods);
      termEnds.push(...built.termEnds);
      if (!firstStart || built.memberStart < firstStart) firstStart = built.memberStart;
    }

    const latest = s.memberships.at(-1);

    let status: StudentStatus = "no_plan";
    if (latest && latest.status !== MembershipStatus.cancelled) {
      if (latest.expiryDate < todayStart) status = "expired";
      else if (latest.expiryDate <= nearExpiryEnd) status = "near_expiry";
      else status = "active";
    }

    return {
      id: s.id,
      name: s.name,
      phone: s.phone,
      email: s.email,
      age: s.age,
      ageGroup: ageGroupOf(s.age),
      gender: s.gender,
      course: s.course,
      joinedDate: startOfDay(firstStart ?? s.createdAt),
      membershipId: latest?.id ?? null,
      packageId: latest?.packageId ?? null,
      packageName: latest
        ? latest.package.isCustom && latest.customMonths
          ? `Custom (${latest.customMonths} mo)`
          : latest.package.name
        : null,
      packageBaseName: latest?.package.name ?? null,
      expiryDate: latest?.expiryDate ?? null,
      status,
      daysToExpiry: latest
        ? Math.round((startOfDay(latest.expiryDate).getTime() - todayStart.getTime()) / DAY_MS)
        : null,
      periods,
      termEnds,
      renewals: s.renewalHistories.map((r) => r.renewedAt),
      payments: s.transactions.map((t) => ({ amount: Number(t.amount), date: t.transactionDate })),
      fees: s.fees.map((f) => ({ total: Number(f.totalAmount), billingDate: f.billingDate })),
      outstanding: sumMoney(s.fees.map((f) => summarizeFee(f).remaining)),
    };
  });
}

// ---------------------------------------------------------------------------
// Students Data: month-wise register
// ---------------------------------------------------------------------------

export interface MonthStudentRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  age: number;
  gender: string | null;
  course: string | null;
  membershipId: string | null;
  packageId: string | null;
  packageName: string | null;
  joinedDate: string;
  expiryDate: string | null;
  status: StudentStatus;
  daysToExpiry: number | null;
  /** Held an active plan at some point during the month. */
  isMember: boolean;
  /** Admission (first plan start) fell in the month. */
  isNew: boolean;
  renewedOn: string | null;
  /** A plan term ended (or ends) during the month. */
  planEndsOn: string | null;
  /** renewed = already renewed; due = ends today or later; lapsed = ended without renewal. */
  planEndState: "renewed" | "due" | "lapsed" | null;
  paidInMonth: number;
  outstanding: number;
}

export interface StudentsMonthSummary {
  members: number;
  newAdmissions: number;
  renewals: number;
  plansEnding: number;
  plansEndingRenewed: number;
  plansEndingDue: number;
  plansEndingLapsed: number;
  collected: number;
  payers: number;
  totalStudents: number;
  activeNow: number;
  pendingDues: number;
  studentsWithDues: number;
}

export interface StudentsMonthData {
  month: string;
  rows: MonthStudentRow[];
  summary: StudentsMonthSummary;
}

export async function getStudentsMonthData(month: string): Promise<StudentsMonthData> {
  const facts = await loadStudentFacts();
  const { from, to } = monthRange(month);
  const todayStart = startOfDay(new Date());

  const rows: MonthStudentRow[] = [];
  const summary: StudentsMonthSummary = {
    members: 0,
    newAdmissions: 0,
    renewals: 0,
    plansEnding: 0,
    plansEndingRenewed: 0,
    plansEndingDue: 0,
    plansEndingLapsed: 0,
    collected: 0,
    payers: 0,
    totalStudents: facts.length,
    activeNow: 0,
    pendingDues: 0,
    studentsWithDues: 0,
  };

  for (const f of facts) {
    if (f.status === "active" || f.status === "near_expiry") summary.activeNow += 1;
    if (f.outstanding > 0) {
      summary.studentsWithDues += 1;
      summary.pendingDues = roundMoney(summary.pendingDues + f.outstanding);
    }

    const isMember = f.periods.some((p) => overlaps(p, from, to));
    const isNew = within(f.joinedDate, from, to);
    const renewedOn = f.renewals.filter((d) => within(d, from, to)).at(-1) ?? null;
    const endsInMonth = f.termEnds
      .filter((t) => within(t.date, from, to))
      .sort((a, b) => a.date.getTime() - b.date.getTime());
    // Prefer the term that was not renewed (the one that needs attention).
    const planEnd = endsInMonth.find((t) => !t.renewed) ?? endsInMonth.at(-1) ?? null;
    const paidInMonth = sumMoney(f.payments.filter((p) => within(p.date, from, to)).map((p) => p.amount));

    if (!isMember && !isNew && !renewedOn && !planEnd && paidInMonth <= 0) continue;

    const planEndState = !planEnd
      ? null
      : planEnd.renewed
        ? "renewed"
        : planEnd.date >= todayStart
          ? "due"
          : "lapsed";

    if (isMember) summary.members += 1;
    if (isNew) summary.newAdmissions += 1;
    if (renewedOn) summary.renewals += 1;
    if (planEndState) summary.plansEnding += 1;
    if (planEndState === "renewed") summary.plansEndingRenewed += 1;
    if (planEndState === "due") summary.plansEndingDue += 1;
    if (planEndState === "lapsed") summary.plansEndingLapsed += 1;
    if (paidInMonth > 0) {
      summary.payers += 1;
      summary.collected = roundMoney(summary.collected + paidInMonth);
    }

    rows.push({
      id: f.id,
      name: f.name,
      phone: f.phone,
      email: f.email,
      age: f.age,
      gender: f.gender,
      course: f.course,
      membershipId: f.membershipId,
      packageId: f.packageId,
      packageName: f.packageName,
      joinedDate: f.joinedDate.toISOString(),
      expiryDate: f.expiryDate?.toISOString() ?? null,
      status: f.status,
      daysToExpiry: f.daysToExpiry,
      isMember,
      isNew,
      renewedOn: renewedOn?.toISOString() ?? null,
      planEndsOn: planEnd?.date.toISOString() ?? null,
      planEndState,
      paidInMonth,
      outstanding: f.outstanding,
    });
  }

  return { month, rows, summary };
}

// ---------------------------------------------------------------------------
// Students Analytics
// ---------------------------------------------------------------------------

export interface StudentAnalyticsFilters {
  /** null = all time */
  year: number | null;
  /** 1-12; null = whole year (always null for all time) */
  month: number | null;
  course: string;
  gender: string;
  ageGroup: string;
  packageId: string;
  status: string;
  payment: string;
}

export interface AnalyticsBreakdownItem {
  key: string;
  label: string;
  count: number;
  collected: number;
}

export interface AnalyticsStudentRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  age: number;
  ageGroup: AgeGroupValue;
  gender: string | null;
  course: string | null;
  packageId: string | null;
  packageName: string | null;
  joinedDate: string;
  expiryDate: string | null;
  status: StudentStatus;
  daysToExpiry: number | null;
  renewalsInPeriod: number;
  paidInPeriod: number;
  outstanding: number;
}

export interface StudentAnalyticsData {
  filters: StudentAnalyticsFilters;
  periodLabel: string;
  availableYears: number[];
  totalStudents: number;
  kpis: {
    students: number;
    newAdmissions: number;
    renewals: number;
    collected: number;
    pendingDues: number;
    studentsWithDues: number;
    plansBilled: number;
    avgFee: number | null;
    activeNow: number;
  };
  trend: { month: string; label: string; admissions: number; renewals: number }[];
  breakdowns: {
    course: AnalyticsBreakdownItem[];
    gender: AnalyticsBreakdownItem[];
    ageGroup: AnalyticsBreakdownItem[];
    package: AnalyticsBreakdownItem[];
    status: AnalyticsBreakdownItem[];
  };
  rows: AnalyticsStudentRow[];
}

const STATUS_VALUES = STUDENT_STATUS_OPTIONS.map((s) => s.value) as string[];
const AGE_GROUP_VALUES = AGE_GROUPS.map((g) => g.value) as string[];

/** Reads filters from query params; anything unknown falls back to "all". */
export function parseAnalyticsFilters(
  params: URLSearchParams,
  defaults: { year: number | null } = { year: new Date().getFullYear() }
): StudentAnalyticsFilters {
  const pick = (key: string, allowed: string[]) => {
    const v = params.get(key);
    return v && allowed.includes(v) ? v : "all";
  };

  const rawYear = params.get("year");
  let year = defaults.year;
  if (rawYear === "all") year = null;
  else if (rawYear && /^\d{4}$/.test(rawYear)) {
    const y = Number(rawYear);
    if (y >= 2000 && y <= 2100) year = y;
  }

  const rawMonth = Number(params.get("month"));
  const month = year !== null && Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12 ? rawMonth : null;

  const rawPackage = params.get("packageId")?.trim();
  return {
    year,
    month,
    course: pick("course", [...COURSE_VALUES, "none"]),
    gender: pick("gender", [...GENDER_VALUES, "none"]),
    ageGroup: pick("ageGroup", AGE_GROUP_VALUES),
    packageId: rawPackage && rawPackage.length <= 64 ? rawPackage : "all",
    status: pick("status", STATUS_VALUES),
    payment: pick("payment", ["paid", "dues"]),
  };
}

function breakdown(
  population: { key: string; collected: number }[],
  categories: { key: string; label: string }[],
  options: { sortByCount: boolean; keepEmpty: boolean }
): AnalyticsBreakdownItem[] {
  const items = categories.map((c) => {
    const members = population.filter((p) => p.key === c.key);
    return {
      key: c.key,
      label: c.label,
      count: members.length,
      collected: sumMoney(members.map((m) => m.collected)),
    };
  });
  const kept = options.keepEmpty ? items : items.filter((i) => i.count > 0);
  return options.sortByCount ? kept.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)) : kept;
}

export async function getStudentAnalytics(filters: StudentAnalyticsFilters): Promise<StudentAnalyticsData> {
  const facts = await loadStudentFacts();
  const now = new Date();

  const range =
    filters.year === null
      ? null
      : filters.month
        ? monthRange(`${filters.year}-${String(filters.month).padStart(2, "0")}`)
        : { from: startOfYear(new Date(filters.year, 0, 1)), to: endOfYear(new Date(filters.year, 0, 1)) };
  const inRange = (d: Date) => (range ? within(d, range.from, range.to) : true);

  const matchesAttributes = (f: StudentFact) =>
    (filters.course === "all" || (filters.course === "none" ? !f.course : f.course === filters.course)) &&
    (filters.gender === "all" || (filters.gender === "none" ? !f.gender : f.gender === filters.gender)) &&
    (filters.ageGroup === "all" || f.ageGroup === filters.ageGroup) &&
    (filters.packageId === "all" || f.packageId === filters.packageId) &&
    (filters.status === "all" || f.status === filters.status) &&
    (filters.payment === "all" || (filters.payment === "dues" ? f.outstanding > 0 : f.outstanding <= 0));

  // "Students in the period" = had an active plan, joined, renewed or paid during it.
  const activeInRange = (f: StudentFact) =>
    !range ||
    f.periods.some((p) => overlaps(p, range.from, range.to)) ||
    within(f.joinedDate, range.from, range.to) ||
    f.renewals.some((d) => within(d, range.from, range.to)) ||
    f.payments.some((p) => within(p.date, range.from, range.to));

  const attributeMatches = facts.filter(matchesAttributes);
  const population = attributeMatches.filter(activeInRange);

  const rows: AnalyticsStudentRow[] = population.map((f) => ({
    id: f.id,
    name: f.name,
    phone: f.phone,
    email: f.email,
    age: f.age,
    ageGroup: f.ageGroup,
    gender: f.gender,
    course: f.course,
    packageId: f.packageId,
    packageName: f.packageName,
    joinedDate: f.joinedDate.toISOString(),
    expiryDate: f.expiryDate?.toISOString() ?? null,
    status: f.status,
    daysToExpiry: f.daysToExpiry,
    renewalsInPeriod: f.renewals.filter(inRange).length,
    paidInPeriod: sumMoney(f.payments.filter((p) => inRange(p.date)).map((p) => p.amount)),
    outstanding: f.outstanding,
  }));

  const feesInRange = population.flatMap((f) => f.fees.filter((fee) => inRange(fee.billingDate)));
  const billedTotal = sumMoney(feesInRange.map((fee) => fee.total));

  const kpis = {
    students: population.length,
    newAdmissions: population.filter((f) => inRange(f.joinedDate)).length,
    renewals: rows.reduce((sum, r) => sum + r.renewalsInPeriod, 0),
    collected: sumMoney(rows.map((r) => r.paidInPeriod)),
    pendingDues: sumMoney(population.map((f) => f.outstanding)),
    studentsWithDues: population.filter((f) => f.outstanding > 0).length,
    plansBilled: feesInRange.length,
    avgFee: feesInRange.length ? roundMoney(billedTotal / feesInRange.length) : null,
    activeNow: population.filter((f) => f.status === "active" || f.status === "near_expiry").length,
  };

  // 12-month trend: the selected year, or the last 12 months for "all time".
  const trendMonths =
    filters.year !== null
      ? Array.from({ length: 12 }, (_, i) => `${filters.year}-${String(i + 1).padStart(2, "0")}`)
      : Array.from({ length: 12 }, (_, i) => monthKey(subMonths(startOfMonth(now), 11 - i)));
  const trend = trendMonths.map((m) => {
    const { from, to } = monthRange(m);
    return {
      month: m,
      label: format(parseMonthKey(m), filters.year !== null ? "MMM" : "MMM yy"),
      admissions: attributeMatches.filter((f) => within(f.joinedDate, from, to)).length,
      renewals: attributeMatches.reduce(
        (sum, f) => sum + f.renewals.filter((d) => within(d, from, to)).length,
        0
      ),
    };
  });

  const collectedById = new Map(rows.map((r) => [r.id, r.paidInPeriod]));
  const keyed = (keyOf: (f: StudentFact) => string) =>
    population.map((f) => ({ key: keyOf(f), collected: collectedById.get(f.id) ?? 0 }));

  const packageCategories = Array.from(
    new Map(
      population.map((f) => [f.packageId ?? "__none", f.packageBaseName ?? "No plan"] as const)
    ).entries()
  ).map(([key, label]) => ({ key, label }));

  const breakdowns = {
    course: breakdown(
      keyed((f) => f.course ?? "none"),
      [...COURSE_OPTIONS.map((c) => ({ key: c.value as string, label: c.label as string })), { key: "none", label: "Not set" }],
      { sortByCount: true, keepEmpty: false }
    ),
    gender: breakdown(
      keyed((f) => f.gender ?? "none"),
      [...GENDER_OPTIONS.map((g) => ({ key: g.value as string, label: g.label as string })), { key: "none", label: "Not set" }],
      { sortByCount: true, keepEmpty: false }
    ),
    ageGroup: breakdown(
      keyed((f) => f.ageGroup),
      AGE_GROUPS.map((g) => ({ key: g.value as string, label: g.label as string })),
      { sortByCount: false, keepEmpty: true }
    ),
    package: breakdown(
      keyed((f) => f.packageId ?? "__none"),
      packageCategories,
      { sortByCount: true, keepEmpty: false }
    ),
    status: breakdown(
      keyed((f) => f.status),
      STUDENT_STATUS_OPTIONS.map((s) => ({ key: s.value as string, label: s.label as string })),
      { sortByCount: false, keepEmpty: true }
    ),
  };

  const years = new Set<number>([now.getFullYear()]);
  for (const f of facts) {
    years.add(f.joinedDate.getFullYear());
    for (const p of f.payments) years.add(p.date.getFullYear());
  }

  return {
    filters,
    periodLabel:
      filters.year === null
        ? "All time"
        : filters.month
          ? format(new Date(filters.year, filters.month - 1, 1), "MMMM yyyy")
          : String(filters.year),
    availableYears: Array.from(years).sort((a, b) => b - a),
    totalStudents: facts.length,
    kpis,
    trend,
    breakdowns,
    rows,
  };
}
