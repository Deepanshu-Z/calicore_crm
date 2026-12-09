"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Download,
  Eye,
  IndianRupee,
  Loader2,
  Pencil,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { FeeStatusBadge, PageHeader, StatTile } from "@/components/finance/shared";
import {
  EditFeeDialog,
  RecordFeePaymentDialog,
  type FeePaymentTarget,
} from "@/components/fee-dialogs";
import { StudentProfileSheet } from "@/components/student-profile-sheet";
import type { PackageOption } from "@/components/renew-dialog";
import type { PendingPaymentRow, PendingStatusFilter } from "@/lib/fees";
import { FEE_STATUS_LABELS, courseLabel } from "@/lib/constants";
import { downloadCsv, formatCurrency, formatDateDisplay } from "@/lib/utils";

export interface PendingPaymentsData {
  rows: PendingPaymentRow[];
  summary: {
    totalOutstanding: number;
    overdueAmount: number;
    studentsWithDues: number;
    pendingCount: number;
    partialCount: number;
    paidCount: number;
  };
}

const FILTERS: { id: PendingStatusFilter; label: string }[] = [
  { id: "outstanding", label: "All Dues" },
  { id: "pending", label: "Pending" },
  { id: "partially_paid", label: "Partially Paid" },
  { id: "paid", label: "Paid" },
  { id: "all", label: "Everything" },
];

function toTarget(row: PendingPaymentRow): FeePaymentTarget {
  return {
    feeId: row.feeId,
    studentName: row.studentName,
    description: row.description,
    total: row.total,
    paid: row.paid,
    remaining: row.remaining,
    dueDate: row.dueDate,
  };
}

export function PendingPaymentsWorkspace({
  initialData,
  packages,
}: {
  initialData: PendingPaymentsData;
  packages: PackageOption[];
}) {
  const [data, setData] = useState(initialData);
  const [status, setStatus] = useState<PendingStatusFilter>("outstanding");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const mounted = useRef(false);

  const [payTarget, setPayTarget] = useState<FeePaymentTarget | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<FeePaymentTarget | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [profileId, setProfileId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const load = useCallback(async (nextStatus: PendingStatusFilter, nextSearch: string) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ status: nextStatus, search: nextSearch });
      const res = await fetch(`/api/fees?${qs.toString()}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      toast.error("Could not refresh pending payments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const t = setTimeout(() => load(status, search), 250);
    return () => clearTimeout(t);
  }, [status, search, load]);

  const refresh = () => load(status, search);
  const { summary } = data;

  const exportCsv = () =>
    downloadCsv(
      `pending-payments-${new Date().toISOString().slice(0, 10)}.csv`,
      ["Student", "Phone", "Course", "Plan", "Billed On", "Due Date", "Total Fee", "Paid", "Remaining", "Status", "Overdue"],
      data.rows.map((r) => [
        r.studentName,
        r.phone,
        courseLabel(r.course),
        r.description,
        formatDateDisplay(r.billingDate),
        formatDateDisplay(r.dueDate),
        r.total,
        r.paid,
        r.remaining,
        FEE_STATUS_LABELS[r.status],
        r.isOverdue ? "Yes" : "No",
      ])
    );

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Fees & Collections" title="PENDING PAYMENTS">
        <Button type="button" variant="outline" size="sm" onClick={exportCsv} disabled={!data.rows.length}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </PageHeader>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
        <StatTile
          label="Total Outstanding"
          value={formatCurrency(summary.totalOutstanding)}
          icon={Wallet}
          tone="warning"
          hint="Unpaid balance across all students"
        />
        <StatTile
          label="Overdue"
          value={formatCurrency(summary.overdueAmount)}
          icon={AlertTriangle}
          tone="bad"
          hint="Balance past its due date"
        />
        <StatTile
          label="Students With Dues"
          value={summary.studentsWithDues}
          icon={Users}
          hint={`${summary.pendingCount} pending · ${summary.partialCount} partial`}
        />
        <StatTile
          label="Fully Paid Fees"
          value={summary.paidCount}
          icon={IndianRupee}
          tone="good"
          hint="Fee records cleared in full"
        />
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div className="space-y-1">
              <CardTitle className="font-display text-2xl tracking-wider flex items-center gap-3">
                STUDENT FEES
                {loading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
              </CardTitle>
              <CardDescription>
                Each enrollment or renewal raises a fee. Record balance payments here; totals update everywhere automatically.
              </CardDescription>
            </div>
            <div className="relative lg:w-72">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search student name or phone..."
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {FILTERS.map((f) => (
              <Button
                key={f.id}
                type="button"
                size="sm"
                variant={status === f.id ? "default" : "outline"}
                onClick={() => setStatus(f.id)}
              >
                {f.label}
              </Button>
            ))}
          </div>
        </CardHeader>
        <CardContent>
          <div className={`rounded-lg border border-border overflow-hidden transition-opacity ${loading ? "opacity-60" : ""}`}>
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Student</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead className="text-right">Total Fee</TableHead>
                  <TableHead className="text-right">Paid</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                  <TableHead>Due Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                      {status === "outstanding"
                        ? "No pending dues — every fee is fully paid."
                        : "No fee records match this filter."}
                    </TableCell>
                  </TableRow>
                ) : (
                  data.rows.map((row) => (
                    <TableRow key={row.feeId}>
                      <TableCell>
                        <p className="font-semibold text-foreground whitespace-nowrap">{row.studentName}</p>
                        <p className="text-xs text-muted-foreground">{row.phone}</p>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm whitespace-nowrap">{row.description}</p>
                        <div className="flex items-center gap-1 text-xs text-muted-foreground whitespace-nowrap">
                          <Badge variant="outline" className="px-1.5 py-0 text-[10px] uppercase">
                            {row.type === "renewal" ? "Renewal" : "New"}
                          </Badge>
                          {formatDateDisplay(row.billingDate)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap">
                        {formatCurrency(row.total)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap text-emerald-400">
                        {formatCurrency(row.paid)}
                      </TableCell>
                      <TableCell className="text-right tabular-nums whitespace-nowrap font-semibold text-amber-300">
                        {formatCurrency(row.remaining)}
                      </TableCell>
                      <TableCell className={`whitespace-nowrap ${row.isOverdue ? "text-red-400" : ""}`}>
                        {formatDateDisplay(row.dueDate)}
                      </TableCell>
                      <TableCell>
                        <FeeStatusBadge status={row.status} overdue={row.isOverdue} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {row.remaining > 0 && (
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                setPayTarget(toTarget(row));
                                setPayOpen(true);
                              }}
                            >
                              <IndianRupee className="h-3.5 w-3.5" />
                              Collect
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label="Edit fee"
                            onClick={() => {
                              setEditTarget(toTarget(row));
                              setEditOpen(true);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            aria-label="Open profile"
                            onClick={() => {
                              setProfileId(row.studentId);
                              setProfileOpen(true);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <RecordFeePaymentDialog fee={payTarget} open={payOpen} onOpenChange={setPayOpen} onSaved={refresh} />
      <EditFeeDialog fee={editTarget} open={editOpen} onOpenChange={setEditOpen} onSaved={refresh} />
      <StudentProfileSheet
        studentId={profileId}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        packages={packages}
        onUpdated={refresh}
      />
    </div>
  );
}
