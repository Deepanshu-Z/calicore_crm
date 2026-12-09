"use client";

import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardDescription, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { FEE_STATUS_LABELS, PAYMENT_METHOD_OPTIONS, type FeeStatus } from "@/lib/constants";
import { cn, formatMonthKey, shiftMonthKey } from "@/lib/utils";

export function PageHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow: string;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">{eyebrow}</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-wider text-foreground mt-1">
          {title}
        </h1>
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

const TONES = {
  default: { card: "", value: "text-foreground", icon: "text-primary" },
  primary: { card: "border-primary/30", value: "text-primary", icon: "text-primary" },
  good: { card: "border-emerald-500/25 bg-emerald-500/5", value: "text-emerald-400", icon: "text-emerald-400" },
  warning: { card: "border-amber-500/25 bg-amber-500/5", value: "text-amber-300", icon: "text-amber-300" },
  bad: { card: "border-red-500/25 bg-red-500/5", value: "text-red-400", icon: "text-red-400" },
} as const;

export function StatTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const t = TONES[tone];
  return (
    <Card className={cn(t.card, className)}>
      <CardHeader className="pb-2 p-4 sm:p-5 sm:pb-2">
        <CardDescription className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider">
          <span>{label}</span>
          {Icon && <Icon className={cn("h-4 w-4 shrink-0", t.icon)} />}
        </CardDescription>
        <CardTitle className={cn("font-display text-3xl sm:text-4xl break-words", t.value)}>
          {value}
        </CardTitle>
      </CardHeader>
      {hint && (
        <CardContent className="px-4 pb-4 sm:px-5 sm:pb-5">
          <div className="text-xs text-muted-foreground">{hint}</div>
        </CardContent>
      )}
    </Card>
  );
}

export function MonthSwitcher({
  month,
  onChange,
  disabled,
  maxMonth,
}: {
  month: string;
  onChange: (month: string) => void;
  disabled?: boolean;
  /** Optional upper bound ("YYYY-MM"); the next button is disabled at or past it. */
  maxMonth?: string;
}) {
  const atMax = maxMonth ? month >= maxMonth : false;
  return (
    <div className="inline-flex items-center rounded-md border border-border bg-[#0d0e12]">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Previous month"
        disabled={disabled}
        onClick={() => onChange(shiftMonthKey(month, -1))}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="min-w-32 px-2 text-center text-sm font-semibold text-foreground">
        {formatMonthKey(month)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        aria-label="Next month"
        disabled={disabled || atMax}
        onClick={() => onChange(shiftMonthKey(month, 1))}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}

export function FeeStatusBadge({ status, overdue }: { status: FeeStatus; overdue?: boolean }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Badge
        variant={status === "paid" ? "success" : status === "partially_paid" ? "warning" : "destructive"}
      >
        {FEE_STATUS_LABELS[status]}
      </Badge>
      {overdue && status !== "paid" && (
        <Badge variant="outline" className="border-red-500/40 text-red-400">
          Overdue
        </Badge>
      )}
    </div>
  );
}

export function PaymentMethodSelect({
  value,
  onChange,
  allowNone,
}: {
  value: string;
  onChange: (value: string) => void;
  allowNone?: boolean;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger>
        <SelectValue placeholder="Select mode" />
      </SelectTrigger>
      <SelectContent>
        {allowNone && <SelectItem value="none">Not paid yet</SelectItem>}
        {PAYMENT_METHOD_OPTIONS.map((p) => (
          <SelectItem key={p.value} value={p.value}>
            {p.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export async function readJson<T = Record<string, unknown>>(res: Response): Promise<T & { error?: string }> {
  try {
    return (await res.json()) as T & { error?: string };
  } catch {
    return { error: `Request failed (${res.status})` } as T & { error?: string };
  }
}
