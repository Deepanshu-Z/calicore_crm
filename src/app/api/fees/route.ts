import { NextResponse } from "next/server";
import { requireSession, serverError } from "@/lib/api-auth";
import { getPendingPayments, type PendingStatusFilter } from "@/lib/fees";

const STATUS_FILTERS: PendingStatusFilter[] = ["outstanding", "all", "pending", "partially_paid", "paid"];

export async function GET(request: Request) {
  const { error } = await requireSession();
  if (error) return error;

  const { searchParams } = new URL(request.url);
  const rawStatus = searchParams.get("status") ?? "outstanding";
  const status = STATUS_FILTERS.includes(rawStatus as PendingStatusFilter)
    ? (rawStatus as PendingStatusFilter)
    : "outstanding";

  try {
    const data = await getPendingPayments({ status, search: searchParams.get("search") ?? "" });
    return NextResponse.json(data);
  } catch (err) {
    return serverError("GET /api/fees", err, "Failed to load pending payments");
  }
}
