"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CircleDashed,
  Download,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
import type { ExpenseRow } from "@/lib/finance";
import { paymentMethodLabel } from "@/lib/constants";
import {
  downloadCsv,
  formatCurrency,
  formatDateDisplay,
  formatMonthKey,
  toDateInputValue,
} from "@/lib/utils";

export interface ExpensesData {
  month: string;
  rows: ExpenseRow[];
  summary: {
    totalPaid: number;
    totalUnpaid: number;
    total: number;
    count: number;
    byCategory: { category: string; amount: number }[];
  };
}

interface ExpenseFormValues {
  name: string;
  category: string;
  amount: string;
  expenseDate: string;
  status: "paid" | "unpaid";
  paymentMode: string;
  description: string;
}

function emptyForm(): ExpenseFormValues {
  return {
    name: "",
    category: "",
    amount: "",
    expenseDate: toDateInputValue(new Date()),
    status: "paid",
    paymentMode: "upi",
    description: "",
  };
}

function ExpenseForm({
  initial,
  categories,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: ExpenseFormValues;
  categories: string[];
  submitLabel: string;
  onSubmit: (values: ExpenseFormValues) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof ExpenseFormValues>(key: K, value: ExpenseFormValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const ok = await onSubmit(values);
    setSaving(false);
    if (ok && !onCancel) setValues({ ...emptyForm(), expenseDate: values.expenseDate });
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="space-y-1.5">
          <Label>Expense name</Label>
          <Input
            value={values.name}
            onChange={(e) => set("name", e.target.value)}
            placeholder="e.g. December rent"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label>Category</Label>
          <Input
            list="expense-category-options"
            value={values.category}
            onChange={(e) => set("category", e.target.value)}
            placeholder="Type your own category"
            maxLength={60}
            autoComplete="off"
            required
          />
          <datalist id="expense-category-options">
            {categories.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <div className="space-y-1.5">
          <Label>Amount (₹)</Label>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            value={values.amount}
            onChange={(e) => set("amount", e.target.value)}
            placeholder="0.00"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label>Expense date</Label>
          <DatePicker value={values.expenseDate} onChange={(v) => set("expenseDate", v)} />
        </div>
        <div className="space-y-1.5">
          <Label>Status</Label>
          <Select value={values.status} onValueChange={(v) => set("status", v as "paid" | "unpaid")}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="paid">Paid</SelectItem>
              <SelectItem value="unpaid">Unpaid (bill due)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {values.status === "paid" && (
          <div className="space-y-1.5">
            <Label>Payment mode</Label>
            <PaymentMethodSelect value={values.paymentMode} onChange={(v) => set("paymentMode", v)} />
          </div>
        )}
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Description / remarks</Label>
          <Textarea
            value={values.description}
            onChange={(e) => set("description", e.target.value)}
            placeholder="Optional notes (vendor, invoice no., etc.)"
            maxLength={500}
            className="min-h-10"
            rows={1}
          />
        </div>
      </div>
      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={saving}>
          <Plus className="h-4 w-4" />
          {saving ? "Saving..." : submitLabel}
        </Button>
      </div>
    </form>
  );
}

export function ExpensesWorkspace({
  initialData,
  initialCategories,
  isAdmin,
}: {
  initialData: ExpensesData;
  initialCategories: string[];
  isAdmin: boolean;
}) {
  const [data, setData] = useState(initialData);
  const [month, setMonth] = useState(initialData.month);
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const mounted = useRef(false);

  // No preset categories: the gym types its own. Suggestions and the filter list
  // only categories that have actually been used.
  const [knownCategories, setKnownCategories] = useState<string[]>(initialCategories);
  const categories = [...knownCategories].sort((a, b) => a.localeCompare(b));

  const load = useCallback(async (m: string, cat: string, st: string) => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ month: m, category: cat, status: st });
      const res = await fetch(`/api/expenses?${qs.toString()}`);
      if (!res.ok) throw new Error();
      setData(await res.json());
    } catch {
      toast.error("Could not load expenses");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    load(month, categoryFilter, statusFilter);
  }, [month, categoryFilter, statusFilter, load]);

  const refresh = () => load(month, categoryFilter, statusFilter);

  const save = async (values: ExpenseFormValues, id?: string) => {
    const amount = Number(values.amount);
    if (!amount || amount <= 0) {
      toast.error("Enter an amount greater than 0");
      return false;
    }
    try {
      const res = await fetch(id ? `/api/expenses/${id}` : "/api/expenses", {
        method: id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          category: values.category,
          amount,
          expenseDate: values.expenseDate,
          status: values.status,
          paymentMode: values.status === "paid" ? values.paymentMode : null,
          description: values.description || undefined,
        }),
      });
      const json = await readJson(res);
      if (!res.ok) {
        toast.error(json.error ?? "Could not save expense");
        return false;
      }
      toast.success(id ? "Expense updated" : `Expense added: ${values.name}`);
      const usedCategory = values.category.trim();
      setKnownCategories((prev) =>
        prev.some((c) => c.toLowerCase() === usedCategory.toLowerCase())
          ? prev
          : [...prev, usedCategory]
      );
      refresh();
      return true;
    } catch {
      toast.error("Network error while saving expense");
      return false;
    }
  };

  const remove = async (row: ExpenseRow) => {
    if (!window.confirm(`Delete expense "${row.name}" (${formatCurrency(row.amount)})?`)) return;
    try {
      const res = await fetch(`/api/expenses/${row.id}`, { method: "DELETE" });
      const json = await readJson(res);
      if (!res.ok) return toast.error(json.error ?? "Could not delete expense");
      toast.success("Expense deleted");
      refresh();
    } catch {
      toast.error("Network error while deleting expense");
    }
  };

  const markPaid = async (row: ExpenseRow) => {
    await save(
      {
        name: row.name,
        category: row.category,
        amount: String(row.amount),
        expenseDate: toDateInputValue(row.expenseDate),
        status: "paid",
        paymentMode: "upi",
        description: row.description ?? "",
      },
      row.id
    );
  };

  const exportCsv = () =>
    downloadCsv(
      `expenses-${data.month}.csv`,
      ["Date", "Expense", "Category", "Amount", "Status", "Payment Mode", "Remarks", "Added By"],
      data.rows.map((r) => [
        formatDateDisplay(r.expenseDate),
        r.name,
        r.category,
        r.amount,
        r.status === "paid" ? "Paid" : "Unpaid",
        paymentMethodLabel(r.paymentMode),
        r.description ?? "",
        r.createdByName,
      ])
    );

  const { summary } = data;
  const maxCategory = Math.max(1, ...summary.byCategory.map((c) => c.amount));

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Business Costs" title="EXPENSES">
        <MonthSwitcher month={month} onChange={setMonth} disabled={loading} />
        <Button type="button" variant="outline" size="sm" onClick={exportCsv} disabled={!data.rows.length}>
          <Download className="h-3.5 w-3.5" />
          CSV
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <StatTile
          label={`Paid · ${formatMonthKey(month, "MMM yyyy")}`}
          value={formatCurrency(summary.totalPaid)}
          icon={CheckCircle2}
          tone="primary"
          hint="Counted in Profit & Loss"
        />
        <StatTile
          label="Unpaid Bills"
          value={formatCurrency(summary.totalUnpaid)}
          icon={CircleDashed}
          tone={summary.totalUnpaid > 0 ? "warning" : "default"}
          hint="Recorded but not yet paid"
        />
        <StatTile
          label="Entries"
          value={summary.count}
          icon={Receipt}
          hint={`Total ${formatCurrency(summary.total)} this month`}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-2xl tracking-wider">
            <Plus className="h-5 w-5 text-primary" />
            ADD EXPENSE
          </CardTitle>
          <CardDescription>
            Record rent, bills, equipment and any other business cost. Mark it unpaid if the bill is still due.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ExpenseForm
            initial={emptyForm()}
            categories={categories}
            submitLabel="Add Expense"
            onSubmit={(v) => save(v)}
          />
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <Card className="xl:col-span-2">
          <CardHeader className="gap-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <CardTitle className="font-display text-2xl tracking-wider flex items-center gap-3">
                {formatMonthKey(month).toUpperCase()}
                {loading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
              </CardTitle>
              <div className="flex gap-2">
                <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                  <SelectTrigger className="w-44">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All categories</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c} value={c}>
                        {c}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-32">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All</SelectItem>
                    <SelectItem value="paid">Paid</SelectItem>
                    <SelectItem value="unpaid">Unpaid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className={`rounded-lg border border-border overflow-hidden transition-opacity ${loading ? "opacity-60" : ""}`}>
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Date</TableHead>
                    <TableHead>Expense</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.rows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="h-28 text-center text-muted-foreground">
                        No expenses recorded for {formatMonthKey(month)}.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.rows.map((row) => (
                      <TableRow key={row.id}>
                        <TableCell className="whitespace-nowrap text-zinc-300">
                          {formatDateDisplay(row.expenseDate)}
                        </TableCell>
                        <TableCell>
                          <p className="font-semibold text-foreground">{row.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {row.category}
                            {row.description ? ` · ${row.description}` : ""}
                          </p>
                        </TableCell>
                        <TableCell className="text-right tabular-nums font-semibold whitespace-nowrap">
                          {formatCurrency(row.amount)}
                        </TableCell>
                        <TableCell>
                          {row.status === "paid" ? (
                            <Badge variant="success">Paid · {paymentMethodLabel(row.paymentMode)}</Badge>
                          ) : (
                            <Badge variant="warning">Unpaid</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          {isAdmin ? (
                            <div className="inline-flex gap-1.5">
                              {row.status === "unpaid" && (
                                <Button type="button" size="sm" variant="outline" onClick={() => markPaid(row)}>
                                  Mark Paid
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label="Edit expense"
                                onClick={() => setEditing(row)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                type="button"
                                size="icon"
                                variant="outline"
                                aria-label="Delete expense"
                                onClick={() => remove(row)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-red-400" />
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">{row.createdByName}</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-2xl tracking-wider">BY CATEGORY</CardTitle>
            <CardDescription>Paid + unpaid, {formatMonthKey(month)}</CardDescription>
          </CardHeader>
          <CardContent>
            {summary.byCategory.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nothing to show yet.</p>
            ) : (
              <ul className="space-y-3">
                {summary.byCategory.map((c) => (
                  <li key={c.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="text-zinc-200 truncate">{c.category}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatCurrency(c.amount)}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-secondary">
                      <div
                        className="h-1.5 rounded-full bg-[#338ced]"
                        style={{ width: `${Math.max(2, (c.amount / maxCategory) * 100)}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-3xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>EDIT EXPENSE</DialogTitle>
            <DialogDescription>Changes are reflected in the Profit & Loss dashboard immediately.</DialogDescription>
          </DialogHeader>
          {editing && (
            <ExpenseForm
              key={editing.id}
              initial={{
                name: editing.name,
                category: editing.category,
                amount: String(editing.amount),
                expenseDate: toDateInputValue(editing.expenseDate),
                status: editing.status,
                paymentMode: editing.paymentMode ?? "upi",
                description: editing.description ?? "",
              }}
              categories={categories}
              submitLabel="Save Changes"
              onCancel={() => setEditing(null)}
              onSubmit={async (v) => {
                const ok = await save(v, editing.id);
                if (ok) setEditing(null);
                return ok;
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
