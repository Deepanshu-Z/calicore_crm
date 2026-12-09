import { NextResponse } from "next/server";
import { requireAdmin, serverError } from "@/lib/api-auth";
import { sendTestNotification } from "@/lib/notifications";
import { getWhatsAppConfig } from "@/lib/whatsapp";

export async function POST() {
  const { session, error } = await requireAdmin();
  if (error) return error;

  const config = getWhatsAppConfig();
  if (!config.configured) {
    return NextResponse.json(
      { error: `WhatsApp is not configured. Missing: ${config.missing.join(", ")}` },
      { status: 400 }
    );
  }
  try {
    const result = await sendTestNotification(session.name);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 502 });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return serverError("POST /api/notifications/test", err, "Failed to send test message");
  }
}
