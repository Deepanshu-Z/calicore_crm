import {
  endOfMonth,
  endOfYear,
  format,
  parse,
  startOfMonth,
  startOfYear,
} from "date-fns";
import { ExpenseStatus, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { deriveFeeStatus, roundMoney, type FeeStatus } from "@/lib/constants";
import { summarizeFee } from "@/lib/fees";
import { decryptField, encryptField, lastFour } from "@/lib/crypto";
import type { BankDetails } from "@/lib/validations";

// ---------------------------------------------------------------------------
// Month helpers ("YYYY-MM" keys, in the server's local time zone like the rest of the app)
// ---------------------------------------------------------------------------

export function monthKey(date: Date): string {
  return format(date, "yyyy-MM");
}

export function currentMonthKey(): string {
  return monthKey(new Date());
}

export function parseMonthKey(month: string): Date {
  return parse(`${month}-01`, "yyyy-MM-dd", new Date());
}

export function monthRange(month: string) {
  const start = parseMonthKey(month);
  return { from: startOfMonth(start), to: endOfMonth(start) };
}

export function isValidMonthKey(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-(0[1-9]|1[0-2])$/.test(value));
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export interface ExpenseRow {
  id: string;
  name: string;
  category: string;
  amount: number;
  expenseDate: string;
  status: ExpenseStatus;
  paymentMode: string | null;
  description: string | null;
  createdByName: string;
}

export async function getExpenses(params: { month: string; category?: string; status?: string }) {
  const { from, to } = monthRange(params.month);
  const where: Prisma.ExpenseWhereInput = { expenseDate: { gte: from, lte: to } };
  if (params.category && params.category !== "all") where.category = params.category;
  if (params.status === "paid" || params.status === "unpaid") where.status = params.status;

  const expenses = await prisma.expense.findMany({
    where,
    orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
    include: { creator: { select: { name: true } } },
  });

  const rows: ExpenseRow[] = expenses.map((e) => ({
    id: e.id,
    name: e.name,
    category: e.category,
    amount: Number(e.amount),
    expenseDate: e.expenseDate.toISOString(),
    status: e.status,
    paymentMode: e.paymentMode,
    description: e.description,
    createdByName: e.creator.name,
  }));

  const byCategoryMap = new Map<string, number>();
  let totalPaid = 0;
  let totalUnpaid = 0;
  for (const r of rows) {
    if (r.status === "paid") totalPaid += r.amount;
    else totalUnpaid += r.amount;
    byCategoryMap.set(r.category, (byCategoryMap.get(r.category) ?? 0) + r.amount);
  }

  return {
    month: params.month,
    rows,
    summary: {
      totalPaid: roundMoney(totalPaid),
      totalUnpaid: roundMoney(totalUnpaid),
      total: roundMoney(totalPaid + totalUnpaid),
      count: rows.length,
      byCategory: Array.from(byCategoryMap.entries())
        .map(([category, amount]) => ({ category, amount: roundMoney(amount) }))
        .sort((a, b) => b.amount - a.amount),
    },
  };
}

export async function getExpenseCategories(): Promise<string[]> {
  const used = await prisma.expense.findMany({
    distinct: ["category"],
    select: { category: true },
    orderBy: { category: "asc" },
  });
  return used.map((u) => u.category);
}

// ---------------------------------------------------------------------------
// Staff
// ---------------------------------------------------------------------------

export interface EmployeeRow {
  id: string;
  name: string;
  age: number;
  phone: string | null;
  designation: string | null;
  dateOfJoining: string;
  monthlySalary: number;
  isActive: boolean;
  aadhaarMasked: string | null;
  bankMasked: string | null;
  hasAadhaar: boolean;
  hasBankDetails: boolean;
}

export async function getEmployees(): Promise<EmployeeRow[]> {
  const employees = await prisma.employee.findMany({
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
  });
  return employees.map((e) => ({
    id: e.id,
    name: e.name,
    age: e.age,
    phone: e.phone,
    designation: e.designation,
    dateOfJoining: e.dateOfJoining.toISOString(),
    monthlySalary: Number(e.monthlySalary),
    isActive: e.isActive,
    aadhaarMasked: e.aadhaarLast4 ? `XXXX XXXX ${e.aadhaarLast4}` : null,
    bankMasked: e.bankAccountLast4 ? `A/c ••••${e.bankAccountLast4}` : null,
    hasAadhaar: Boolean(e.aadhaarEncrypted),
    hasBankDetails: Boolean(e.bankDetailsEncrypted),
  }));
}

/**
 * Encrypts Aadhaar / bank details for storage.
 * undefined leaves the stored value unchanged, null clears it.
 */
export function buildSensitiveEmployeeData(input: {
  aadhaar?: string | null;
  bankDetails?: BankDetails | null;
}) {
  const data: {
    aadhaarEncrypted?: string | null;
    aadhaarLast4?: string | null;
    bankDetailsEncrypted?: string | null;
    bankAccountLast4?: string | null;
  } = {};
  if (input.aadhaar !== undefined) {
    data.aadhaarEncrypted = input.aadhaar ? encryptField(input.aadhaar) : null;
    data.aadhaarLast4 = input.aadhaar ? lastFour(input.aadhaar) : null;
  }
  if (input.bankDetails !== undefined) {
    data.bankDetailsEncrypted = input.bankDetails
      ? encryptField(JSON.stringify(input.bankDetails))
      : null;
    data.bankAccountLast4 = input.bankDetails ? lastFour(input.bankDetails.accountNumber) : null;
  }
  return data;
}

/** Decrypts Aadhaar and bank details. Callers must enforce admin-only access. */
export async function getEmployeeSensitive(id: string) {
  const e = await prisma.employee.findUnique({
    where: { id },
    select: { aadhaarEncrypted: true, bankDetailsEncrypted: true },
  });
  if (!e) return null;
  const aadhaarRaw = e.aadhaarEncrypted ? decryptField(e.aadhaarEncrypted) : null;
  return {
    aadhaar: aadhaarRaw ? aadhaarRaw.replace(/(\d{4})(?=\d)/g, "$1 ") : null,
    bankDetails: e.bankDetailsEncrypted
      ? (JSON.parse(decryptField(e.bankDetailsEncrypted)) as BankDetails)
      : null,
  };
}

// ---------------------------------------------------------------------------
// Payroll
// ---------------------------------------------------------------------------

/**
 * Creates the month's salary rows for active employees who had joined by the end of that month.
 * Existing rows are left untouched, so this is safe to call repeatedly.
 */
export async function ensurePayrollForMonth(month: string): Promise<number> {
  const { to } = monthRange(month);
  const employees = await prisma.employee.findMany({
    where: {
      isActive: true,
      dateOfJoining: { lte: to },
      salaryRecords: { none: { month } },
    },
    select: { id: true, monthlySalary: true },
  });
  if (employees.length === 0) return 0;
  const created = await prisma.salaryRecord.createMany({
    data: employees.map((e) => ({
      employeeId: e.id,
      month,
      totalSalary: e.monthlySalary,
    })),
    skipDuplicates: true,
  });
  return created.count;
}

export interface SalaryRow {
  id: string;
  employeeId: string;
  employeeName: string;
  designation: string | null;
  employeeActive: boolean;
  month: string;
  totalSalary: number;
  paid: number;
  remaining: number;
  isPaid: boolean;
  status: FeeStatus;
  lastPaymentDate: string | null;
  leavesTaken: number;
  notes: string | null;
  payments: {
    id: string;
    amount: number;
    paymentDate: string;
    paymentMode: string;
    note: string | null;
  }[];
}

function summarizeSalary(record: {
  totalSalary: Prisma.Decimal;
  payments: { amount: Prisma.Decimal; paymentDate: Date }[];
}) {
  const total = roundMoney(Number(record.totalSalary));
  const paid = roundMoney(record.payments.reduce((s, p) => s + Number(p.amount), 0));
  const remaining = roundMoney(Math.max(0, total - paid));
  const status = deriveFeeStatus(total, paid);
  const last = record.payments.reduce<Date | null>(
    (latest, p) => (!latest || p.paymentDate > latest ? p.paymentDate : latest),
    null
  );
  return { total, paid, remaining, status, isPaid: status === "paid", lastPaymentDate: last };
}

export async function getSalarySheet(month: string) {
  const records = await prisma.salaryRecord.findMany({
    where: { month },
    include: {
      employee: { select: { name: true, designation: true, isActive: true } },
      payments: { orderBy: { paymentDate: "desc" } },
    },
    orderBy: { employee: { name: "asc" } },
  });

  const rows: SalaryRow[] = records.map((r) => {
    const s = summarizeSalary(r);
    return {
      id: r.id,
      employeeId: r.employeeId,
      employeeName: r.employee.name,
      designation: r.employee.designation,
      employeeActive: r.employee.isActive,
      month: r.month,
      totalSalary: s.total,
      paid: s.paid,
      remaining: s.remaining,
      isPaid: s.isPaid,
      status: s.status,
      lastPaymentDate: s.lastPaymentDate?.toISOString() ?? null,
      leavesTaken: r.leavesTaken,
      notes: r.notes,
      payments: r.payments.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        paymentDate: p.paymentDate.toISOString(),
        paymentMode: p.paymentMode,
        note: p.note,
      })),
    };
  });

  return {
    month,
    rows,
    summary: {
      totalPayroll: roundMoney(rows.reduce((s, r) => s + r.totalSalary, 0)),
      totalPaid: roundMoney(rows.reduce((s, r) => s + r.paid, 0)),
      totalPending: roundMoney(rows.reduce((s, r) => s + r.remaining, 0)),
      paidCount: rows.filter((r) => r.isPaid).length,
      pendingCount: rows.filter((r) => !r.isPaid).length,
      totalLeaves: rows.reduce((s, r) => s + r.leavesTaken, 0),
    },
  };
}

