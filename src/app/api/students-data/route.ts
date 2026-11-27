import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getStudentsDataByExpiry } from "@/lib/gym-queries";

export async function GET() {
  const session = await getSessionUser();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const data = await getStudentsDataByExpiry();
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET /api/students-data error:", error);
    return NextResponse.json(
      { error: "Failed to load expiry lists" },
      { status: 500 }
    );
  }
}
