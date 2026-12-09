import React from "react";
import { getPackages } from "@/lib/gym-queries";
import { getPendingPayments } from "@/lib/fees";
import { PendingPaymentsWorkspace } from "@/components/pending-payments-workspace";

export const dynamic = "force-dynamic";

export default async function PendingPaymentsPage() {
  const [initialData, packages] = await Promise.all([
    getPendingPayments({ status: "outstanding" }),
    getPackages(),
  ]);
  return <PendingPaymentsWorkspace initialData={initialData} packages={packages} />;
}
