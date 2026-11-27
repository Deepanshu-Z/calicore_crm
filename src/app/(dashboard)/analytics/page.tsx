import React from "react";
import { getAnalyticsData } from "@/lib/gym-queries";
import { AnalyticsWorkspace } from "@/components/analytics-workspace";

export const dynamic = "force-dynamic";

export default async function AnalyticsPage() {
  const initialData = await getAnalyticsData("30d");
  return <AnalyticsWorkspace initialData={initialData} />;
}
