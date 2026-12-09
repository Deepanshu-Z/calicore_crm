"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BadgeCheck,
  CalendarDays,
  Download,
  Eye,
  IndianRupee,
  Loader2,
  Lock,
  Pencil,
  Power,
  RefreshCw,
  ShieldAlert,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { DatePicker } from "@/components/ui/date-picker";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  MonthSwitcher,
  PageHeader,
  PaymentMethodSelect,
  StatTile,
  readJson,
} from "@/components/finance/shared";
import type { EmployeeRow, SalaryRow } from "@/lib/finance";
import { paymentMethodLabel } from "@/lib/constants";
import {
  downloadCsv,
  formatCurrency,
  formatDateDisplay,
  formatMonthKey,
  toDateInputValue,
} from "@/lib/utils";

export interface SalarySheetData {
  month: string;
  rows: SalaryRow[];
  summary: {
    totalPayroll: number;
    totalPaid: number;
    totalPending: number;
    paidCount: number;
    pendingCount: number;
    totalLeaves: number;
  };
}

// ---------------------------------------------------------------------------
// Employee form
// ---------------------------------------------------------------------------

interface EmployeeFormValues {
  name: string;
  age: string;
  phone: string;
  designation: string;
  dateOfJoining: string;
  monthlySalary: string;
  aadhaar: string;
  removeAadhaar: boolean;
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  ifsc: string;
  removeBank: boolean;
}

function employeeToForm(e?: EmployeeRow): EmployeeFormValues {
  return {
    name: e?.name ?? "",
    age: e ? String(e.age) : "",
    phone: e?.phone ?? "",
    designation: e?.designation ?? "",
    dateOfJoining: toDateInputValue(e?.dateOfJoining ?? new Date()),
    monthlySalary: e ? String(e.monthlySalary) : "",
    aadhaar: "",
    removeAadhaar: false,
    accountHolderName: "",
    bankName: "",
    accountNumber: "",
    ifsc: "",
    removeBank: false,
  };
}

