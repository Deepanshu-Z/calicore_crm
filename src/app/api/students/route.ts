import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { MembershipStatus, TransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { createStudentSchema } from "@/lib/validations";
import { getPaginatedStudents } from "@/lib/gym-queries";
import { createFeeWithPayment, describeFee } from "@/lib/fees";

export async function GET(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const search = searchParams.get("search") ?? "";
  const durationMonths = searchParams.get("duration") ?? "all";
  const page = Number(searchParams.get("page") ?? "1") || 1;
  const pageSize = Number(searchParams.get("pageSize") ?? "10") || 10;

  try {
    const data = await getPaginatedStudents({
      search,
      durationMonths,
      page,
      pageSize,
    });
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/students error:", error);
    return NextResponse.json(
      { error: "Failed to fetch students" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = createStudentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          error: parsed.error.issues[0]?.message ?? "Validation failed",
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const {
      name,
      age,
      gender,
      course,
      heightCm,
      weightKg,
      totalFee,
      amount,
      paymentDueDate,
      packageId,
      customMonths,
      phone,
      email,
      startDate,
      expiryDate,
      paymentMethod,
    } = parsed.data;

    const existingEmail = await prisma.student.findUnique({
      where: { email },
    });
    if (existingEmail) {
      return NextResponse.json(
        { error: "A student with this email already exists." },
        { status: 409 }
      );
    }

    const pkg = await prisma.package.findUnique({ where: { id: packageId } });
    if (!pkg) {
      return NextResponse.json(
        { error: "Selected package not found." },
        { status: 404 }
      );
    }

    const parsedStart = startOfDay(new Date(startDate));
    const parsedExpiry = startOfDay(new Date(expiryDate));
    const todayStart = startOfDay(new Date());
    const initialStatus =
      parsedExpiry < todayStart
        ? MembershipStatus.expired
        : MembershipStatus.active;

    const created = await prisma.$transaction(async (tx) => {
      const student = await tx.student.create({
        data: {
          name,
          age,
          gender,
          course,
          heightCm,
          weightKg,
          phone,
          email,
          createdBy: session.userId,
        },
      });

      const membershipCustomMonths = pkg.isCustom ? customMonths ?? 1 : null;
      const membership = await tx.membership.create({
        data: {
          studentId: student.id,
          packageId: pkg.id,
          customMonths: membershipCustomMonths,
          startDate: parsedStart,
          expiryDate: parsedExpiry,
          status: initialStatus,
        },
      });

      const fee = await createFeeWithPayment(tx, {
        studentId: student.id,
        membershipId: membership.id,
        packageId: pkg.id,
        type: TransactionType.new,
        description: describeFee(pkg.name, membershipCustomMonths, course),
        totalFee,
        amountPaid: amount,
        paymentMethod,
        billingDate: parsedStart,
        dueDate: paymentDueDate,
        createdBy: session.userId,
      });

      return { student, membership, fee };
    });

    return NextResponse.json({ id: created.student.id }, { status: 201 });
  } catch (error) {
    console.error("POST /api/students error:", error);
    return NextResponse.json(
      { error: "Failed to create student record" },
      { status: 500 }
    );
  }
}
