import {
  PrismaClient,
  Course,
  ExpenseStatus,
  Gender,
  MembershipStatus,
  PaymentMethod,
  TransactionType,
  UserRole,
} from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, addMonths, format, setDate, startOfDay, startOfMonth, subDays, subMonths } from "date-fns";
import { encryptField, isEncryptionConfigured, lastFour } from "../src/lib/crypto";

const prisma = new PrismaClient();

const COURSE_LABELS: Record<Course, string> = {
  calisthenics: "Calisthenics",
  gymnastics: "Gymnastics",
  mma: "MMA",
  yoga: "Yoga",
};
const COURSES: Course[] = [Course.calisthenics, Course.gymnastics, Course.mma, Course.yoga];

/** Fraction of the fee these demo students have paid so far (everyone else paid in full). */
const PARTIALLY_PAID: Record<string, number> = {
  "Zara Patel": 0.5,
  "Ethan Morales": 0,
  "Devon Brooks": 0.75,
  "Julian Mercer": 0.6,
  "Nadia Kowalski": 0.5,
};

/** Creates a fee and, if anything was paid, the payment linked to it. */
async function createFee(input: {
  studentId: string;
  membershipId: string;
  packageId: string;
  type: TransactionType;
  description: string;
  total: number;
  paid: number;
  date: Date;
  dueDate: Date;
  method: PaymentMethod;
  createdBy: string;
}) {
  const fee = await prisma.studentFee.create({
    data: {
      studentId: input.studentId,
      membershipId: input.membershipId,
      packageId: input.packageId,
      type: input.type,
      description: input.description,
      totalAmount: input.total,
      billingDate: startOfDay(input.date),
      dueDate: startOfDay(input.dueDate),
      createdBy: input.createdBy,
    },
  });
  if (input.paid > 0) {
    await prisma.transaction.create({
      data: {
        studentId: input.studentId,
        membershipId: input.membershipId,
        feeId: fee.id,
        amount: input.paid,
        paymentMethod: input.method,
        type: input.type,
        createdBy: input.createdBy,
        transactionDate: input.date,
      },
    });
  }
}