/** Salary rows across all months for one employee (history view). */
export async function getEmployeeSalaryHistory(employeeId: string) {
  const records = await prisma.salaryRecord.findMany({
    where: { employeeId },
    include: { payments: true },
    orderBy: { month: "desc" },
  });
  return records.map((r) => {
    const s = summarizeSalary(r);
    return {
      id: r.id,
      month: r.month,
      totalSalary: s.total,
      paid: s.paid,
      remaining: s.remaining,
      isPaid: s.isPaid,
      lastPaymentDate: s.lastPaymentDate?.toISOString() ?? null,
      leavesTaken: r.leavesTaken,
    };
  });
}

// ---------------------------------------------------------------------------
// Profit & Loss
// ---------------------------------------------------------------------------

export interface PnlMonth {
  month: string;
  label: string;
  /** Student payments actually received in this month (by payment date). */
  revenueReceived: number;
  /** Fees raised (enrollments/renewals) in this month. */
  feesBilled: number;
  /** Unpaid balance remaining today on fees raised in this month. */
  studentPending: number;
  expensesPaid: number;
  expensesUnpaid: number;
  /** Payroll for this month = salaryPaid + salaryPending. */
  payroll: number;
  salaryPaid: number;
  salaryPending: number;
  /** Actual cash result: revenueReceived − expensesPaid − salaryPaid. */
  netProfit: number;
  /** If every pending amount were settled: (received + pending) − all expenses − full payroll. */
  projectedNet: number;
}

