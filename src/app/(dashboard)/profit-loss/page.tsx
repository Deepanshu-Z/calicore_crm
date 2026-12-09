import React from "react";
import { getSessionUser } from "@/lib/auth";
import { currentMonthKey, ensurePayrollForMonth, getProfitLossYear } from "@/lib/finance";
import { ProfitLossWorkspace } from "@/components/profit-loss-workspace";
import { AdminOnly } from "@/components/admin-only";

export const dynamic = "force-dynamic";

export default async function ProfitLossPage() {
  const user = await getSessionUser();
  if (user?.role !== "admin") return <AdminOnly section="Profit & Loss" />;

  const month = currentMonthKey();
  await ensurePayrollForMonth(month);
  const data = await getProfitLossYear(new Date().getFullYear());
  return <ProfitLossWorkspace initialData={data} initialMonth={month} />;
}
