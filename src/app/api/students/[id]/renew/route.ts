import { NextResponse } from "next/server";
import { startOfDay } from "date-fns";
import { MembershipStatus, TransactionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { renewMembershipSchema } from "@/lib/validations";
import { computeRenewedExpiryDate } from "@/lib/utils";
import { getStudentProfile } from "@/lib/gym-queries";
import { createFeeWithPayment, describeFee } from "@/lib/fees";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = renewMembershipSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid renewal input" },
        { status: 400 }
      );
    }

    const student = await prisma.student.findUnique({
      where: { id },
      include: {
        memberships: { orderBy: { createdAt: "desc" }, take: 1 },
      },
    });
    if (!student) {
      return NextResponse.json({ error: "Student not found" }, { status: 404 });
    }

    const pkg = await prisma.package.findUnique({
      where: { id: parsed.data.packageId },
    });
    if (!pkg) {
      return NextResponse.json({ error: "Package not found" }, { status: 404 });
    }

    const durationMonths = pkg.isCustom
      ? parsed.data.customMonths ?? 1
      : pkg.durationMonths;

    const latestMembership = student.memberships[0];
    const todayStart = startOfDay(new Date());
    const previousExpiry = latestMembership
      ? latestMembership.expiryDate
      : todayStart;

    const newExpiry = parsed.data.customExpiryDate
      ? startOfDay(new Date(parsed.data.customExpiryDate))
      : computeRenewedExpiryDate(previousExpiry, durationMonths);

    await prisma.$transaction(async (tx) => {
      let membershipId: string;

      if (latestMembership) {
        const updatedMembership = await tx.membership.update({
          where: { id: latestMembership.id },
          data: {
            packageId: pkg.id,
            customMonths: pkg.isCustom ? durationMonths : null,
            expiryDate: newExpiry,
            status:
              newExpiry < todayStart
                ? MembershipStatus.expired
                : MembershipStatus.active,
          },
        });
        membershipId = updatedMembership.id;
      } else {
        const createdMembership = await tx.membership.create({
          data: {
            studentId: student.id,
            packageId: pkg.id,
            customMonths: pkg.isCustom ? durationMonths : null,
            startDate: todayStart,
            expiryDate: newExpiry,
            status: MembershipStatus.active,
          },
        });
        membershipId = createdMembership.id;
      }

      await createFeeWithPayment(tx, {
        studentId: student.id,
        membershipId,
        packageId: pkg.id,
        type: TransactionType.renewal,
        description: describeFee(pkg.name, pkg.isCustom ? durationMonths : null, student.course),
        totalFee: parsed.data.totalFee,
        amountPaid: parsed.data.amount,
        paymentMethod: parsed.data.paymentMethod,
        billingDate: todayStart,
        dueDate: parsed.data.paymentDueDate,
        createdBy: session.userId,
      });

      await tx.renewalHistory.create({
        data: {
          studentId: student.id,
          membershipId,
          previousExpiry,
          newExpiry,
          renewedAt: new Date(),
        },
      });
    });

    const updatedProfile = await getStudentProfile(id);
    return NextResponse.json(updatedProfile);
  } catch (error) {
    console.error("POST /api/students/[id]/renew error:", error);
    return NextResponse.json(
      { error: "Failed to renew membership" },
      { status: 500 }
    );
  }
}
