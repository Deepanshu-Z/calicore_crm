"use client";

import React, { useCallback, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  Hourglass,
  Landmark,
  Loader2,
  Receipt,
  Users,
  Wallet,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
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
import { PageHeader, StatTile } from "@/components/finance/shared";
import type { PnlMonth } from "@/lib/finance";
import { cn, downloadCsv, formatCurrency, formatMonthKey } from "@/lib/utils";

export interface ProfitLossData {
  year: number;
  monthly: PnlMonth[];
  totals: PnlMonth;
  totalOutstandingAllTime: number;
}

// Validated (dataviz validator, dark mode, surface #111216): categorical slots 1-3 and the diverging pair.
const SERIES = {
  revenue: "#338ced",
  expenses: "#e76624",
  salaries: "#00a888",
};
const PROFIT = "#338ced";
const LOSS = "#eb6263";
const GRID = "#22252d";
const AXIS = "#71717a";

const tooltipStyle = {
  backgroundColor: "#111216",
  border: "1px solid #27272a",
  borderRadius: "8px",
  color: "#f4f4f5",
};

function compactInr(v: number): string {
  const abs = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(1)}Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(1)}L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(0)}k`;
  return `${sign}₹${abs.toFixed(0)}`;
}

function signedCurrency(v: number) {
  return `${v < 0 ? "−" : ""}${formatCurrency(Math.abs(v))}`;
}

function NetValue({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn(value < 0 ? "text-red-400" : value > 0 ? "text-emerald-400" : "text-foreground", className)}>
      {signedCurrency(value)}
    </span>
  );
}

function Equation({ m }: { m: PnlMonth }) {
  const rows: { label: string; value: number; sign: "+" | "−" | "="; tone?: string; note?: string }[] = [
    { label: "Inflow · student payments received", value: m.revenueReceived, sign: "+" },
    { label: "Expenses paid", value: m.expensesPaid, sign: "−" },
    { label: "Salaries paid", value: m.salaryPaid, sign: "−" },
  ];
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-lg border border-primary/30 bg-primary/5 p-4 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-primary">Actual (money that really moved)</p>
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="text-zinc-300">
              <span className="inline-block w-4 font-bold text-muted-foreground">{r.sign}</span>
              {r.label}
            </span>
            <span className="tabular-nums font-semibold">{formatCurrency(r.value)}</span>
          </div>
        ))}
        <div className="border-t border-border pt-2 flex items-center justify-between gap-3">
          <span className="font-bold uppercase tracking-wider text-xs">= Net profit / loss</span>
          <NetValue value={m.netProfit} className="font-display text-2xl" />
        </div>
      </div>

      <div className="rounded-lg border border-border bg-[#0d0e12] p-4 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Not yet settled</p>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-zinc-300">Student fees still pending (from this month&apos;s billing)</span>
          <span className="tabular-nums font-semibold text-amber-300">{formatCurrency(m.studentPending)}</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-zinc-300">Unpaid expense bills</span>
          <span className="tabular-nums font-semibold text-amber-300">{formatCurrency(m.expensesUnpaid)}</span>
        </div>
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="text-zinc-300">Salaries still to pay</span>
          <span className="tabular-nums font-semibold text-amber-300">{formatCurrency(m.salaryPending)}</span>
        </div>
        <div className="border-t border-border pt-2 flex items-center justify-between gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">If everything is settled</span>
          <NetValue value={m.projectedNet} className="font-semibold" />
        </div>
      </div>
    </div>
  );
}

export function ProfitLossWorkspace({
  initialData,
  initialMonth,
}: {
  initialData: ProfitLossData;
  initialMonth: string;
}) {
  const [data, setData] = useState(initialData);
  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [loading, setLoading] = useState(false);
  const thisYear = new Date().getFullYear();

  const loadYear = useCallback(async (year: number) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/profit-loss?year=${year}`);
      if (!res.ok) throw new Error();
      const json: ProfitLossData = await res.json();
      setData(json);
      setSelectedMonth((m) => `${year}-${m.slice(5, 7)}`);
    } catch {
      toast.error("Could not load profit & loss");
    } finally {
      setLoading(false);
    }
  }, []);

  const month = data.monthly.find((m) => m.month === selectedMonth) ?? data.monthly[0];
  const { totals } = data;

  const chartData = data.monthly.map((m) => ({
    label: formatMonthKey(m.month, "MMM"),
    revenue: m.revenueReceived,
    expenses: m.expensesPaid,
    salaries: m.salaryPaid,
    net: m.netProfit,
  }));

  const exportCsv = () =>
    downloadCsv(
      `profit-loss-${data.year}.csv`,
      [
        "Month",
        "Revenue Received",
        "Fees Billed",
        "Student Payments Pending",
        "Expenses Paid",
        "Expenses Unpaid",
        "Payroll",
        "Salary Paid",
        "Salary Pending",
        "Net Profit/Loss (Actual)",
        "Net if All Settled",
      ],
      [...data.monthly, totals].map((m) => [
        m.label,
        m.revenueReceived,
        m.feesBilled,
        m.studentPending,
        m.expensesPaid,
        m.expensesUnpaid,
        m.payroll,
        m.salaryPaid,
        m.salaryPending,
        m.netProfit,
        m.projectedNet,
      ])
    );

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Finance Overview" title="PROFIT & LOSS">
        <div className="inline-flex items-center rounded-md border border-border bg-[#0d0e12]">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Previous year"
            disabled={loading}
            onClick={() => loadYear(data.year - 1)}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="w-16 text-center text-sm font-semibold">{data.year}</span>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Next year"
            disabled={loading || data.year >= thisYear}
            onClick={() => loadYear(data.year + 1)}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Select value={selectedMonth} onValueChange={setSelectedMonth}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {data.monthly.map((m) => (
              <SelectItem key={m.month} value={m.month}>
                {formatMonthKey(m.month)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {loading && <Loader2 className="h-4 w-4 animate-spin text-primary" />}
      </PageHeader>

      {/* ---------------- Monthly ---------------- */}
      <section className={cn("space-y-4 transition-opacity", loading && "opacity-60")}>
        <h2 className="font-display text-2xl tracking-wider">{formatMonthKey(month.month).toUpperCase()}</h2>

        <div className="grid grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3 sm:gap-4">
          <StatTile
            className="col-span-2 lg:col-span-3 2xl:col-span-2"
            label="Final monthly profit / loss"
            value={<NetValue value={month.netProfit} />}
            icon={month.netProfit < 0 ? ArrowDownRight : ArrowUpRight}
            tone={month.netProfit < 0 ? "bad" : "good"}
            hint="Inflow − Expenses − Salaries (amounts actually paid)"
          />
          <StatTile
            label="Monthly revenue (received)"
            value={formatCurrency(month.revenueReceived)}
            icon={Wallet}
            tone="primary"
            hint="Payments collected this month"
          />
          <StatTile
            label="Pending student payments"
            value={formatCurrency(month.studentPending)}
            icon={Hourglass}
            tone="warning"
            hint={`Of ${formatCurrency(month.feesBilled)} billed this month`}
          />
          <StatTile
            label="Business expenses (paid)"
            value={formatCurrency(month.expensesPaid)}
            icon={Receipt}
            hint={month.expensesUnpaid > 0 ? `+ ${formatCurrency(month.expensesUnpaid)} unpaid bills` : "No unpaid bills"}
          />
          <StatTile
            label="Staff salary paid"
            value={formatCurrency(month.salaryPaid)}
            icon={Users}
            hint={
              <span className={month.salaryPending > 0 ? "text-amber-300" : undefined}>
                Pending: {formatCurrency(month.salaryPending)}
              </span>
            }
          />
        </div>

        <Equation m={month} />
      </section>

      {/* ---------------- Yearly ---------------- */}
      <section className={cn("space-y-4 transition-opacity", loading && "opacity-60")}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-2xl tracking-wider">YEARLY REPORT · {data.year}</h2>
          <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>

        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <StatTile
            label={`Net profit / loss ${data.year}`}
            value={<NetValue value={totals.netProfit} />}
            icon={Landmark}
            tone={totals.netProfit < 0 ? "bad" : "good"}
            hint={<>If all settled: <NetValue value={totals.projectedNet} /></>}
          />
          <StatTile
            label="Revenue received"
            value={formatCurrency(totals.revenueReceived)}
            icon={Wallet}
            tone="primary"
            hint={`Outstanding today (all time): ${formatCurrency(data.totalOutstandingAllTime)}`}
          />
          <StatTile
            label="Expenses paid"
            value={formatCurrency(totals.expensesPaid)}
            icon={Receipt}
            hint={`Unpaid: ${formatCurrency(totals.expensesUnpaid)}`}
          />
          <StatTile
            label="Salaries paid"
            value={formatCurrency(totals.salaryPaid)}
            icon={Users}
            hint={`Pending: ${formatCurrency(totals.salaryPending)}`}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-xl tracking-wider">MONEY IN VS MONEY OUT</CardTitle>
              <CardDescription>Amounts actually received and paid, per month</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} barGap={2} barCategoryGap="22%" margin={{ left: 4, right: 4 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="label" stroke={AXIS} fontSize={11} tickLine={false} />
                    <YAxis stroke={AXIS} fontSize={11} tickLine={false} axisLine={false} tickFormatter={compactInr} width={52} />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={tooltipStyle}
                      formatter={(val, name) => [formatCurrency(Number(val ?? 0)), String(name)]}
                    />
                    <Legend
                      iconType="circle"
                      iconSize={8}
                      wrapperStyle={{ fontSize: 12 }}
                      formatter={(value) => <span className="text-zinc-300">{value}</span>}
                    />
                    <Bar dataKey="revenue" name="Revenue received" fill={SERIES.revenue} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="expenses" name="Expenses paid" fill={SERIES.expenses} radius={[4, 4, 0, 0]} />
                    <Bar dataKey="salaries" name="Salaries paid" fill={SERIES.salaries} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="font-display text-xl tracking-wider">NET PROFIT / LOSS BY MONTH</CardTitle>
              <CardDescription className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: PROFIT }} /> Profit
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: LOSS }} /> Loss
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-80 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ left: 4, right: 4 }}>
                    <CartesianGrid stroke={GRID} vertical={false} />
                    <XAxis dataKey="label" stroke={AXIS} fontSize={11} tickLine={false} />
                    <YAxis stroke={AXIS} fontSize={11} tickLine={false} axisLine={false} tickFormatter={compactInr} width={52} />
                    <ReferenceLine y={0} stroke="#474747" />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={tooltipStyle}
                      formatter={(val) => {
                        const n = Number(val ?? 0);
                        return [signedCurrency(n), n < 0 ? "Loss" : "Profit"];
                      }}
                    />
                    <Bar dataKey="net" name="Net" radius={[4, 4, 0, 0]} maxBarSize={36}>
                      {chartData.map((d) => (
                        <Cell key={d.label} fill={d.net < 0 ? LOSS : PROFIT} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="font-display text-xl tracking-wider">MONTH-BY-MONTH STATEMENT</CardTitle>
            <CardDescription>
              Received vs pending, paid vs unpaid. Tap a month to see its breakdown above.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">Received</TableHead>
                    <TableHead className="text-right">Students pending</TableHead>
                    <TableHead className="text-right">Expenses paid</TableHead>
                    <TableHead className="text-right">Expenses unpaid</TableHead>
                    <TableHead className="text-right">Salary paid</TableHead>
                    <TableHead className="text-right">Salary pending</TableHead>
                    <TableHead className="text-right">Net (actual)</TableHead>
                    <TableHead className="text-right">If all settled</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {[...data.monthly, totals].map((m) => {
                    const isTotal = m === totals;
                    const selected = m.month === selectedMonth;
                    return (
                      <TableRow
                        key={m.month}
                        onClick={isTotal ? undefined : () => setSelectedMonth(m.month)}
                        className={cn(
                          "tabular-nums",
                          !isTotal && "cursor-pointer",
                          selected && "bg-primary/10 hover:bg-primary/10",
                          isTotal && "bg-[#0d0e12] font-bold hover:bg-[#0d0e12] border-t-2 border-border"
                        )}
                      >
                        <TableCell className="whitespace-nowrap font-semibold">{isTotal ? `Total ${data.year}` : m.label}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">{formatCurrency(m.revenueReceived)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap text-amber-300">{formatCurrency(m.studentPending)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">{formatCurrency(m.expensesPaid)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap text-amber-300">{formatCurrency(m.expensesUnpaid)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap">{formatCurrency(m.salaryPaid)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap text-amber-300">{formatCurrency(m.salaryPending)}</TableCell>
                        <TableCell className="text-right whitespace-nowrap font-semibold">
                          <NetValue value={m.netProfit} />
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap text-zinc-400">{signedCurrency(m.projectedNet)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Revenue counts payments on the day they were received. Student pending = unpaid balance on fees raised that
              month. Salaries are counted against the payroll month they belong to. Expenses are counted on their expense
              date.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