function EmployeeForm({
  employee,
  onSaved,
  onCancel,
}: {
  employee?: EmployeeRow;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const [v, setV] = useState(() => employeeToForm(employee));
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof EmployeeFormValues>(key: K, value: EmployeeFormValues[K]) =>
    setV((prev) => ({ ...prev, [key]: value }));
  const isEdit = Boolean(employee);
  const bankTouched = Boolean(v.accountHolderName || v.bankName || v.accountNumber || v.ifsc);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (bankTouched && !(v.accountHolderName && v.bankName && v.accountNumber && v.ifsc)) {
      return toast.error("Fill in all four bank fields (or leave them all empty)");
    }

    const payload: Record<string, unknown> = {
      name: v.name,
      age: Number(v.age),
      phone: v.phone || undefined,
      designation: v.designation || undefined,
      dateOfJoining: v.dateOfJoining,
      monthlySalary: Number(v.monthlySalary || 0),
    };
    // Sensitive fields: omit = keep current, null = remove, value = replace.
    if (v.removeAadhaar) payload.aadhaar = null;
    else if (v.aadhaar.trim()) payload.aadhaar = v.aadhaar;
    if (v.removeBank) payload.bankDetails = null;
    else if (bankTouched) {
      payload.bankDetails = {
        accountHolderName: v.accountHolderName,
        bankName: v.bankName,
        accountNumber: v.accountNumber,
        ifsc: v.ifsc,
      };
    }

    setSaving(true);
    try {
      const res = await fetch(isEdit ? `/api/staff/${employee!.id}` : "/api/staff", {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await readJson(res);
      if (!res.ok) return toast.error(json.error ?? "Could not save employee");
      toast.success(isEdit ? "Employee updated" : `${v.name} added to staff`);
      onSaved();
    } catch {
      toast.error("Network error while saving employee");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Employee name</Label>
          <Input value={v.name} onChange={(e) => set("name", e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label>Designation</Label>
          <Input
            value={v.designation}
            onChange={(e) => set("designation", e.target.value)}
            placeholder="e.g. Head Coach"
          />
        </div>
        <div className="space-y-1.5">
          <Label>Age</Label>
          <Input type="number" min={14} max={100} value={v.age} onChange={(e) => set("age", e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label>Phone</Label>
          <Input value={v.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+91 98765 43210" />
        </div>
        <div className="space-y-1.5">
          <Label>Date of joining</Label>
          <DatePicker value={v.dateOfJoining} onChange={(d) => set("dateOfJoining", d)} />
        </div>
        <div className="space-y-1.5">
          <Label>Monthly salary (₹)</Label>
          <Input
            type="number"
            min={0}
            step="0.01"
            value={v.monthlySalary}
            onChange={(e) => set("monthlySalary", e.target.value)}
            required
          />
        </div>
      </div>

      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-4 space-y-4">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
          <Lock className="h-3.5 w-3.5" />
          Confidential · stored encrypted · admins only
        </p>

        <div className="space-y-1.5">
          <Label>Aadhaar number</Label>
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={v.aadhaar}
            onChange={(e) => set("aadhaar", e.target.value)}
            placeholder={
              employee?.aadhaarMasked ? `${employee.aadhaarMasked} (leave blank to keep)` : "12-digit Aadhaar"
            }
            disabled={v.removeAadhaar}
          />
          {employee?.hasAadhaar && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={v.removeAadhaar}
                onChange={(e) => set("removeAadhaar", e.target.checked)}
              />
              Remove stored Aadhaar
            </label>
          )}
        </div>

        <div className="space-y-2">
          <Label>
            Bank details{" "}
            {employee?.bankMasked && (
              <span className="font-normal text-muted-foreground">
                (current {employee.bankMasked}; leave blank to keep)
              </span>
            )}
          </Label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              autoComplete="off"
              value={v.accountHolderName}
              onChange={(e) => set("accountHolderName", e.target.value)}
              placeholder="Account holder name"
              disabled={v.removeBank}
            />
            <Input
              autoComplete="off"
              value={v.bankName}
              onChange={(e) => set("bankName", e.target.value)}
              placeholder="Bank name"
              disabled={v.removeBank}
            />
            <Input
              inputMode="numeric"
              autoComplete="off"
              value={v.accountNumber}
              onChange={(e) => set("accountNumber", e.target.value)}
              placeholder="Account number"
              disabled={v.removeBank}
            />
            <Input
              autoComplete="off"
              value={v.ifsc}
              onChange={(e) => set("ifsc", e.target.value.toUpperCase())}
              placeholder="IFSC (e.g. HDFC0001234)"
              maxLength={11}
              disabled={v.removeBank}
            />
          </div>
          {employee?.hasBankDetails && (
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={v.removeBank}
                onChange={(e) => set("removeBank", e.target.checked)}
              />
              Remove stored bank details
            </label>
          )}
        </div>
      </div>

      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : isEdit ? "Save Employee" : "Add Employee"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Sensitive details viewer
// ---------------------------------------------------------------------------

interface SensitiveDetails {
  aadhaar: string | null;
  bankDetails: { accountHolderName: string; bankName: string; accountNumber: string; ifsc: string } | null;
}

function SensitiveDialog({ employee, onClose }: { employee: EmployeeRow | null; onClose: () => void }) {
  const [details, setDetails] = useState<SensitiveDetails | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!employee) return;
    let cancelled = false;
    fetch(`/api/staff/${employee.id}/sensitive`, { cache: "no-store" })
      .then(async (res) => {
        const json = await readJson<SensitiveDetails>(res);
        if (cancelled) return;
        if (!res.ok) setError(json.error ?? "Could not load details");
        else setDetails(json);
      })
      .catch(() => !cancelled && setError("Network error"));
    return () => {
      cancelled = true;
      setDetails(null);
      setError(null);
    };
  }, [employee]);

  return (
    <Dialog open={Boolean(employee)} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-amber-300" />
            CONFIDENTIAL DETAILS
          </DialogTitle>
          <DialogDescription>{employee?.name} · visible to admins only. Don&apos;t share screenshots.</DialogDescription>
        </DialogHeader>
        {error ? (
          <p className="text-sm text-red-400">{error}</p>
        ) : !details ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Decrypting...
          </p>
        ) : (
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Aadhaar</p>
              <p className="font-mono text-base text-foreground">{details.aadhaar ?? "Not provided"}</p>
            </div>
            <Separator />
            <div className="space-y-1">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">Bank details</p>
              {details.bankDetails ? (
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
                  <dt className="text-muted-foreground">Holder</dt>
                  <dd className="text-foreground">{details.bankDetails.accountHolderName}</dd>
                  <dt className="text-muted-foreground">Bank</dt>
                  <dd className="text-foreground">{details.bankDetails.bankName}</dd>
                  <dt className="text-muted-foreground">Account</dt>
                  <dd className="font-mono text-foreground">{details.bankDetails.accountNumber}</dd>
                  <dt className="text-muted-foreground">IFSC</dt>
                  <dd className="font-mono text-foreground">{details.bankDetails.ifsc}</dd>
                </dl>
              ) : (
                <p className="text-foreground">Not provided</p>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Salary dialogs
// ---------------------------------------------------------------------------

function SalaryPaymentForm({ row, onDone, onCancel }: { row: SalaryRow; onDone: () => void; onCancel: () => void }) {
  const [amount, setAmount] = useState(String(row.remaining));
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [mode, setMode] = useState("bank_transfer");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!value || value <= 0) return toast.error("Enter an amount greater than 0");
    if (value > row.remaining + 0.001) return toast.error(`Cannot exceed remaining ${formatCurrency(row.remaining)}`);
    setSaving(true);
    try {
      const res = await fetch(`/api/salaries/${row.id}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value, paymentDate: date, paymentMode: mode, note: note || undefined }),
      });
      const json = await readJson(res);
      if (!res.ok) return toast.error(json.error ?? "Could not record salary payment");
      toast.success(`Paid ${formatCurrency(value)} to ${row.employeeName}`);
      onDone();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-[#0d0e12] p-3 text-xs">
        <div>
          <p className="text-muted-foreground">Salary</p>
          <p className="font-semibold">{formatCurrency(row.totalSalary)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Paid</p>
          <p className="font-semibold text-emerald-400">{formatCurrency(row.paid)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Remaining</p>
          <p className="font-semibold text-amber-300">{formatCurrency(row.remaining)}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Amount (₹)</Label>
          <Input type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label>Payment mode</Label>
          <PaymentMethodSelect value={mode} onChange={setMode} />
        </div>
        <div className="space-y-1.5">
          <Label>Payment date</Label>
          <DatePicker value={date} onChange={setDate} />
        </div>
        <div className="space-y-1.5">
          <Label>Note</Label>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Advance" maxLength={200} />
        </div>
      </div>
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Record Salary Payment"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function SalaryEditForm({ row, onDone, onCancel }: { row: SalaryRow; onDone: () => void; onCancel: () => void }) {
  const [total, setTotal] = useState(String(row.totalSalary));
  const [leaves, setLeaves] = useState(String(row.leavesTaken));
  const [notes, setNotes] = useState(row.notes ?? "");
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (Number(total) + 0.001 < row.paid) {
      return toast.error(`Salary cannot be less than the ${formatCurrency(row.paid)} already paid`);
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/salaries/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totalSalary: Number(total), leavesTaken: Number(leaves || 0), notes: notes || undefined }),
      });
      const json = await readJson(res);
      if (!res.ok) return toast.error(json.error ?? "Could not update salary");
      toast.success("Salary record updated");
      onDone();
    } catch {
      toast.error("Network error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Total monthly salary (₹)</Label>
          <Input type="number" min={0} step="0.01" value={total} onChange={(e) => setTotal(e.target.value)} required />
        </div>
        <div className="space-y-1.5">
          <Label>Leaves taken this month</Label>
          <Input type="number" min={0} max={31} value={leaves} onChange={(e) => setLeaves(e.target.value)} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Notes</Label>
        <Input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. 2 unpaid leaves deducted" maxLength={300} />
      </div>
      <DialogFooter className="gap-2">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}

// ---------------------------------------------------------------------------
// Workspace
// ---------------------------------------------------------------------------

export function StaffWorkspace({
  initialEmployees,
  initialSheet,
  currentMonth,
  encryptionReady,
}: {
  initialEmployees: EmployeeRow[];
  initialSheet: SalarySheetData;
  currentMonth: string;
  encryptionReady: boolean;
}) {
  const [employees, setEmployees] = useState(initialEmployees);
  const [sheet, setSheet] = useState(initialSheet);
  const [month, setMonth] = useState(initialSheet.month);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const mounted = useRef(false);

  const [employeeDialog, setEmployeeDialog] = useState<{ mode: "add" } | { mode: "edit"; employee: EmployeeRow } | null>(null);
  const [revealing, setRevealing] = useState<EmployeeRow | null>(null);
  const [paying, setPaying] = useState<SalaryRow | null>(null);
  const [editingSalary, setEditingSalary] = useState<SalaryRow | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);

  const loadEmployees = useCallback(async () => {
    try {
      const res = await fetch("/api/staff");
      if (!res.ok) throw new Error();
      setEmployees((await res.json()).employees);
    } catch {
      toast.error("Could not refresh staff list");
    }
  }, []);

  const loadSheet = useCallback(async (m: string) => {
    setLoadingSheet(true);
    try {
      const res = await fetch(`/api/salaries?month=${m}`);
      if (!res.ok) throw new Error();
      setSheet(await res.json());
    } catch {
      toast.error("Could not load salary sheet");
    } finally {
      setLoadingSheet(false);
    }
  }, []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    loadSheet(month);
  }, [month, loadSheet]);

  const refreshAll = () => {
    loadEmployees();
    loadSheet(month);
  };

  const generateSheet = async () => {
    setLoadingSheet(true);
    try {
      const res = await fetch("/api/salaries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month }),
      });
      const json = await readJson<SalarySheetData & { created: number }>(res);
      if (!res.ok) return toast.error(json.error ?? "Could not generate salary sheet");
      setSheet(json);
      toast.success(
        json.created ? `Added ${json.created} employee${json.created === 1 ? "" : "s"} to ${formatMonthKey(month)}` : "Salary sheet is already up to date"
      );
    } catch {
      toast.error("Network error");
    } finally {
      setLoadingSheet(false);
    }
  };

  const toggleActive = async (e: EmployeeRow) => {
    const verb = e.isActive ? "Deactivate" : "Reactivate";
    if (!window.confirm(`${verb} ${e.name}? ${e.isActive ? "They won't be added to future salary sheets." : ""}`)) return;
    const res = await fetch(`/api/staff/${e.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: e.name,
        age: e.age,
        phone: e.phone ?? undefined,
        designation: e.designation ?? undefined,
        dateOfJoining: toDateInputValue(e.dateOfJoining),
        monthlySalary: e.monthlySalary,
        isActive: !e.isActive,
      }),
    });
    const json = await readJson(res);
    if (!res.ok) return toast.error(json.error ?? `Could not ${verb.toLowerCase()}`);
    toast.success(`${e.name} ${e.isActive ? "deactivated" : "reactivated"}`);
    refreshAll();
  };

  const deleteEmployee = async (e: EmployeeRow) => {
    if (
      !window.confirm(
        `Permanently delete ${e.name} and ALL their salary records? This cannot be undone.\n\nTip: use Deactivate to keep their history.`
      )
    )
      return;
    const res = await fetch(`/api/staff/${e.id}`, { method: "DELETE" });
    const json = await readJson(res);
    if (!res.ok) return toast.error(json.error ?? "Could not delete employee");
    toast.success(`${e.name} deleted`);
    refreshAll();
  };

  const deleteSalaryPayment = async (paymentId: string, amount: number) => {
    if (!window.confirm(`Delete this ${formatCurrency(amount)} salary payment?`)) return;
    const res = await fetch(`/api/salary-payments/${paymentId}`, { method: "DELETE" });
    const json = await readJson(res);
    if (!res.ok) return toast.error(json.error ?? "Could not delete payment");
    toast.success("Salary payment removed");
    loadSheet(month);
  };

  const exportSheet = () =>
    downloadCsv(
      `salaries-${sheet.month}.csv`,
      ["Employee", "Designation", "Month", "Total Salary", "Salary Paid", "Amount Paid", "Remaining", "Last Payment Date", "Leaves", "Notes"],
      sheet.rows.map((r) => [
        r.employeeName,
        r.designation ?? "",
        formatMonthKey(r.month),
        r.totalSalary,
        r.isPaid ? "Yes" : "No",
        r.paid,
        r.remaining,
        r.lastPaymentDate ? formatDateDisplay(r.lastPaymentDate) : "",
        r.leavesTaken,
        r.notes ?? "",
      ])
    );

  const activeCount = employees.filter((e) => e.isActive).length;
  const s = sheet.summary;

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Team & Payroll" title="STAFF MANAGEMENT">
        <Button type="button" size="sm" onClick={() => setEmployeeDialog({ mode: "add" })}>
          <UserPlus className="h-3.5 w-3.5" />
          Add Employee
        </Button>
      </PageHeader>

      {!encryptionReady && (
        <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          <ShieldAlert className="h-5 w-5 shrink-0" />
          <p>
            <strong>DATA_ENCRYPTION_KEY is not set.</strong> Aadhaar and bank details can&apos;t be saved until a long
            random secret is added to <code>.env</code> and the server is restarted.
          </p>
        </div>
      )}

      <Tabs defaultValue="salaries">
        <TabsList>
          <TabsTrigger value="salaries">
            <Wallet className="h-4 w-4" />
            Monthly Salaries
          </TabsTrigger>
          <TabsTrigger value="employees">
            <Users className="h-4 w-4" />
            Employees ({activeCount})
          </TabsTrigger>
        </TabsList>

        {/* ---------------- Salaries ---------------- */}
        <TabsContent value="salaries" className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <MonthSwitcher month={month} onChange={setMonth} disabled={loadingSheet} maxMonth={currentMonth} />
            <Button type="button" variant="outline" size="sm" onClick={generateSheet} disabled={loadingSheet}>
              <RefreshCw className={`h-3.5 w-3.5 ${loadingSheet ? "animate-spin" : ""}`} />
              Add missing employees
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={exportSheet} disabled={!sheet.rows.length}>
              <Download className="h-3.5 w-3.5" />
              CSV
            </Button>
          </div>

          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <StatTile label="Total Payroll" value={formatCurrency(s.totalPayroll)} icon={Wallet} hint={`${sheet.rows.length} employees`} />
            <StatTile label="Salary Paid" value={formatCurrency(s.totalPaid)} icon={BadgeCheck} tone="good" hint={`${s.paidCount} fully paid`} />
            <StatTile
              label="Salary Pending"
              value={formatCurrency(s.totalPending)}
              icon={IndianRupee}
              tone={s.totalPending > 0 ? "warning" : "default"}
              hint={`${s.pendingCount} not fully paid`}
            />
            <StatTile label="Leaves Taken" value={s.totalLeaves} icon={CalendarDays} hint={formatMonthKey(month)} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="font-display text-2xl tracking-wider flex items-center gap-3">
                SALARY SHEET · {formatMonthKey(month).toUpperCase()}
                {loadingSheet && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
              </CardTitle>
              <CardDescription>
                {month === currentMonth
                  ? "Active employees are added to the current month automatically."
                  : "Use “Add missing employees” to create rows for this month."}{" "}
                Record each payout (advances and part-payments too); totals update automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className={`rounded-lg border border-border overflow-hidden transition-opacity ${loadingSheet ? "opacity-60" : ""}`}>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Employee</TableHead>
                      <TableHead className="text-right">Monthly Salary</TableHead>
                      <TableHead>Paid?</TableHead>
                      <TableHead className="text-right">Amount Paid</TableHead>
                      <TableHead className="text-right">Remaining</TableHead>
                      <TableHead>Payment Date</TableHead>
                      <TableHead className="text-center">Leaves</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sheet.rows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                          No salary rows for {formatMonthKey(month)}.{" "}
                          {employees.length === 0 ? "Add employees first." : "Click “Add missing employees”."}
                        </TableCell>
                      </TableRow>
                    ) : (
                      sheet.rows.map((row) => (
                        <React.Fragment key={row.id}>
                          <TableRow>
                            <TableCell>
                              <p className="font-semibold text-foreground whitespace-nowrap">{row.employeeName}</p>
                              <p className="text-xs text-muted-foreground">
                                {row.designation ?? "—"}
                                {!row.employeeActive && " · inactive"}
                              </p>
                            </TableCell>
                            <TableCell className="text-right tabular-nums whitespace-nowrap">{formatCurrency(row.totalSalary)}</TableCell>
                            <TableCell>
                              {row.isPaid ? (
                                <Badge variant="success">Yes</Badge>
                              ) : row.paid > 0 ? (
                                <Badge variant="warning">Partly</Badge>
                              ) : (
                                <Badge variant="destructive">No</Badge>
                              )}
                            </TableCell>
                            <TableCell className="text-right tabular-nums whitespace-nowrap text-emerald-400">{formatCurrency(row.paid)}</TableCell>
                            <TableCell className="text-right tabular-nums whitespace-nowrap font-semibold text-amber-300">
                              {formatCurrency(row.remaining)}
                            </TableCell>
                            <TableCell className="whitespace-nowrap text-zinc-300">
                              {row.lastPaymentDate ? formatDateDisplay(row.lastPaymentDate) : "—"}
                            </TableCell>
                            <TableCell className="text-center tabular-nums">{row.leavesTaken}</TableCell>
                            <TableCell className="text-right">
                              <div className="inline-flex gap-1.5">
                                {!row.isPaid && (
                                  <Button type="button" size="sm" onClick={() => setPaying(row)}>
                                    Pay
                                  </Button>
                                )}
                                <Button type="button" size="icon" variant="outline" aria-label="Edit salary" onClick={() => setEditingSalary(row)}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setExpanded((id) => (id === row.id ? null : row.id))}
                                  disabled={row.payments.length === 0}
                                >
                                  {row.payments.length} payment{row.payments.length === 1 ? "" : "s"}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                          {expanded === row.id && (
                            <TableRow className="bg-[#0d0e12] hover:bg-[#0d0e12]">
                              <TableCell colSpan={8}>
                                <ul className="space-y-1.5 text-xs">
                                  {row.payments.map((p) => (
                                    <li key={p.id} className="flex items-center justify-between gap-3">
                                      <span className="text-zinc-300">
                                        {formatDateDisplay(p.paymentDate)} · {paymentMethodLabel(p.paymentMode)}
                                        {p.note ? ` · ${p.note}` : ""}
                                      </span>
                                      <span className="flex items-center gap-2">
                                        <span className="font-semibold tabular-nums">{formatCurrency(p.amount)}</span>
                                        <Button
                                          type="button"
                                          size="icon"
                                          variant="ghost"
                                          className="h-7 w-7"
                                          aria-label="Delete payment"
                                          onClick={() => deleteSalaryPayment(p.id, p.amount)}
                                        >
                                          <Trash2 className="h-3.5 w-3.5 text-red-400" />
                                        </Button>
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                                {row.notes && <p className="mt-2 text-xs text-muted-foreground">Note: {row.notes}</p>}
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ---------------- Employees ---------------- */}
        <TabsContent value="employees">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-2xl tracking-wider">EMPLOYEE RECORDS</CardTitle>
              <CardDescription>
                Aadhaar and bank details are encrypted at rest and shown masked. Use the eye icon to view them.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="rounded-lg border border-border overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead>Employee</TableHead>
                      <TableHead>Age</TableHead>
                      <TableHead>Joined</TableHead>
                      <TableHead className="text-right">Salary</TableHead>
                      <TableHead>Aadhaar</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {employees.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                          No employees yet. Click “Add Employee” to get started.
                        </TableCell>
                      </TableRow>
                    ) : (
                      employees.map((e) => (
                        <TableRow key={e.id} className={e.isActive ? "" : "opacity-60"}>
                          <TableCell>
                            <p className="font-semibold text-foreground whitespace-nowrap">{e.name}</p>
                            <p className="text-xs text-muted-foreground">
                              {e.designation ?? "—"}
                              {e.phone ? ` · ${e.phone}` : ""}
                            </p>
                          </TableCell>
                          <TableCell>{e.age}</TableCell>
                          <TableCell className="whitespace-nowrap">{formatDateDisplay(e.dateOfJoining)}</TableCell>
                          <TableCell className="text-right tabular-nums whitespace-nowrap">{formatCurrency(e.monthlySalary)}</TableCell>
                          <TableCell className="font-mono text-xs whitespace-nowrap">{e.aadhaarMasked ?? "—"}</TableCell>
                          <TableCell className="font-mono text-xs whitespace-nowrap">{e.bankMasked ?? "—"}</TableCell>
                          <TableCell>
                            <Badge variant={e.isActive ? "success" : "outline"}>{e.isActive ? "Active" : "Inactive"}</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex gap-1.5">
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label="View confidential details"
                                disabled={!e.hasAadhaar && !e.hasBankDetails}
                                onClick={() => setRevealing(e)}
                              >
                                <Eye className="h-3.5 w-3.5 text-amber-300" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label="Edit employee"
                                onClick={() => setEmployeeDialog({ mode: "edit", employee: e })}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label={e.isActive ? "Deactivate" : "Reactivate"}
                                onClick={() => toggleActive(e)}
                              >
                                <Power className={`h-3.5 w-3.5 ${e.isActive ? "text-amber-300" : "text-emerald-400"}`} />
                              </Button>
                              <Button type="button" size="icon" variant="outline" aria-label="Delete employee" onClick={() => deleteEmployee(e)}>
                                <Trash2 className="h-3.5 w-3.5 text-red-400" />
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
        </TabsContent>
      </Tabs>

      <Dialog open={Boolean(employeeDialog)} onOpenChange={(o) => !o && setEmployeeDialog(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{employeeDialog?.mode === "edit" ? "EDIT EMPLOYEE" : "ADD EMPLOYEE"}</DialogTitle>
            <DialogDescription>Employee profile, salary and confidential KYC/bank details.</DialogDescription>
          </DialogHeader>
          {employeeDialog && (
            <EmployeeForm
              key={employeeDialog.mode === "edit" ? employeeDialog.employee.id : "new"}
              employee={employeeDialog.mode === "edit" ? employeeDialog.employee : undefined}
              onCancel={() => setEmployeeDialog(null)}
              onSaved={() => {
                setEmployeeDialog(null);
                refreshAll();
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <SensitiveDialog employee={revealing} onClose={() => setRevealing(null)} />

      <Dialog open={Boolean(paying)} onOpenChange={(o) => !o && setPaying(null)}>
        <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>PAY SALARY</DialogTitle>
            <DialogDescription>
              {paying?.employeeName} · {paying ? formatMonthKey(paying.month) : ""}
            </DialogDescription>
          </DialogHeader>
          {paying && (
            <SalaryPaymentForm
              key={paying.id}
              row={paying}
              onCancel={() => setPaying(null)}
              onDone={() => {
                setPaying(null);
                loadSheet(month);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(editingSalary)} onOpenChange={(o) => !o && setEditingSalary(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>EDIT SALARY RECORD</DialogTitle>
            <DialogDescription>
              {editingSalary?.employeeName} · {editingSalary ? formatMonthKey(editingSalary.month) : ""}
            </DialogDescription>
          </DialogHeader>
          {editingSalary && (
            <SalaryEditForm
              key={editingSalary.id}
              row={editingSalary}
              onCancel={() => setEditingSalary(null)}
              onDone={() => {
                setEditingSalary(null);
                loadSheet(month);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