function emptyMonth(month: string): PnlMonth {
  return {
    month,
    label: format(parseMonthKey(month), "MMM yyyy"),
    revenueReceived: 0,
    feesBilled: 0,
    studentPending: 0,
    expensesPaid: 0,
    expensesUnpaid: 0,
    payroll: 0,
    salaryPaid: 0,
    salaryPending: 0,
    netProfit: 0,
    projectedNet: 0,
  };
}

function finalizeMonth(m: PnlMonth): PnlMonth {
  const r = {
    ...m,
    revenueReceived: roundMoney(m.revenueReceived),
    feesBilled: roundMoney(m.feesBilled),
    studentPending: roundMoney(m.studentPending),
    expensesPaid: roundMoney(m.expensesPaid),
    expensesUnpaid: roundMoney(m.expensesUnpaid),
    payroll: roundMoney(m.payroll),
    salaryPaid: roundMoney(m.salaryPaid),
    salaryPending: roundMoney(m.salaryPending),
  };
  r.netProfit = roundMoney(r.revenueReceived - r.expensesPaid - r.salaryPaid);
  r.projectedNet = roundMoney(
    r.revenueReceived + r.studentPending - (r.expensesPaid + r.expensesUnpaid) - r.payroll
  );
  return r;
}

export async function getProfitLossYear(year: number) {
  const from = startOfYear(new Date(year, 0, 1));
  const to = endOfYear(from);
  const yearPrefix = `${year}-`;

  const [transactions, fees, expenses, salaryRecords, allOpenFees] = await Promise.all([
    prisma.transaction.findMany({
      where: { transactionDate: { gte: from, lte: to } },
      select: { amount: true, transactionDate: true },
    }),
    prisma.studentFee.findMany({
      where: { billingDate: { gte: from, lte: to } },
      select: {
        totalAmount: true,
        billingDate: true,
        payments: { select: { amount: true, transactionDate: true } },
      },
    }),
    prisma.expense.findMany({
      where: { expenseDate: { gte: from, lte: to } },
      select: { amount: true, expenseDate: true, status: true },
    }),
    prisma.salaryRecord.findMany({
      where: { month: { startsWith: yearPrefix } },
      select: {
        month: true,
        totalSalary: true,
        payments: { select: { amount: true, paymentDate: true } },
      },
    }),
    prisma.studentFee.findMany({
      select: {
        totalAmount: true,
        payments: { select: { amount: true, transactionDate: true } },
      },
    }),
  ]);

  const months = new Map<string, PnlMonth>();
  for (let i = 0; i < 12; i += 1) {
    const key = `${year}-${String(i + 1).padStart(2, "0")}`;
    months.set(key, emptyMonth(key));
  }

  for (const t of transactions) {
    const m = months.get(monthKey(t.transactionDate));
    if (m) m.revenueReceived += Number(t.amount);
  }
  for (const f of fees) {
    const m = months.get(monthKey(f.billingDate));
    if (!m) continue;
    const s = summarizeFee(f);
    m.feesBilled += s.total;
    m.studentPending += s.remaining;
  }
  for (const e of expenses) {
    const m = months.get(monthKey(e.expenseDate));
    if (!m) continue;
    if (e.status === ExpenseStatus.paid) m.expensesPaid += Number(e.amount);
    else m.expensesUnpaid += Number(e.amount);
  }
  for (const r of salaryRecords) {
    const m = months.get(r.month);
    if (!m) continue;
    const s = summarizeSalary(r);
    m.payroll += s.total;
    m.salaryPaid += s.paid;
    m.salaryPending += s.remaining;
  }

  const monthly = Array.from(months.values()).map(finalizeMonth);
  const totals = finalizeMonth(
    monthly.reduce<PnlMonth>(
      (acc, m) => ({
        ...acc,
        revenueReceived: acc.revenueReceived + m.revenueReceived,
        feesBilled: acc.feesBilled + m.feesBilled,
        studentPending: acc.studentPending + m.studentPending,
        expensesPaid: acc.expensesPaid + m.expensesPaid,
        expensesUnpaid: acc.expensesUnpaid + m.expensesUnpaid,
        payroll: acc.payroll + m.payroll,
        salaryPaid: acc.salaryPaid + m.salaryPaid,
        salaryPending: acc.salaryPending + m.salaryPending,
      }),
      { ...emptyMonth(`${year}-01`), month: String(year), label: String(year) }
    )
  );

  const totalOutstandingAllTime = roundMoney(
    allOpenFees.reduce((s, f) => s + summarizeFee(f).remaining, 0)
  );

  return { year, monthly, totals, totalOutstandingAllTime };
}
