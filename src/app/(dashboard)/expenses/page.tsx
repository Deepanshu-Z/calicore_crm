import React from "react";
import { getSessionUser } from "@/lib/auth";
import { currentMonthKey, getExpenseCategories, getExpenses } from "@/lib/finance";
import { ExpensesWorkspace } from "@/components/expenses-workspace";

export const dynamic = "force-dynamic";

export default async function ExpensesPage() {
  const [user, initialData, categories] = await Promise.all([
    getSessionUser(),
    getExpenses({ month: currentMonthKey() }),
    getExpenseCategories(),
  ]);
  return (
    <ExpensesWorkspace
      initialData={initialData}
      initialCategories={categories}
      isAdmin={user?.role === "admin"}
    />
  );
}
