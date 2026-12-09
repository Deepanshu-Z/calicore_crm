import React from "react";
import { getSessionUser } from "@/lib/auth";
import { getNotificationLog } from "@/lib/notifications";
import { getWhatsAppConfig } from "@/lib/whatsapp";
import { NotificationsWorkspace } from "@/components/notifications-workspace";
import { AdminOnly } from "@/components/admin-only";

export const dynamic = "force-dynamic";

export default async function NotificationsPage() {
  const user = await getSessionUser();
  if (user?.role !== "admin") return <AdminOnly section="WhatsApp Alerts" />;

  const logs = await getNotificationLog();
  return <NotificationsWorkspace initialConfig={getWhatsAppConfig()} initialLogs={logs} />;
}