async function main() {
  console.log("Seeding Calicore Gym CRM database...");

  const today = startOfDay(new Date());

  // 1. Seed Users (Admin & Staff)
  const adminPasswordHash = await bcrypt.hash("admin123", 10);
  const staffPasswordHash = await bcrypt.hash("staff123", 10);

  const admin = await prisma.user.upsert({
    where: { email: "admin@calicore.gym" },
    update: {},
    create: {
      name: "Marcus Vance",
      email: "admin@calicore.gym",
      role: UserRole.admin,
      passwordHash: adminPasswordHash,
    },
  });

  const staff = await prisma.user.upsert({
    where: { email: "staff@calicore.gym" },
    update: {},
    create: {
      name: "Elena Rostova",
      email: "staff@calicore.gym",
      role: UserRole.staff,
      passwordHash: staffPasswordHash,
    },
  });

  // 2. Seed Packages (INR)
  const packageDefs = [
    { name: "1 Month", durationMonths: 1, defaultPrice: 1500.0, isCustom: false },
    { name: "3 Months", durationMonths: 3, defaultPrice: 3999.0, isCustom: false },
    { name: "6 Months", durationMonths: 6, defaultPrice: 6999.0, isCustom: false },
    { name: "12 Months", durationMonths: 12, defaultPrice: 11999.0, isCustom: false },
    { name: "Custom", durationMonths: 1, defaultPrice: 1500.0, isCustom: true },
  ];

  const packages: Record<string, { id: string; durationMonths: number; defaultPrice: number }> = {};

  for (const pkg of packageDefs) {
    const record = await prisma.package.upsert({
      where: { name: pkg.name },
      update: {
        durationMonths: pkg.durationMonths,
        defaultPrice: pkg.defaultPrice,
        isCustom: pkg.isCustom,
      },
      create: pkg,
    });
    packages[pkg.name] = {
      id: record.id,
      durationMonths: record.durationMonths,
      defaultPrice: Number(record.defaultPrice),
    };
  }

  // Clear existing operational records for idempotent re-seeding
  await prisma.notificationLog.deleteMany();
  await prisma.salaryPayment.deleteMany();
  await prisma.salaryRecord.deleteMany();
  await prisma.employee.deleteMany();
  await prisma.expense.deleteMany();
  await prisma.renewalHistory.deleteMany();
  await prisma.studentFee.deleteMany();
  await prisma.transaction.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.student.deleteMany();

  // 3. Seed realistic students across all lifecycle buckets:
  //    - Active (healthy expiry > 7 days away)
  //    - Near Expiry (0..7 days remaining)
  //    - Recently Expired (1..2 days overdue)
  //    - Pending Renewal (3+ days overdue without renewal)
  //    - Renewed previously (with RenewalHistory records)
  const seedStudents = [
    // Active healthy members
    {
      name: "Aarav Sharma",
      age: 24,
      phone: "+1 555-201-4410",
      email: "aarav.sharma@example.com",
      pkg: "12 Months",
      startDate: subMonths(today, 2),
      expiryDate: addMonths(today, 10),
      status: MembershipStatus.active,
      amount: 11999,
      method: PaymentMethod.card,
      txDate: subMonths(today, 2),
      createdBy: admin.id,
      renewedFrom: null as Date | null,
    },
    {
      name: "Maya Lin",
      age: 29,
      phone: "+1 555-318-9921",
      email: "maya.lin@example.com",
      pkg: "6 Months",
      startDate: subMonths(today, 1),
      expiryDate: addMonths(today, 5),
      status: MembershipStatus.active,
      amount: 6999,
      method: PaymentMethod.upi,
      txDate: subMonths(today, 1),
      createdBy: staff.id,
      renewedFrom: subMonths(today, 1),
    },
    {
      name: "Devon Brooks",
      age: 31,
      phone: "+1 555-842-1104",
      email: "devon.brooks@example.com",
      pkg: "3 Months",
      startDate: subDays(today, 12),
      expiryDate: addDays(today, 78),
      status: MembershipStatus.active,
      amount: 3999,
      method: PaymentMethod.card,
      txDate: subDays(today, 12),
      createdBy: admin.id,
      renewedFrom: null,
    },
    {
      name: "Chloe Carter",
      age: 22,
      phone: "+1 555-774-2280",
      email: "chloe.carter@example.com",
      pkg: "1 Month",
      startDate: subDays(today, 4),
      expiryDate: addDays(today, 26),
      status: MembershipStatus.active,
      amount: 1500,
      method: PaymentMethod.cash,
      txDate: subDays(today, 4),
      createdBy: staff.id,
      renewedFrom: null,
    },
    {
      name: "Liam O'Connor",
      age: 36,
      phone: "+1 555-639-5501",
      email: "liam.oconnor@example.com",
      pkg: "12 Months",
      startDate: subDays(today, 18),
      expiryDate: addDays(today, 347),
      status: MembershipStatus.active,
      amount: 11499,
      method: PaymentMethod.bank_transfer,
      txDate: subDays(today, 18),
      createdBy: admin.id,
      renewedFrom: subDays(today, 18),
    },
    {
      name: "Sofia Alvarez",
      age: 27,
      phone: "+1 555-492-3812",
      email: "sofia.alvarez@example.com",
      pkg: "6 Months",
      startDate: subDays(today, 2),
      expiryDate: addMonths(subDays(today, 2), 6),
      status: MembershipStatus.active,
      amount: 6999,
      method: PaymentMethod.card,
      txDate: subDays(today, 2),
      createdBy: staff.id,
      renewedFrom: null,
    },
    {
      name: "Noah Takahashi",
      age: 19,
      phone: "+1 555-190-7743",
      email: "noah.takahashi@example.com",
      pkg: "3 Months",
      startDate: today,
      expiryDate: addMonths(today, 3),
      status: MembershipStatus.active,
      amount: 3999,
      method: PaymentMethod.upi,
      txDate: today,
      createdBy: admin.id,
      renewedFrom: null,
    },

    // Near Expiry (0 to 7 days left)
    {
      name: "Zara Patel",
      age: 26,
      phone: "+1 555-904-1219",
      email: "zara.patel@example.com",
      pkg: "1 Month",
      startDate: subDays(today, 28),
      expiryDate: addDays(today, 2),
      status: MembershipStatus.active,
      amount: 1500,
      method: PaymentMethod.card,
      txDate: subDays(today, 28),
      createdBy: staff.id,
      renewedFrom: null,
    },
    {
      name: "Ethan Morales",
      age: 34,
      phone: "+1 555-332-8840",
      email: "ethan.morales@example.com",
      pkg: "3 Months",
      startDate: subDays(today, 86),
      expiryDate: addDays(today, 4),
      status: MembershipStatus.active,
      amount: 3999,
      method: PaymentMethod.cash,
      txDate: subDays(today, 86),
      createdBy: admin.id,
      renewedFrom: subDays(today, 86),
    },
    {
      name: "Hannah Kim",
      age: 25,
      phone: "+1 555-511-6620",
      email: "hannah.kim@example.com",
      pkg: "6 Months",
      startDate: subMonths(addDays(today, 6), 6),
      expiryDate: addDays(today, 6),
      status: MembershipStatus.active,
      amount: 6999,
      method: PaymentMethod.card,
      txDate: subDays(today, 45),
      createdBy: staff.id,
      renewedFrom: null,
    },
    {
      name: "Lucas Bennett",
      age: 28,
      phone: "+1 555-680-3349",
      email: "lucas.bennett@example.com",
      pkg: "1 Month",
      startDate: subDays(today, 30),
      expiryDate: today,
      status: MembershipStatus.active,
      amount: 1500,
      method: PaymentMethod.upi,
      txDate: subDays(today, 30),
      createdBy: admin.id,
      renewedFrom: null,
    },

    // Recently Expired (1-2 days overdue -> in Expired tab, NOT yet 3+ days overdue)
    {
      name: "Priya Nair",
      age: 30,
      phone: "+1 555-720-9011",
      email: "priya.nair@example.com",
      pkg: "1 Month",
      startDate: subDays(today, 31),
      expiryDate: subDays(today, 1),
      status: MembershipStatus.expired,
      amount: 1500,
      method: PaymentMethod.card,
      txDate: subDays(today, 31),
      createdBy: staff.id,
      renewedFrom: null,
    },
    {
      name: "Gabriel Rossi",
      age: 38,
      phone: "+1 555-805-4472",
      email: "gabriel.rossi@example.com",
      pkg: "3 Months",
      startDate: subDays(today, 92),
      expiryDate: subDays(today, 2),
      status: MembershipStatus.expired,
      amount: 3999,
      method: PaymentMethod.cash,
      txDate: subDays(today, 75),
      createdBy: admin.id,
      renewedFrom: null,
    },

    // Pending Renewal (3+ days overdue and have NOT renewed)
    {
      name: "Julian Mercer",
      age: 29,
      phone: "+1 555-248-1930",
      email: "julian.mercer@example.com",
      pkg: "1 Month",
      startDate: subDays(today, 34),
      expiryDate: subDays(today, 4),
      status: MembershipStatus.expired,
      amount: 1500,
      method: PaymentMethod.card,
      txDate: subDays(today, 34),
      createdBy: admin.id,
      renewedFrom: null,
    },
    {
      name: "Nadia Kowalski",
      age: 23,
      phone: "+1 555-391-8205",
      email: "nadia.kowalski@example.com",
      pkg: "3 Months",
      startDate: subDays(today, 97),
      expiryDate: subDays(today, 7),
      status: MembershipStatus.expired,
      amount: 3999,
      method: PaymentMethod.upi,
      txDate: subDays(today, 62),
      createdBy: staff.id,
      renewedFrom: null,
    },
    {
      name: "Victor Stone",
      age: 42,
      phone: "+1 555-614-7022",
      email: "victor.stone@example.com",
      pkg: "6 Months",
      startDate: subMonths(subDays(today, 11), 6),
      expiryDate: subDays(today, 11),
      status: MembershipStatus.expired,
      amount: 6999,
      method: PaymentMethod.bank_transfer,
      txDate: subDays(today, 55),
      createdBy: admin.id,
      renewedFrom: null,
    },
    {
      name: "Tessa Sterling",
      age: 33,
      phone: "+1 555-943-1186",
      email: "tessa.sterling@example.com",
      pkg: "1 Month",
      startDate: subDays(today, 33),
      expiryDate: subDays(today, 3),
      status: MembershipStatus.expired,
      amount: 1500,
      method: PaymentMethod.cash,
      txDate: subDays(today, 33),
      createdBy: staff.id,
      renewedFrom: null,
    },
  ];

  for (const [index, s] of seedStudents.entries()) {
    const pkg = packages[s.pkg];
    const course = COURSES[index % COURSES.length];
    const gender = index % 3 === 0 ? Gender.male : index % 3 === 1 ? Gender.female : Gender.other;
    const student = await prisma.student.create({
      data: {
        name: s.name,
        age: s.age,
        phone: s.phone,
        email: s.email,
        gender,
        course,
        heightCm: 155 + ((index * 7) % 35),
        weightKg: 50 + ((index * 5) % 35),
        createdBy: s.createdBy,
        createdAt: s.txDate,
      },
    });
    const description = `${s.pkg} · ${COURSE_LABELS[course]}`;
    const paidFraction = PARTIALLY_PAID[s.name] ?? 1;

    const membership = await prisma.membership.create({
      data: {
        studentId: student.id,
        packageId: pkg.id,
        startDate: s.startDate,
        expiryDate: s.expiryDate,
        status: s.status,
        createdAt: s.txDate,
      },
    });

    if (s.renewedFrom) {
      // Seed an earlier initial enrollment (paid in full) + a renewal & history
      await createFee({
        studentId: student.id,
        membershipId: membership.id,
        packageId: pkg.id,
        type: TransactionType.new,
        description,
        total: pkg.defaultPrice,
        paid: pkg.defaultPrice,
        date: subMonths(s.txDate, 1),
        dueDate: subMonths(s.txDate, 1),
        method: s.method,
        createdBy: s.createdBy,
      });

      await createFee({
        studentId: student.id,
        membershipId: membership.id,
        packageId: pkg.id,
        type: TransactionType.renewal,
        description,
        total: s.amount,
        paid: Math.round(s.amount * paidFraction),
        date: s.txDate,
        dueDate: addDays(s.txDate, 7),
        method: s.method,
        createdBy: s.createdBy,
      });

      await prisma.renewalHistory.create({
        data: {
          studentId: student.id,
          membershipId: membership.id,
          previousExpiry: s.renewedFrom,
          newExpiry: s.expiryDate,
          renewedAt: s.txDate,
        },
      });
    } else {
      await createFee({
        studentId: student.id,
        membershipId: membership.id,
        packageId: pkg.id,
        type: TransactionType.new,
        description,
        total: s.amount,
        paid: Math.round(s.amount * paidFraction),
        date: s.txDate,
        dueDate: addDays(s.txDate, 7),
        method: s.method,
        createdBy: s.createdBy,
      });
    }
  }

  // 4. Expenses for the last three months (a couple of bills left unpaid this month)
  const thisMonth = startOfMonth(today);
  const expenseTemplates = [
    { name: "Studio rent", category: "Rent", amount: 25000, day: 5, method: PaymentMethod.bank_transfer },
    { name: "Electricity bill", category: "Electricity", amount: 4200, day: 12, method: PaymentMethod.upi },
    { name: "Broadband", category: "Internet & Phone", amount: 999, day: 8, method: PaymentMethod.upi },
    { name: "Cleaning supplies", category: "Cleaning & Supplies", amount: 1350, day: 3, method: PaymentMethod.cash },
  ];
  let expenseCount = 0;
  for (let back = 2; back >= 0; back -= 1) {
    const monthStart = subMonths(thisMonth, back);
    for (const e of expenseTemplates) {
      const date = setDate(monthStart, e.day);
      if (date > today) continue;
      const unpaid = back === 0 && e.category === "Electricity";
      await prisma.expense.create({
        data: {
          name: `${e.name} (${format(monthStart, "MMM")})`,
          category: e.category,
          amount: e.amount,
          expenseDate: date,
          status: unpaid ? ExpenseStatus.unpaid : ExpenseStatus.paid,
          paymentMode: unpaid ? null : e.method,
          createdBy: admin.id,
        },
      });
      expenseCount += 1;
    }
  }
  await prisma.expense.create({
    data: {
      name: "Gymnastics rings & parallettes",
      category: "Equipment",
      amount: 8600,
      expenseDate: subMonths(setDate(thisMonth, 18), 1),
      status: ExpenseStatus.paid,
      paymentMode: PaymentMethod.card,
      description: "2 sets of rings, 3 pairs of parallettes",
      createdBy: staff.id,
    },
  });
  expenseCount += 1;

  // 5. Staff with encrypted KYC/bank details + three months of payroll
  const canEncrypt = isEncryptionConfigured();
  const employeeDefs = [
    { name: "Rohan Mehta", age: 29, designation: "Head Coach", salary: 30000, joined: subMonths(today, 14), aadhaar: "234567890123", account: "50100234567891", ifsc: "HDFC0001234", bank: "HDFC Bank" },
    { name: "Ananya Iyer", age: 26, designation: "Yoga Instructor", salary: 22000, joined: subMonths(today, 8), aadhaar: "345678901234", account: "000123456789", ifsc: "SBIN0004567", bank: "State Bank of India" },
    { name: "Imran Khan", age: 31, designation: "MMA Coach", salary: 26000, joined: subMonths(today, 5), aadhaar: "456789012345", account: "917010012345678", ifsc: "UTIB0000123", bank: "Axis Bank" },
  ];
  for (const e of employeeDefs) {
    const sensitive = canEncrypt
      ? {
          aadhaarEncrypted: encryptField(e.aadhaar),
          aadhaarLast4: lastFour(e.aadhaar),
          bankDetailsEncrypted: encryptField(
            JSON.stringify({ accountHolderName: e.name, bankName: e.bank, accountNumber: e.account, ifsc: e.ifsc })
          ),
          bankAccountLast4: lastFour(e.account),
        }
      : {};
    const employee = await prisma.employee.create({
      data: {
        name: e.name,
        age: e.age,
        designation: e.designation,
        dateOfJoining: startOfDay(e.joined),
        monthlySalary: e.salary,
        ...sensitive,
      },
    });
    for (let back = 2; back >= 0; back -= 1) {
      const monthStart = subMonths(thisMonth, back);
      const record = await prisma.salaryRecord.create({
        data: {
          employeeId: employee.id,
          month: format(monthStart, "yyyy-MM"),
          totalSalary: e.salary,
          leavesTaken: (e.age + back) % 3,
        },
      });
      // Past months paid in full on the 1st of the next month; this month only an advance.
      const paidAmount = back === 0 ? Math.round(e.salary * 0.3) : e.salary;
      const paidOn = back === 0 ? setDate(thisMonth, Math.min(5, today.getDate())) : startOfMonth(addMonths(monthStart, 1));
      await prisma.salaryPayment.create({
        data: {
          salaryRecordId: record.id,
          amount: paidAmount,
          paymentDate: paidOn,
          paymentMode: PaymentMethod.bank_transfer,
          note: back === 0 ? "Advance" : null,
          createdBy: admin.id,
        },
      });
    }
  }
  if (!canEncrypt) {
    console.warn("DATA_ENCRYPTION_KEY not set: seeded employees without Aadhaar/bank details.");
  }

  console.log(
    `Seeded ${seedStudents.length} students, 5 packages, ${expenseCount} expenses, ${employeeDefs.length} employees, and 2 staff/admin users.`
  );
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
