import { PrismaClient, MembershipStatus, PaymentMethod, TransactionType, UserRole } from "@prisma/client";
import bcrypt from "bcryptjs";
import { addDays, addMonths, startOfDay, subDays, subMonths } from "date-fns";

const prisma = new PrismaClient();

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
  await prisma.renewalHistory.deleteMany();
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

  for (const s of seedStudents) {
    const pkg = packages[s.pkg];
    const student = await prisma.student.create({
      data: {
        name: s.name,
        age: s.age,
        phone: s.phone,
        email: s.email,
        createdBy: s.createdBy,
        createdAt: s.txDate,
      },
    });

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
      // Seed an earlier initial transaction + renewal transaction & history
      await prisma.transaction.create({
        data: {
          studentId: student.id,
          membershipId: membership.id,
          amount: pkg.defaultPrice,
          paymentMethod: s.method,
          type: TransactionType.new,
          createdBy: s.createdBy,
          transactionDate: subMonths(s.txDate, 1),
        },
      });

      await prisma.transaction.create({
        data: {
          studentId: student.id,
          membershipId: membership.id,
          amount: s.amount,
          paymentMethod: s.method,
          type: TransactionType.renewal,
          createdBy: s.createdBy,
          transactionDate: s.txDate,
        },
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
      await prisma.transaction.create({
        data: {
          studentId: student.id,
          membershipId: membership.id,
          amount: s.amount,
          paymentMethod: s.method,
          type: TransactionType.new,
          createdBy: s.createdBy,
          transactionDate: s.txDate,
        },
      });
    }
  }

  console.log(`Seeded ${seedStudents.length} students, 5 packages, and 2 staff/admin users.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
