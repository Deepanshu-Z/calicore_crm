import React from "react";
import { getSessionUser } from "@/lib/auth";
import { currentMonthKey, ensurePayrollForMonth, getEmployees, getSalarySheet } from "@/lib/finance";
import { isEncryptionConfigured } from "@/lib/crypto";
import { StaffWorkspace } from "@/components/staff-workspace";
import { AdminOnly } from "@/components/admin-only";

export const dynamic = "force-dynamic";

export default async function StaffPage() {
  const user = await getSessionUser();
  if (user?.role !== "admin") return <AdminOnly section="Staff Management" />;

  const month = currentMonthKey();
  await ensurePayrollForMonth(month);
  const [employees, sheet] = await Promise.all([getEmployees(), getSalarySheet(month)]);

  return (
    <StaffWorkspace
      initialEmployees={employees}
      initialSheet={sheet}
      currentMonth={month}
      encryptionReady={isEncryptionConfigured()}
    />
  );
}
