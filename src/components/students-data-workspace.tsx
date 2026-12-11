"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { format } from "date-fns";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Clock,
  Download,
  Eye,
  IndianRupee,
  Loader2,
  MessageCircle,
  RefreshCw,
  Repeat,
  Search,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RenewDialog, type PackageOption } from "@/components/renew-dialog";
import { StudentProfileSheet } from "@/components/student-profile-sheet";
import { MonthSwitcher, PageHeader, StatTile } from "@/components/finance/shared";
import type { AlertState, ExpiryStudentItem } from "@/lib/gym-queries";
import type { MonthStudentRow, StudentsMonthData } from "@/lib/student-insights";
import {
  NEAR_EXPIRY_DAYS,
  courseLabel,
  genderLabel,
  studentStatusLabel,
  type StudentStatus,
} from "@/lib/constants";
import {
  cn,
  downloadCsv,
  formatCurrency,
  formatDateDisplay,
  formatMonthKey,
  shiftMonthKey,
} from "@/lib/utils";

const PAGE_SIZE = 50;

type Chip = "members" | "new" | "renewed" | "ending" | "paid";

const CHIPS: { key: Chip; label: string }[] = [
  { key: "members", label: "Members" },
  { key: "new", label: "New admissions" },
  { key: "renewed", label: "Renewals" },
  { key: "ending", label: "Plans ending" },
  { key: "paid", label: "Paid this month" },
];

function matchesChip(row: MonthStudentRow, chip: Chip) {
  switch (chip) {
    case "members":
      return row.isMember;
    case "new":
      return row.isNew;
    case "renewed":
      return Boolean(row.renewedOn);
    case "ending":
      return Boolean(row.planEndsOn);
    case "paid":
      return row.paidInMonth > 0;
  }
}

const shortDate = (iso: string) => format(new Date(iso), "d MMM");

function AlertBadge({ state }: { state: AlertState }) {
  if (state === "sent") {
    return (
      <Badge variant="success" className="whitespace-nowrap">
        <Check className="h-3 w-3" /> Sent
      </Badge>
    );
  }
  if (state === "failed") {
    return (
      <Badge variant="destructive" className="whitespace-nowrap">
        <X className="h-3 w-3" /> Failed
      </Badge>
    );
  }
  if (state === "pending") return <Badge variant="secondary">Sending…</Badge>;
  return <span className="text-xs text-muted-foreground">Not yet</span>;
}

function StatusBadge({ status, daysToExpiry }: { status: StudentStatus; daysToExpiry: number | null }) {
  if (status === "no_plan") return <Badge variant="outline">No plan</Badge>;
  if (status === "expired") {
    return (
      <Badge variant="destructive" className="whitespace-nowrap">
        Expired{daysToExpiry !== null ? ` (${Math.abs(daysToExpiry)}d)` : ""}
      </Badge>
    );
  }
  if (status === "near_expiry") {
    return (
      <Badge variant="warning" className="whitespace-nowrap">
        {daysToExpiry === 0 ? "Expires today" : `${daysToExpiry}d left`}
      </Badge>
    );
  }
  return <Badge variant="success">Active</Badge>;
}

function MonthActivity({ row }: { row: MonthStudentRow }) {
  const items: ReactNode[] = [];
  if (row.isNew) {
    items.push(
      <Badge key="new" variant="default">
        New
      </Badge>
    );
  }
  if (row.renewedOn) {
    items.push(
      <Badge key="renewed" variant="success" className="whitespace-nowrap">
        Renewed {shortDate(row.renewedOn)}
      </Badge>
    );
  }
  if (row.planEndsOn && row.planEndState) {
    const date = shortDate(row.planEndsOn);
    items.push(
      row.planEndState === "renewed" ? (
        <Badge key="end" variant="secondary" className="whitespace-nowrap">
          Plan ended {date} · renewed
        </Badge>
      ) : row.planEndState === "due" ? (
        <Badge key="end" variant="warning" className="whitespace-nowrap">
          Ends {date}
        </Badge>
      ) : (
        <Badge key="end" variant="destructive" className="whitespace-nowrap">
          Ended {date} · not renewed
        </Badge>
      )
    );
  }
  if (!row.isMember) {
    items.push(
      <Badge key="out" variant="outline" className="whitespace-nowrap">
        No plan this month
      </Badge>
    );
  }
  if (items.length === 0) {
    return <span className="text-xs text-muted-foreground">Continuing</span>;
  }
  return <div className="flex flex-wrap gap-1">{items}</div>;
}

