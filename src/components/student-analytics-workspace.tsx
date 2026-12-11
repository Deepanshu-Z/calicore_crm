"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { format } from "date-fns";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Download,
  Eye,
  IndianRupee,
  Loader2,
  ReceiptIndianRupee,
  Repeat,
  RotateCcw,
  Search,
  Table2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageHeader, StatTile } from "@/components/finance/shared";
import { StudentProfileSheet } from "@/components/student-profile-sheet";
import type { PackageOption } from "@/components/renew-dialog";
import type {
  AnalyticsBreakdownItem,
  StudentAnalyticsData,
  StudentAnalyticsFilters,
} from "@/lib/student-insights";
import {
  AGE_GROUPS,
  COURSE_OPTIONS,
  GENDER_OPTIONS,
  NEAR_EXPIRY_DAYS,
  STUDENT_STATUS_OPTIONS,
  ageGroupLabel,
  courseLabel,
  genderLabel,
  studentStatusLabel,
  type StudentStatus,
} from "@/lib/constants";
import { cn, downloadCsv, formatCurrency, formatDateDisplay } from "@/lib/utils";

// Validated palette (dataviz validator, dark surface #111216): categorical slots 1-2.
const SERIES = { admissions: "#338ced", renewals: "#e76624" };
const BAR = "#338ced";
const GRID = "#22252d";
const AXIS = "#71717a";
const tooltipStyle = {
  backgroundColor: "#111216",
  border: "1px solid #27272a",
  borderRadius: "8px",
  color: "#f4f4f5",
};

const PAGE_SIZE = 50;
const MONTHS = Array.from({ length: 12 }, (_, i) => ({
  value: String(i + 1),
  label: format(new Date(2000, i, 1), "MMMM"),
}));

function defaultFilters(): StudentAnalyticsFilters {
  return {
    year: new Date().getFullYear(),
    month: null,
    course: "all",
    gender: "all",
    ageGroup: "all",
    packageId: "all",
    status: "all",
    payment: "all",
  };
}

