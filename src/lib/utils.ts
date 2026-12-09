import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { addMonths, differenceInCalendarDays, format, startOfDay } from "date-fns";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrency(amount: number | string): string {
  const num = typeof amount === "string" ? parseFloat(amount) : amount;
  if (Number.isNaN(num)) return "₹0.00";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

export function formatDateDisplay(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return format(d, "MMM dd, yyyy");
}

export function toDateInputValue(date: Date | string): string {
  const d = typeof date === "string" ? new Date(date) : date;
  return format(d, "yyyy-MM-dd");
}

export function calculateExpiryDate(startDate: Date, durationMonths: number): Date {
  const base = startOfDay(startDate);
  if (durationMonths <= 0) return base;
  return addMonths(base, durationMonths);
}

/**
 * Computes days remaining (positive/zero) or overdue (negative) relative to today.
 */
export function getDaysDeltaFromToday(expiryDate: Date | string): number {
  const today = startOfDay(new Date());
  const expiry = startOfDay(typeof expiryDate === "string" ? new Date(expiryDate) : expiryDate);
  return differenceInCalendarDays(expiry, today);
}

/**
 * Computes the new expiry date upon renewal:
 * - If current expiry is still active (expiry >= today), extend from current expiry.
 * - If already expired (expiry < today), extend from today.
 */
export function computeRenewedExpiryDate(
  currentExpiryDate: Date,
  durationMonths: number
): Date {
  const today = startOfDay(new Date());
  const currentExpiry = startOfDay(currentExpiryDate);
  const anchor = currentExpiry >= today ? currentExpiry : today;
  return addMonths(anchor, Math.max(1, durationMonths));
}

/** Downloads rows as a CSV file in the browser (values are quoted and escaped). */
export function downloadCsv(filename: string, header: string[], rows: (string | number | null | undefined)[][]) {
  const escape = (v: string | number | null | undefined) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [header, ...rows].map((r) => r.map(escape).join(",")).join("\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

/** "2026-12" -> "December 2026" */
export function formatMonthKey(month: string, pattern = "MMMM yyyy"): string {
  const [y, m] = month.split("-").map(Number);
  return format(new Date(y, (m || 1) - 1, 1), pattern);
}

/** Shifts a "YYYY-MM" key by n months. */
export function shiftMonthKey(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number);
  return format(addMonths(new Date(y, (m || 1) - 1, 1), delta), "yyyy-MM");
}