interface StudentsDataWorkspaceProps {
  initialData: {
    nearExpiry: ExpiryStudentItem[];
    expired: ExpiryStudentItem[];
    monthly: StudentsMonthData;
  };
  packages: PackageOption[];
  currentMonth: string;
}

export function StudentsDataWorkspace({
  initialData,
  packages,
  currentMonth,
}: StudentsDataWorkspaceProps) {
  const [data, setData] = useState(initialData);
  const [month, setMonth] = useState(initialData.monthly.month);
  const [loading, setLoading] = useState(false);
  const requestId = useRef(0);

  const [chip, setChip] = useState<Chip>("members");
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Quick renew dialog state
  const [renewTarget, setRenewTarget] = useState<{
    id: string;
    name: string;
    currentExpiry: string | null;
    currentPackageId?: string | null;
  } | null>(null);
  const [renewOpen, setRenewOpen] = useState(false);

  // Profile drawer state
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const load = useCallback(async (nextMonth: string) => {
    const id = ++requestId.current;
    setLoading(true);
    try {
      const res = await fetch(`/api/students-data?month=${encodeURIComponent(nextMonth)}`);
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      if (id === requestId.current) setData(json);
    } catch {
      if (id === requestId.current) toast.error("Could not load students data");
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  const changeMonth = (next: string) => {
    setMonth(next);
    setVisibleCount(PAGE_SIZE);
    load(next);
  };

  const refresh = () => load(month);

  const openRenew = (row: { id: string; name: string; expiryDate: string | null; packageId: string | null }) => {
    setRenewTarget({
      id: row.id,
      name: row.name,
      currentExpiry: row.expiryDate,
      currentPackageId: row.packageId,
    });
    setRenewOpen(true);
  };

  const openProfile = (id: string) => {
    setProfileStudentId(id);
    setProfileOpen(true);
  };

  const { monthly, nearExpiry, expired } = data;
  const summary = monthly.summary;
  const monthLabel = formatMonthKey(monthly.month);
  const monthShort = formatMonthKey(monthly.month, "MMM");

  const chipCounts = useMemo(() => {
    const counts = {} as Record<Chip, number>;
    for (const c of CHIPS) counts[c.key] = monthly.rows.filter((r) => matchesChip(r, c.key)).length;
    return counts;
  }, [monthly.rows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return monthly.rows.filter(
      (r) =>
        matchesChip(r, chip) &&
        (!q ||
          r.name.toLowerCase().includes(q) ||
          r.phone.toLowerCase().includes(q) ||
          r.email.toLowerCase().includes(q))
    );
  }, [monthly.rows, chip, search]);

  const visibleRows = filteredRows.slice(0, visibleCount);
  const filteredPaid = filteredRows.reduce((sum, r) => sum + r.paidInMonth, 0);
  const filteredDues = filteredRows.reduce((sum, r) => sum + r.outstanding, 0);

  const exportCsv = () => {
    if (filteredRows.length === 0) {
      toast.error("Nothing to export for this view");
      return;
    }
    const chipLabel = CHIPS.find((c) => c.key === chip)?.label ?? "students";
    downloadCsv(
      `students-${monthly.month}-${chipLabel.toLowerCase().replace(/\s+/g, "-")}.csv`,
      [
        "Name",
        "Phone",
        "Email",
        "Age",
        "Gender",
        "Course",
        "Package",
        "Joined",
        "Expiry",
        "Status",
        "New this month",
        "Renewed on",
        "Plan ends on",
        "Plan end status",
        "Paid in month (INR)",
        "Dues now (INR)",
      ],
      filteredRows.map((r) => [
        r.name,
        r.phone,
        r.email,
        r.age,
        genderLabel(r.gender),
        courseLabel(r.course),
        r.packageName ?? "",
        format(new Date(r.joinedDate), "yyyy-MM-dd"),
        r.expiryDate ? format(new Date(r.expiryDate), "yyyy-MM-dd") : "",
        studentStatusLabel(r.status),
        r.isNew ? "Yes" : "No",
        r.renewedOn ? format(new Date(r.renewedOn), "yyyy-MM-dd") : "",
        r.planEndsOn ? format(new Date(r.planEndsOn), "yyyy-MM-dd") : "",
        r.planEndState ?? "",
        r.paidInMonth,
        r.outstanding,
      ])
    );
  };

  const renderExpiryTable = (items: ExpiryStudentItem[], mode: "near" | "expired") => (
    <div className="rounded-lg border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Student</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Package</TableHead>
            <TableHead>Expiry Date</TableHead>
            <TableHead>{mode === "near" ? "Days Remaining" : "Days Overdue"}</TableHead>
            <TableHead>Pending</TableHead>
            <TableHead>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="h-3 w-3" /> Alert
              </span>
            </TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow>
              <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                No members in this category right now.
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => {
              const overdueDays = Math.abs(item.daysDelta);
              return (
                <TableRow key={item.id}>
                  <TableCell>
                    <p className="font-semibold text-foreground whitespace-nowrap">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{courseLabel(item.course)}</p>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs space-y-0.5">
                      <p className="text-zinc-200 whitespace-nowrap">{item.phone}</p>
                      <p className="text-muted-foreground">{item.email}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{item.packageName}</Badge>
                  </TableCell>
                  <TableCell className="text-zinc-200 whitespace-nowrap">
                    {formatDateDisplay(item.expiryDate)}
                  </TableCell>
                  <TableCell>
                    {mode === "near" ? (
                      <Badge variant="warning">
                        {item.daysDelta === 0
                          ? "Expires Today"
                          : `${item.daysDelta} day${item.daysDelta === 1 ? "" : "s"} left`}
                      </Badge>
                    ) : (
                      <Badge variant="destructive">
                        {overdueDays} day{overdueDays === 1 ? "" : "s"} overdue
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {item.pendingAmount > 0 ? (
                      <span className="font-semibold text-amber-300">
                        {formatCurrency(item.pendingAmount)}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Nil</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <AlertBadge state={item.alertState} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() =>
                          openRenew({
                            id: item.id,
                            name: item.name,
                            expiryDate: item.expiryDate,
                            packageId: item.packageId,
                          })
                        }
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Renew
                      </Button>
                      <Button type="button" variant="outline" size="sm" onClick={() => openProfile(item.id)}>
                        <Eye className="h-3.5 w-3.5" />
                        Profile
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Members · Month-wise" title="STUDENTS DATA">
        {month !== currentMonth && (
          <Button type="button" variant="ghost" size="sm" onClick={() => changeMonth(currentMonth)}>
            This month
          </Button>
        )}
        <MonthSwitcher
          month={month}
          onChange={changeMonth}
          disabled={loading}
          maxMonth={shiftMonthKey(currentMonth, 3)}
        />
        <Button type="button" variant="outline" size="sm" onClick={refresh} disabled={loading}>
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          Refresh
        </Button>
      </PageHeader>

      {/* Summary: the selected month */}
      <section className="space-y-3" aria-label={`${monthLabel} summary`}>
        <h2 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
          {monthLabel}
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-3 sm:gap-4">
          <StatTile label="Members" value={summary.members} icon={Users} hint={`Had an active plan in ${monthShort}`} />
          <StatTile
            label="New admissions"
            value={summary.newAdmissions}
            icon={UserPlus}
            tone="primary"
            hint={`Joined in ${monthShort}`}
          />
          <StatTile label="Renewals" value={summary.renewals} icon={Repeat} hint={`Renewed in ${monthShort}`} />
          <StatTile
            label="Plans ending"
            value={summary.plansEnding}
            icon={CalendarClock}
            hint={
              summary.plansEnding === 0
                ? `None end in ${monthShort}`
                : [
                    `${summary.plansEndingRenewed} renewed`,
                    summary.plansEndingDue ? `${summary.plansEndingDue} due` : null,
                    summary.plansEndingLapsed ? `${summary.plansEndingLapsed} not renewed` : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")
            }
          />
          <StatTile
            label="Fees collected"
            value={formatCurrency(summary.collected)}
            icon={IndianRupee}
            tone="good"
            className="col-span-2 sm:col-span-1"
            hint={`${summary.payers} student${summary.payers === 1 ? "" : "s"} paid in ${monthShort}`}
          />
        </div>
      </section>

      {/* Summary: right now */}
      <section className="space-y-3" aria-label="Current status">
        <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">Right now</h2>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
          <StatTile
            label="Active members"
            value={summary.activeNow}
            icon={UserCheck}
            hint={`Out of ${summary.totalStudents} students`}
          />
          <StatTile
            label="Pending dues"
            value={formatCurrency(summary.pendingDues)}
            icon={Wallet}
            tone={summary.pendingDues > 0 ? "warning" : "default"}
            hint={
              <Link href="/payments" className="hover:text-primary hover:underline underline-offset-4">
                {summary.studentsWithDues} student{summary.studentsWithDues === 1 ? "" : "s"} owe fees →
              </Link>
            }
          />
          <StatTile
            label={`Expiring in ${NEAR_EXPIRY_DAYS} days`}
            value={nearExpiry.length}
            icon={Clock}
            tone={nearExpiry.length > 0 ? "warning" : "default"}
            hint="WhatsApp reminder is automatic"
          />
          <StatTile
            label="Expired"
            value={expired.length}
            icon={AlertTriangle}
            tone={expired.length > 0 ? "bad" : "default"}
            hint="Plan ended, not renewed"
          />
        </div>
      </section>

      <Tabs defaultValue="month" className="w-full">
        <TabsList>
          <TabsTrigger value="month">
            <Users className="h-4 w-4" />
            {monthShort} register ({summary.members})
          </TabsTrigger>
          <TabsTrigger value="near-expiry">
            <Clock className="h-4 w-4" />
            Near Expiry ({nearExpiry.length})
          </TabsTrigger>
          <TabsTrigger value="expired">
            <AlertTriangle className="h-4 w-4" />
            Expired ({expired.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="month">
          <Card>
            <CardHeader className="gap-4">
              <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3">
                <div className="space-y-1">
                  <CardTitle className="font-display text-2xl tracking-wider">
                    {monthLabel.toUpperCase()} REGISTER
                  </CardTitle>
                  <CardDescription>
                    Every student who had an active plan in {monthLabel}, and what happened that month.
                  </CardDescription>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto">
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
                  <Button type="button" variant="outline" onClick={exportCsv}>
                    <Download className="h-4 w-4" />
                    Export CSV
                  </Button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="Filter students">
                {CHIPS.map((c) => {
                  const active = chip === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setChip(c.key);
                        setVisibleCount(PAGE_SIZE);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors",
                        active
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-[#0d0e12] text-zinc-300 hover:border-zinc-600"
                      )}
                    >
                      {c.label}
                      <span className={cn("tabular-nums", active ? "text-primary-foreground/80" : "text-muted-foreground")}>
                        {chipCounts[c.key]}
                      </span>
                    </button>
                  );
                })}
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
                      <TableHead>Phone</TableHead>
                      <TableHead>Package</TableHead>
                      <TableHead>In {monthShort}</TableHead>
                      <TableHead>Expiry</TableHead>
                      <TableHead className="text-right">Paid in {monthShort}</TableHead>
                      <TableHead className="text-right">Dues now</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRows.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="h-28 text-center text-muted-foreground">
                          {search
                            ? "No students match your search."
                            : `No students in this list for ${monthLabel}.`}
                        </TableCell>
                      </TableRow>
                    ) : (
                      visibleRows.map((row) => (
                        <TableRow key={row.id}>
                          <TableCell>
                            <p className="font-semibold text-foreground whitespace-nowrap">{row.name}</p>
                            <p className="text-xs text-muted-foreground whitespace-nowrap">
                              {courseLabel(row.course)} · Age {row.age}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs text-zinc-200 whitespace-nowrap">{row.phone}</TableCell>
                          <TableCell>
                            {row.packageName ? (
                              <Badge variant="secondary" className="whitespace-nowrap">
                                {row.packageName}
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="min-w-40">
                            <MonthActivity row={row} />
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <p className="text-xs text-zinc-300 whitespace-nowrap">
                                {row.expiryDate ? formatDateDisplay(row.expiryDate) : "—"}
                              </p>
                              <StatusBadge status={row.status} daysToExpiry={row.daysToExpiry} />
                            </div>
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">
                            {row.paidInMonth > 0 ? (
                              <span className="font-semibold text-emerald-400">
                                {formatCurrency(row.paidInMonth)}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right whitespace-nowrap tabular-nums">
                            {row.outstanding > 0 ? (
                              <span className="font-semibold text-amber-300">
                                {formatCurrency(row.outstanding)}
                              </span>
                            ) : (
                              <span className="text-xs text-muted-foreground">Nil</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-2">
                              {row.status !== "active" && (
                                <Button type="button" size="sm" onClick={() => openRenew(row)}>
                                  <RefreshCw className="h-3.5 w-3.5" />
                                  Renew
                                </Button>
                              )}
                              <Button type="button" variant="outline" size="sm" onClick={() => openProfile(row.id)}>
                                <Eye className="h-3.5 w-3.5" />
                                Profile
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-muted-foreground">
                <p>
                  Showing <strong className="text-foreground">{visibleRows.length}</strong> of{" "}
                  <strong className="text-foreground">{filteredRows.length}</strong> students · Paid{" "}
                  <strong className="text-emerald-400">{formatCurrency(filteredPaid)}</strong> · Dues{" "}
                  <strong className="text-amber-300">{formatCurrency(filteredDues)}</strong>
                </p>
                {filteredRows.length > visibleRows.length && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                  >
                    Show {Math.min(PAGE_SIZE, filteredRows.length - visibleRows.length)} more
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="near-expiry">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-2xl tracking-wider">
                EXPIRING WITHIN {NEAR_EXPIRY_DAYS} DAYS
              </CardTitle>
              <CardDescription>
                A WhatsApp reminder is sent to you automatically {NEAR_EXPIRY_DAYS} days before each plan expires.
              </CardDescription>
            </CardHeader>
            <CardContent>{renderExpiryTable(nearExpiry, "near")}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expired">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-2xl tracking-wider">EXPIRED MEMBERSHIPS</CardTitle>
              <CardDescription>
                All members whose package expiry date has already passed. You get a WhatsApp alert when each plan expires.
              </CardDescription>
            </CardHeader>
            <CardContent>{renderExpiryTable(expired, "expired")}</CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <RenewDialog
        open={renewOpen}
        onOpenChange={setRenewOpen}
        student={renewTarget}
        packages={packages}
        onRenewed={refresh}
      />

      <StudentProfileSheet
        studentId={profileStudentId}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        packages={packages}
        onUpdated={refresh}
      />
    </div>
  );
}