function toQuery(f: StudentAnalyticsFilters) {
  return new URLSearchParams({
    year: f.year === null ? "all" : String(f.year),
    month: f.month === null ? "all" : String(f.month),
    course: f.course,
    gender: f.gender,
    ageGroup: f.ageGroup,
    packageId: f.packageId,
    status: f.status,
    payment: f.payment,
  }).toString();
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1 min-w-0">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-zinc-500">{label}</p>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="h-9 w-full text-xs" aria-label={label}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function StatusBadge({ status, daysToExpiry }: { status: StudentStatus; daysToExpiry: number | null }) {
  if (status === "no_plan") return <Badge variant="outline">No plan</Badge>;
  if (status === "expired") return <Badge variant="destructive">Expired</Badge>;
  if (status === "near_expiry") {
    return (
      <Badge variant="warning" className="whitespace-nowrap">
        {daysToExpiry === 0 ? "Expires today" : `${daysToExpiry}d left`}
      </Badge>
    );
  }
  return <Badge variant="success">Active</Badge>;
}

function BreakdownCard({
  title,
  items,
  total,
  activeKey,
  onSelect,
  showCollected,
}: {
  title: string;
  items: AnalyticsBreakdownItem[];
  total: number;
  activeKey?: string;
  onSelect?: (key: string) => void;
  showCollected?: boolean;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="font-display text-lg tracking-wider">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {total === 0 || items.length === 0 ? (
          <p className="text-sm text-muted-foreground">No students for these filters.</p>
        ) : (
          <ul className="space-y-1.5">
            {items.map((item) => {
              const share = total ? (item.count / total) * 100 : 0;
              const active = activeKey === item.key;
              const selectable = Boolean(onSelect) && item.key !== "__none";
              const body = (
                <>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className={cn("truncate", active ? "font-semibold text-primary" : "text-zinc-200")}>
                      {item.label}
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">{item.count}</span> · {Math.round(share)}%
                      {showCollected && item.collected > 0 ? ` · ${formatCurrency(item.collected)}` : ""}
                    </span>
                  </div>
                  <div className="mt-1 h-2 rounded-full bg-[#1a1c22]">
                    <div
                      className="h-2 rounded-full"
                      style={{
                        width: `${item.count ? Math.max(1.5, share) : 0}%`,
                        backgroundColor: BAR,
                      }}
                    />
                  </div>
                </>
              );
              return (
                <li key={item.key}>
                  {selectable ? (
                    <button
                      type="button"
                      onClick={() => onSelect?.(item.key)}
                      aria-pressed={active}
                      title={active ? "Click to clear this filter" : `Show only ${item.label}`}
                      className="w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="px-2 py-1.5">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

export function StudentAnalyticsWorkspace({
  initialData,
  packages,
}: {
  initialData: StudentAnalyticsData;
  packages: PackageOption[];
}) {
  const [data, setData] = useState(initialData);
  const [filters, setFilters] = useState<StudentAnalyticsFilters>(initialData.filters);
  const [loading, setLoading] = useState(false);
  const [showTrendTable, setShowTrendTable] = useState(false);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const requestId = useRef(0);

  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const load = useCallback(async (next: StudentAnalyticsFilters) => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/student-analytics?${toQuery(next)}`);
      if (!res.ok) throw new Error("Failed");
      const json = (await res.json()) as StudentAnalyticsData;
      if (id === requestId.current) setData(json);
    } catch {
      if (id === requestId.current) toast.error("Could not load student analytics");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  const apply = (requested: StudentAnalyticsFilters) => {
    const next = requested.year === null ? { ...requested, month: null } : requested;
    setFilters(next);
    setVisibleCount(PAGE_SIZE);
    load(next);
  };
  const update = (patch: Partial<StudentAnalyticsFilters>) => apply({ ...filters, ...patch });
  /** Breakdown rows act as filters: click to apply, click again to clear. */
  const toggle = (key: "course" | "gender" | "ageGroup" | "packageId" | "status", value: string) => {
    const next = { ...filters };
    next[key] = filters[key] === value ? "all" : value;
    apply(next);
  };

  const defaults = defaultFilters();
  const isDefault = toQuery(filters) === toQuery(defaults);

  const yearOptions = useMemo(() => {
    const years = new Set(data.availableYears);
    if (filters.year !== null) years.add(filters.year);
    return [
      { value: "all", label: "All time" },
      ...Array.from(years)
        .sort((a, b) => b - a)
        .map((y) => ({ value: String(y), label: String(y) })),
    ];
  }, [data.availableYears, filters.year]);

  const { kpis, breakdowns, trend, periodLabel } = data;
  const highlightMonth =
    data.filters.year !== null && data.filters.month
      ? `${data.filters.year}-${String(data.filters.month).padStart(2, "0")}`
      : null;

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.rows;
    return data.rows.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q)
    );
  }, [data.rows, search]);
  const visibleRows = filteredRows.slice(0, visibleCount);

  const exportCsv = () => {
    if (filteredRows.length === 0) {
      toast.error("No students to export for these filters");
      return;
    }
    downloadCsv(
      `students-analytics-${periodLabel.toLowerCase().replace(/\s+/g, "-")}.csv`,
      [
        "Name",
        "Phone",
        "Email",
        "Age",
        "Age group",
        "Gender",
        "Course",
        "Package",
        "Joined",
        "Expiry",
        "Status",
        `Renewals (${periodLabel})`,
        `Paid (${periodLabel}) INR`,
        "Dues now INR",
      ],
      filteredRows.map((r) => [
        r.name,
        r.phone,
        r.email,
        r.age,
        ageGroupLabel(r.ageGroup),
        genderLabel(r.gender),
        courseLabel(r.course),
        r.packageName ?? "",
        format(new Date(r.joinedDate), "yyyy-MM-dd"),
        r.expiryDate ? format(new Date(r.expiryDate), "yyyy-MM-dd") : "",
        studentStatusLabel(r.status),
        r.renewalsInPeriod,
        r.paidInPeriod,
        r.outstanding,
      ])
    );
  };

  const trendTotals = trend.reduce(
    (acc, t) => ({ admissions: acc.admissions + t.admissions, renewals: acc.renewals + t.renewals }),
    { admissions: 0, renewals: 0 }
  );

  return (
    <div className="space-y-6">
      <PageHeader eyebrow="Members · Insights" title="STUDENTS ANALYTICS">
        <Button type="button" variant="outline" size="sm" onClick={exportCsv}>
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </Button>
      </PageHeader>

      {/* Filters: one row on wide screens */}
      <Card>
        <CardContent className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-[repeat(8,minmax(0,1fr))_auto] gap-3 items-end">
            <FilterSelect
              label="Year"
              value={filters.year === null ? "all" : String(filters.year)}
              onChange={(v) => update({ year: v === "all" ? null : Number(v), month: v === "all" ? null : filters.month })}
              options={yearOptions}
            />
            <FilterSelect
              label="Month"
              value={filters.month === null ? "all" : String(filters.month)}
              onChange={(v) => update({ month: v === "all" ? null : Number(v) })}
              options={[{ value: "all", label: "Whole year" }, ...MONTHS]}
              disabled={filters.year === null}
            />
            <FilterSelect
              label="Course"
              value={filters.course}
              onChange={(v) => update({ course: v })}
              options={[
                { value: "all", label: "All courses" },
                ...COURSE_OPTIONS.map((c) => ({ value: c.value, label: c.label })),
                { value: "none", label: "Not set" },
              ]}
            />
            <FilterSelect
              label="Gender"
              value={filters.gender}
              onChange={(v) => update({ gender: v })}
              options={[
                { value: "all", label: "All genders" },
                ...GENDER_OPTIONS.map((g) => ({ value: g.value, label: g.label })),
                { value: "none", label: "Not set" },
              ]}
            />
            <FilterSelect
              label="Age group"
              value={filters.ageGroup}
              onChange={(v) => update({ ageGroup: v })}
              options={[{ value: "all", label: "All ages" }, ...AGE_GROUPS.map((g) => ({ value: g.value, label: g.label }))]}
            />
            <FilterSelect
              label="Package"
              value={filters.packageId}
              onChange={(v) => update({ packageId: v })}
              options={[{ value: "all", label: "All packages" }, ...packages.map((p) => ({ value: p.id, label: p.name }))]}
            />
            <FilterSelect
              label="Status"
              value={filters.status}
              onChange={(v) => update({ status: v })}
              options={[
                { value: "all", label: "Any status" },
                ...STUDENT_STATUS_OPTIONS.map((s) => ({
                  value: s.value,
                  label: s.value === "near_expiry" ? `${s.label} (≤${NEAR_EXPIRY_DAYS} days)` : s.label,
                })),
              ]}
            />
            <FilterSelect
              label="Payment"
              value={filters.payment}
              onChange={(v) => update({ payment: v })}
              options={[
                { value: "all", label: "Any" },
                { value: "paid", label: "Fully paid" },
                { value: "dues", label: "Has dues" },
              ]}
            />
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-9 col-span-2 sm:col-span-1"
              disabled={isDefault}
              onClick={() => apply(defaultFilters())}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
          <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
            {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
            <span>
              <strong className="text-foreground">{kpis.students}</strong> of {data.totalStudents} students ·{" "}
              {periodLabel === "All time" ? "all time" : `active in ${periodLabel}`}. Status and dues are as of today.
            </span>
          </p>
        </CardContent>
      </Card>

      {/* KPIs */}
      <div className={cn("grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3 sm:gap-4 transition-opacity", loading && "opacity-60")}>
        <StatTile label="Students" value={kpis.students} icon={Users} hint={`${kpis.activeNow} active right now`} />
        <StatTile
          label="New admissions"
          value={kpis.newAdmissions}
          icon={UserPlus}
          tone="primary"
          hint={periodLabel === "All time" ? "All admissions" : `Joined in ${periodLabel}`}
        />
        <StatTile
          label="Renewals"
          value={kpis.renewals}
          icon={Repeat}
          hint={periodLabel === "All time" ? "All renewals" : `In ${periodLabel}`}
        />
        <StatTile
          label="Fees collected"
          value={formatCurrency(kpis.collected)}
          icon={IndianRupee}
          tone="good"
          hint={periodLabel === "All time" ? "All payments received" : `Received in ${periodLabel}`}
        />
        <StatTile
          label="Pending dues"
          value={formatCurrency(kpis.pendingDues)}
          icon={Wallet}
          tone={kpis.pendingDues > 0 ? "warning" : "default"}
          hint={`${kpis.studentsWithDues} student${kpis.studentsWithDues === 1 ? "" : "s"} owe fees today`}
        />
        <StatTile
          label="Avg. fee per plan"
          value={kpis.avgFee === null ? "—" : formatCurrency(kpis.avgFee)}
          icon={ReceiptIndianRupee}
          hint={`${kpis.plansBilled} plan${kpis.plansBilled === 1 ? "" : "s"} sold, after discounts`}
        />
      </div>

      {/* Trend */}
      <Card className={cn("transition-opacity", loading && "opacity-60")}>
        <CardHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <CardTitle className="font-display text-xl tracking-wider">ADMISSIONS & RENEWALS</CardTitle>
            <CardDescription>
              {data.filters.year === null ? "Last 12 months" : `${data.filters.year}, month by month`}
              {highlightMonth ? " · selected month highlighted" : ""}
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setShowTrendTable((v) => !v)}
            aria-pressed={showTrendTable}
          >
            {showTrendTable ? <BarChart3 className="h-3.5 w-3.5" /> : <Table2 className="h-3.5 w-3.5" />}
            {showTrendTable ? "Chart" : "Table"}
          </Button>
        </CardHeader>
        <CardContent>
          {showTrendTable ? (
            <div className="rounded-lg border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>Month</TableHead>
                    <TableHead className="text-right">New admissions</TableHead>
                    <TableHead className="text-right">Renewals</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trend.map((t) => (
                    <TableRow key={t.month} className={cn(highlightMonth === t.month && "bg-primary/5")}>
                      <TableCell>{t.label}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.admissions}</TableCell>
                      <TableCell className="text-right tabular-nums">{t.renewals}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="hover:bg-transparent font-semibold">
                    <TableCell>Total</TableCell>
                    <TableCell className="text-right tabular-nums">{trendTotals.admissions}</TableCell>
                    <TableCell className="text-right tabular-nums">{trendTotals.renewals}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trend} barGap={2} barCategoryGap="24%" margin={{ top: 8, left: 0, right: 4 }}>
                  <CartesianGrid stroke={GRID} vertical={false} />
                  <XAxis dataKey="label" stroke={AXIS} fontSize={11} tickLine={false} />
                  <YAxis
                    stroke={AXIS}
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    allowDecimals={false}
                    width={32}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(255,255,255,0.04)" }}
                    contentStyle={tooltipStyle}
                    labelStyle={{ color: "#f4f4f5", fontWeight: 600 }}
                  />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 12 }}
                    formatter={(value) => <span className="text-zinc-300">{value}</span>}
                  />
                  <Bar dataKey="admissions" name="New admissions" fill={SERIES.admissions} radius={[4, 4, 0, 0]} maxBarSize={28}>
                    {trend.map((t) => (
                      <Cell key={t.month} fillOpacity={highlightMonth && t.month !== highlightMonth ? 0.35 : 1} />
                    ))}
                  </Bar>
                  <Bar dataKey="renewals" name="Renewals" fill={SERIES.renewals} radius={[4, 4, 0, 0]} maxBarSize={28}>
                    {trend.map((t) => (
                      <Cell key={t.month} fillOpacity={highlightMonth && t.month !== highlightMonth ? 0.35 : 1} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Breakdowns: click a row to filter by it */}
      <div className={cn("grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 transition-opacity", loading && "opacity-60")}>
        <BreakdownCard
          title="BY COURSE"
          items={breakdowns.course}
          total={kpis.students}
          activeKey={filters.course}
          onSelect={(k) => toggle("course", k)}
          showCollected
        />
        <BreakdownCard
          title="BY PACKAGE"
          items={breakdowns.package}
          total={kpis.students}
          activeKey={filters.packageId}
          onSelect={(k) => toggle("packageId", k)}
          showCollected
        />
        <BreakdownCard
          title="BY STATUS (TODAY)"
          items={breakdowns.status}
          total={kpis.students}
          activeKey={filters.status}
          onSelect={(k) => toggle("status", k)}
        />
        <BreakdownCard
          title="BY GENDER"
          items={breakdowns.gender}
          total={kpis.students}
          activeKey={filters.gender}
          onSelect={(k) => toggle("gender", k)}
        />
        <BreakdownCard
          title="BY AGE GROUP"
          items={breakdowns.ageGroup}
          total={kpis.students}
          activeKey={filters.ageGroup}
          onSelect={(k) => toggle("ageGroup", k)}
        />
        <Card className="flex flex-col justify-center">
          <CardContent className="p-5 text-sm text-muted-foreground space-y-2">
            <p className="font-semibold text-zinc-200">Tips</p>
            <p>Click any row in these lists to filter the whole page by it. Click it again to clear it.</p>
            <p>Amounts next to courses and packages are fees received in the selected period.</p>
          </CardContent>
        </Card>
      </div>

      {/* Students table */}
      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-end sm:justify-between space-y-0">
          <div className="space-y-1">
            <CardTitle className="font-display text-xl tracking-wider">STUDENTS</CardTitle>
            <CardDescription>
              {filteredRows.length} student{filteredRows.length === 1 ? "" : "s"} matching your filters
            </CardDescription>
          </div>
          <div className="relative sm:w-64">
            <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setVisibleCount(PAGE_SIZE);
              }}
              placeholder="Search name, phone, email..."
              className="pl-9"
              aria-label="Search students"
            />
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="relative rounded-lg border border-border overflow-hidden">
            {loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                <Loader2 className="h-6 w-6 animate-spin text-primary" />
              </div>
            )}
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Student</TableHead>
                  <TableHead>Gender / Age</TableHead>
                  <TableHead>Package</TableHead>
                  <TableHead>Joined</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Paid ({periodLabel})</TableHead>
                  <TableHead className="text-right">Dues now</TableHead>
                  <TableHead className="text-right">Profile</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                      No students match these filters.
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell>
                        <p className="font-semibold text-foreground whitespace-nowrap">{r.name}</p>
                        <p className="text-xs text-muted-foreground whitespace-nowrap">
                          {courseLabel(r.course)} · {r.phone}
                        </p>
                      </TableCell>
                      <TableCell className="text-xs text-zinc-300 whitespace-nowrap">
                        {genderLabel(r.gender)} · {r.age}
                      </TableCell>
                      <TableCell>
                        {r.packageName ? (
                          <Badge variant="secondary" className="whitespace-nowrap">
                            {r.packageName}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-xs text-zinc-300 whitespace-nowrap">
                        {formatDateDisplay(r.joinedDate)}
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <p className="text-xs text-zinc-300 whitespace-nowrap">
                            {r.expiryDate ? formatDateDisplay(r.expiryDate) : "—"}
                          </p>
                          <StatusBadge status={r.status} daysToExpiry={r.daysToExpiry} />
                        </div>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {r.paidInPeriod > 0 ? (
                          <span className="font-semibold text-emerald-400">{formatCurrency(r.paidInPeriod)}</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap tabular-nums">
                        {r.outstanding > 0 ? (
                          <span className="font-semibold text-amber-300">{formatCurrency(r.outstanding)}</span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Nil</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setProfileStudentId(r.id);
                            setProfileOpen(true);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Profile
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          {filteredRows.length > visibleRows.length && (
            <div className="flex justify-center">
              <Button type="button" variant="outline" size="sm" onClick={() => setVisibleCount(filteredRows.length)}>
                Show all {filteredRows.length} students
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <StudentProfileSheet
        studentId={profileStudentId}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        packages={packages}
        onUpdated={() => load(filters)}
      />
    </div>
  );
}
