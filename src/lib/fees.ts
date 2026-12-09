import { startOfDay } from "date-fns";
import { Prisma, type PaymentMethod, TransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  courseLabel,
  deriveFeeStatus,
  roundMoney,
  type FeeStatus,
} from "@/lib/constants";

type Tx = Prisma.TransactionClient;

export interface FeeSummary {
  total: number;
  paid: number;
  remaining: number;
  status: FeeStatus;
  lastPaymentDate: string | null;
}

export function summarizeFee(fee: {
  totalAmount: Prisma.Decimal | number;
  payments: { amount: Prisma.Decimal | number; transactionDate: Date }[];
}): FeeSummary {
  const total = roundMoney(Number(fee.totalAmount));
  const paid = roundMoney(fee.payments.reduce((sum, p) => sum + Number(p.amount), 0));
  const remaining = roundMoney(Math.max(0, total - paid));
  const last = fee.payments.reduce<Date | null>(
    (latest, p) => (!latest || p.transactionDate > latest ? p.transactionDate : latest),
    null
  );
  return {
    total,
    paid,
    remaining,
    status: deriveFeeStatus(total, paid),
    lastPaymentDate: last ? last.toISOString() : null,
  };
}

export function describeFee(packageName: string, customMonths: number | null, course: string | null) {
  const pkg = customMonths ? `Custom (${customMonths} mo)` : packageName;
  return course ? `${pkg} · ${courseLabel(course)}` : pkg;
}

/**
 * Raises a fee for an enrollment/renewal and records the amount collected now (if any).
 * Must run inside the caller's DB transaction so the membership, fee and payment stay consistent.
 */
export async function createFeeWithPayment(
  tx: Tx,
  input: {
    studentId: string;
    membershipId: string;
    packageId: string;
    type: TransactionType;
    description: string;
    totalFee: number;
    amountPaid: number;
    paymentMethod: PaymentMethod;
    billingDate: Date;
    dueDate?: string;
    createdBy: string;
  }
) {
  const billingDate = startOfDay(input.billingDate);
  const dueDate = input.dueDate ? startOfDay(new Date(input.dueDate)) : billingDate;

  const fee = await tx.studentFee.create({
    data: {
      studentId: input.studentId,
      membershipId: input.membershipId,
      packageId: input.packageId,
      type: input.type,
      description: input.description,
      totalAmount: input.totalFee,
      billingDate,
      dueDate,
      createdBy: input.createdBy,
    },
  });

  if (input.amountPaid > 0) {
    await tx.transaction.create({
      data: {
        studentId: input.studentId,
        membershipId: input.membershipId,
        feeId: fee.id,
        amount: input.amountPaid,
        paymentMethod: input.paymentMethod,
        type: input.type,
        createdBy: input.createdBy,
        transactionDate: new Date(),
      },
    });
  }

  return fee;
}

/** Outstanding balance per student across all of their fees. */
export async function getOutstandingByStudent(studentIds?: string[]) {
  const fees = await prisma.studentFee.findMany({
    where: studentIds ? { studentId: { in: studentIds } } : undefined,
    select: {
      studentId: true,
      totalAmount: true,
      payments: { select: { amount: true, transactionDate: true } },
    },
  });
  const map = new Map<string, number>();
  for (const fee of fees) {
    const { remaining } = summarizeFee(fee);
    if (remaining > 0) {
      map.set(fee.studentId, roundMoney((map.get(fee.studentId) ?? 0) + remaining));
    }
  }
  return map;
}

export interface PendingPaymentRow {
  feeId: string;
  studentId: string;
  studentName: string;
  phone: string;
  course: string | null;
  description: string;
  type: TransactionType;
  billingDate: string;
  dueDate: string;
  total: number;
  paid: number;
  remaining: number;
  status: FeeStatus;
  isOverdue: boolean;
  lastPaymentDate: string | null;
}

export type PendingStatusFilter = "outstanding" | "all" | FeeStatus;

export async function getPendingPayments(params: {
  status?: PendingStatusFilter;
  search?: string;
}) {
  const statusFilter = params.status ?? "outstanding";
  const search = params.search?.trim() ?? "";
  const todayStart = startOfDay(new Date());

  const where: Prisma.StudentFeeWhereInput = search
    ? {
        student: {
          OR: [
            { name: { contains: search, mode: "insensitive" } },
            { phone: { contains: search, mode: "insensitive" } },
          ],
        },
      }
    : {};

  const fees = await prisma.studentFee.findMany({
    where,
    orderBy: [{ dueDate: "asc" }, { billingDate: "desc" }],
    include: {
      student: { select: { id: true, name: true, phone: true, course: true } },
      payments: { select: { amount: true, transactionDate: true } },
    },
  });

  const all: PendingPaymentRow[] = fees.map((fee) => {
    const summary = summarizeFee(fee);
    return {
      feeId: fee.id,
      studentId: fee.student.id,
      studentName: fee.student.name,
      phone: fee.student.phone,
      course: fee.student.course,
      description: fee.description,
      type: fee.type,
      billingDate: fee.billingDate.toISOString(),
      dueDate: fee.dueDate.toISOString(),
      total: summary.total,
      paid: summary.paid,
      remaining: summary.remaining,
      status: summary.status,
      isOverdue: summary.remaining > 0 && fee.dueDate < todayStart,
      lastPaymentDate: summary.lastPaymentDate,
    };
  });

  const outstanding = all.filter((r) => r.remaining > 0);
  const summary = {
    totalOutstanding: roundMoney(outstanding.reduce((s, r) => s + r.remaining, 0)),
    overdueAmount: roundMoney(
      outstanding.filter((r) => r.isOverdue).reduce((s, r) => s + r.remaining, 0)
    ),
    studentsWithDues: new Set(outstanding.map((r) => r.studentId)).size,
    pendingCount: all.filter((r) => r.status === "pending").length,
    partialCount: all.filter((r) => r.status === "partially_paid").length,
    paidCount: all.filter((r) => r.status === "paid").length,
  };

  const rows =
    statusFilter === "all"
      ? all
      : statusFilter === "outstanding"
        ? outstanding
        : all.filter((r) => r.status === statusFilter);

  return { rows, summary };
}
