import { NextResponse } from "next/server";
import { requireAdmin, serverError } from "@/lib/api-auth";
import { getNotificationLog } from "@/lib/notifications";
import { getWhatsAppConfig } from "@/lib/whatsapp";

export async function GET() {
  const { error } = await requireAdmin();
  if (error) return error;
  try {
    return NextResponse.json({ config: getWhatsAppConfig(), logs: await getNotificationLog() });
  } catch (err) {
    return serverError("GET /api/notifications", err, "Failed to load notifications");
  }
}
