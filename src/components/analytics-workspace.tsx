"use client";

import React, { useCallback, useState } from "react";
import {
  Award,
  BarChart3,
  CalendarRange,
  DollarSign,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import type { DateRangePreset } from "@/lib/gym-queries";
import { formatCurrency, formatDateDisplay, toDateInputValue } from "@/lib/utils";

export interface AnalyticsPayload {
  range: {
    preset: DateRangePreset;
    from: string;
    to: string;
  };
  metrics: {
    totalRevenue: number;
    transactionCount: number;
    totalStudents: number;
    activeStudents: number;
    newStudentsInRange: number;
    averageRevenuePerStudent: number;
    renewalRate: number;
    renewalsInRange: number;
    churnCount: number;
  };
  packagesBreakdown: {
    packageId: string;
    packageName: string;
    shortLabel: string;
    durationMonths: number;
    count: number;
    revenue: number;
    isTopSeller: boolean;
  }[];
  revenueOverTime: {
    date: string;
    label: string;
    revenue: number;
    newRevenue: number;
    renewalRevenue: number;
  }[];
  packageDistribution: {
    name: string;
    shortLabel: string;
    value: number;
    revenue: number;
  }[];
}

const PRESETS: { id: DateRangePreset; label: string }[] = [
  { id: "today", label: "Today" },
  { id: "7d", label: "Last 7 Days" },
  { id: "30d", label: "Last 30 Days" },
  { id: "this_month", label: "This Month" },
  { id: "3m", label: "Last 3 Months" },
  { id: "custom", label: "Custom Range" },
];

const PIE_COLORS = ["#c8ff00", "#38bdf8", "#a855f7", "#f59e0b", "#10b981"];

export function AnalyticsWorkspace({
  initialData,
}: {
  initialData: AnalyticsPayload;
}) {
  const [data, setData] = useState<AnalyticsPayload>(initialData);
  const [preset, setPreset] = useState<DateRangePreset>(
    initialData.range.preset
  );
  const [customFrom, setCustomFrom] = useState(
    toDateInputValue(initialData.range.from)
  );
  const [customTo, setCustomTo] = useState(
    toDateInputValue(initialData.range.to)
  );
  const [chartType, setChartType] = useState<"bar" | "line">("bar");
  const [loading, setLoading] = useState(false);

  const loadAnalytics = useCallback(
    async (
      nextPreset: DateRangePreset,
      fromStr?: string,
      toStr?: string
    ) => {
      setLoading(true);
      try {
        const qs = new URLSearchParams({ preset: nextPreset });
        if (nextPreset === "custom" && fromStr && toStr) {
          qs.set("from", fromStr);
          qs.set("to", toStr);
        }
        const res = await fetch(`/api/analytics?${qs.toString()}`);
        if (!res.ok) throw new Error("Failed");
        const json: AnalyticsPayload = await res.json();
        setData(json);
      } catch {
        toast.error("Failed to update analytics");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  const handlePresetClick = (nextPreset: DateRangePreset) => {
    setPreset(nextPreset);
    if (nextPreset !== "custom") {
      loadAnalytics(nextPreset);
    }
  };

  const applyCustomRange = () => {
    if (!customFrom || !customTo) {
      toast.error("Select both start and end dates");
      return;
    }
    if (customFrom > customTo) {
      toast.error("Start date must be before end date");
      return;
    }
    loadAnalytics("custom", customFrom, customTo);
  };

  const { metrics } = data;

  return (
    <div className="space-y-8">
      {/* Header & Date Filter Bar */}
      <div className="flex flex-col gap-5 border-b border-border pb-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
              Performance Intelligence
            </p>
            <h1 className="font-display text-4xl sm:text-5xl tracking-wider text-foreground mt-1">
              REVENUE ANALYTICS
            </h1>
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <CalendarRange className="h-4 w-4 text-primary" />
            <span>
              {formatDateDisplay(data.range.from)} —{" "}
              {formatDateDisplay(data.range.to)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {PRESETS.map((p) => (
            <Button
              key={p.id}
              type="button"
              size="sm"
              variant={preset === p.id ? "default" : "outline"}
              onClick={() => handlePresetClick(p.id)}
              disabled={loading}
            >
              {p.label}
            </Button>
          ))}
        </div>

        {preset === "custom" && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 rounded-lg border border-border bg-card p-4">
            <div className="space-y-1 flex-1 sm:max-w-52">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                From Date
              </span>
              <DatePicker value={customFrom} onChange={setCustomFrom} />
            </div>
            <div className="space-y-1 flex-1 sm:max-w-52">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                To Date
              </span>
              <DatePicker value={customTo} onChange={setCustomTo} />
            </div>
            <Button type="button" onClick={applyCustomRange} disabled={loading}>
              Apply Range
            </Button>
          </div>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border-primary/25">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Total Revenue Collected</span>
              <DollarSign className="h-4 w-4 text-primary" />
            </CardDescription>
            <CardTitle className="font-display text-4xl text-primary">
              {formatCurrency(metrics.totalRevenue)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Across <strong className="text-foreground">{metrics.transactionCount}</strong>{" "}
              recorded transactions
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Students Overview</span>
              <Users className="h-4 w-4 text-sky-400" />
            </CardDescription>
            <CardTitle className="font-display text-4xl text-foreground">
              {metrics.activeStudents}{" "}
              <span className="text-lg font-sans font-normal text-muted-foreground">
                active / {metrics.totalStudents} total
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              <strong className="text-emerald-400">+{metrics.newStudentsInRange}</strong>{" "}
              new enrollments in selected range
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Avg Revenue / Student</span>
              <TrendingUp className="h-4 w-4 text-emerald-400" />
            </CardDescription>
            <CardTitle className="font-display text-4xl text-foreground">
              {formatCurrency(metrics.averageRevenuePerStudent)}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Average spend per paying member in range
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider">
              <span>Renewal Rate & Churn</span>
              <RefreshCw className="h-4 w-4 text-amber-400" />
            </CardDescription>
            <CardTitle className="font-display text-4xl text-foreground">
              {metrics.renewalRate}%
            </CardTitle>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              <strong className="text-foreground">{metrics.renewalsInRange}</strong>{" "}
              renewals
            </span>
            <span className="flex items-center gap-1 text-red-400">
              <TrendingDown className="h-3.5 w-3.5" />
              {metrics.churnCount} churned (unrenewed)
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Packages Sold Breakdown (Highest-selling highlighted) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl tracking-wider text-foreground">
            PACKAGES SOLD & REVENUE BY TIER
          </h2>
          <span className="text-xs text-muted-foreground">
            Top-selling package highlighted
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {data.packagesBreakdown.map((pkg) => (
            <Card
              key={pkg.packageId}
              className={
                pkg.isTopSeller
                  ? "border-primary bg-primary/5 shadow-[0_0_25px_-10px_rgba(200,255,0,0.45)]"
                  : ""
              }
            >
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant={pkg.isTopSeller ? "default" : "secondary"}>
                    {pkg.shortLabel}
                  </Badge>
                  {pkg.isTopSeller && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-primary">
                      <Award className="h-3.5 w-3.5" />
                      Top Seller
                    </span>
                  )}
                </div>
                <CardTitle className="font-display text-3xl mt-2">
                  {pkg.count}{" "}
                  <span className="text-sm font-sans font-normal text-muted-foreground">
                    sold
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-zinc-200">
                  {formatCurrency(pkg.revenue)}
                </p>
                <p className="text-[11px] text-muted-foreground">{pkg.packageName}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Revenue Over Time */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="font-display text-2xl tracking-wider flex items-center gap-2">
                <BarChart3 className="h-5 w-5 text-primary" />
                REVENUE OVER TIME
              </CardTitle>
              <CardDescription>
                Daily revenue collected in the selected period
              </CardDescription>
            </div>

            <div className="inline-flex rounded-md border border-border bg-[#0d0e12] p-0.5">
              <Button
                type="button"
                size="sm"
                variant={chartType === "bar" ? "default" : "ghost"}
                onClick={() => setChartType("bar")}
                className="h-7 px-2.5 text-xs"
              >
                Bar
              </Button>
              <Button
                type="button"
                size="sm"
                variant={chartType === "line" ? "default" : "ghost"}
                onClick={() => setChartType("line")}
                className="h-7 px-2.5 text-xs"
              >
                Line
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === "bar" ? (
                  <BarChart data={data.revenueOverTime}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#22252d" />
                    <XAxis
                      dataKey="label"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111216",
                        border: "1px solid #27272a",
                        borderRadius: "8px",
                        color: "#f4f4f5",
                      }}
                      formatter={(val) => [
                        formatCurrency(Number(val ?? 0)),
                        "Revenue",
                      ]}
                    />
                    <Bar dataKey="revenue" fill="#c8ff00" radius={[4, 4, 0, 0]} />
                  </BarChart>
                ) : (
                  <LineChart data={data.revenueOverTime}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#22252d" />
                    <XAxis
                      dataKey="label"
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      fontSize={11}
                      tickLine={false}
                      tickFormatter={(v) => `₹${v}`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "#111216",
                        border: "1px solid #27272a",
                        borderRadius: "8px",
                        color: "#f4f4f5",
                      }}
                      formatter={(val) => [
                        formatCurrency(Number(val ?? 0)),
                        "Revenue",
                      ]}
                    />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      stroke="#c8ff00"
                      strokeWidth={2.5}
                      dot={{ fill: "#c8ff00", r: 3 }}
                    />
                  </LineChart>
                )}
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Package Distribution Donut */}
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-2xl tracking-wider">
              PACKAGE MIX
            </CardTitle>
            <CardDescription>
              Share of packages sold in selected date range
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.packageDistribution.length === 0 ? (
              <div className="h-80 flex items-center justify-center text-sm text-muted-foreground">
                No package transactions in this date range.
              </div>
            ) : (
              <div className="space-y-4">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.packageDistribution}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={84}
                        paddingAngle={3}
                      >
                        {data.packageDistribution.map((entry, idx) => (
                          <Cell
                            key={entry.name}
                            fill={PIE_COLORS[idx % PIE_COLORS.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#111216",
                          border: "1px solid #27272a",
                          borderRadius: "8px",
                          color: "#f4f4f5",
                        }}
                        formatter={(val, name) => [
                          `${val} sold`,
                          String(name),
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2">
                  {data.packageDistribution.map((item, idx) => (
                    <div
                      key={item.name}
                      className="flex items-center justify-between text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{
                            backgroundColor:
                              PIE_COLORS[idx % PIE_COLORS.length],
                          }}
                        />
                        <span className="text-zinc-200">{item.name}</span>
                      </div>
                      <span className="font-semibold text-muted-foreground">
                        {item.value} ({formatCurrency(item.revenue)})
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
