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
