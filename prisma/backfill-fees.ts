/**
 * One-time upgrade step for databases created before fee tracking existed.
 *
 * Every existing payment (Transaction) without a fee gets a matching StudentFee record
 * for the same amount, marked fully paid, so Pending Payments and Profit & Loss include
 * historical data. Safe to run more than once: only unlinked payments are touched.
 *
 *   npm run db:backfill            # apply
 *   npm run db:backfill -- --dry   # preview only
 */
import { PrismaClient, TransactionType } from "@prisma/client";
import { startOfDay } from "date-fns";

const prisma = new PrismaClient();
const DRY_RUN = process.argv.includes("--dry");

const COURSE_LABELS: Record<string, string> = {
  calisthenics: "Calisthenics",
  gymnastics: "Gymnastics",
  mma: "MMA",
  yoga: "Yoga",
};

async function main() {
  const unlinked = await prisma.transaction.findMany({
    where: { feeId: null, type: { not: TransactionType.installment } },
    orderBy: { transactionDate: "asc" },
    include: {
      membership: { include: { package: true } },
      student: { select: { course: true } },
    },
  });

  console.log(`${DRY_RUN ? "[dry run] " : ""}Found ${unlinked.length} payment(s) without a fee record.`);

  let created = 0;
  for (const tx of unlinked) {
    const pkg = tx.membership.package;
    const base = pkg.isCustom && tx.membership.customMonths ? `Custom (${tx.membership.customMonths} mo)` : pkg.name;
    const course = tx.student.course ? COURSE_LABELS[tx.student.course] : null;
    const description = course ? `${base} · ${course}` : base;
    const billingDate = startOfDay(tx.transactionDate);

    if (DRY_RUN) {
      console.log(`  would create fee ₹${Number(tx.amount)} (${description}) dated ${billingDate.toDateString()}`);
      continue;
    }

    await prisma.$transaction(async (db) => {
      const fee = await db.studentFee.create({
        data: {
          studentId: tx.studentId,
          membershipId: tx.membershipId,
          packageId: pkg.id,
          type: tx.type,
          description,
          totalAmount: tx.amount,
          billingDate,
          dueDate: billingDate,
          createdBy: tx.createdBy,
        },
      });
      await db.transaction.update({ where: { id: tx.id }, data: { feeId: fee.id } });
    });
    created += 1;
  }

  if (!DRY_RUN) console.log(`Created ${created} fee record(s). Existing payments are now marked as fully paid.`);
}

main()
  .catch((err) => {
    console.error("Backfill failed:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
