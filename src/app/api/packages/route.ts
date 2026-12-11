import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getPackages } from "@/lib/gym-queries";

// Packages carry no fixed price: the fee is entered per enrollment/renewal
// (discounts are common), so there is no price-editing endpoint.

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const packages = await getPackages();
  return NextResponse.json({ packages });
}
