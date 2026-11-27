import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { getPackages } from "@/lib/gym-queries";
import { updatePackagePricesSchema } from "@/lib/validations";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const packages = await getPackages();
  return NextResponse.json({ packages });
}

export async function PATCH(request: Request) {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const parsed = updatePackagePricesSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid package prices" },
        { status: 400 }
      );
    }

    await prisma.$transaction(
      parsed.data.packages.map((pkg) =>
        prisma.package.update({
          where: { id: pkg.id },
          data: { defaultPrice: pkg.defaultPrice },
        })
      )
    );

    const updated = await getPackages();
    return NextResponse.json({ packages: updated });
  } catch (error) {
    console.error("PATCH /api/packages error:", error);
    return NextResponse.json(
      { error: "Failed to update package prices" },
      { status: 500 }
    );
  }
}
