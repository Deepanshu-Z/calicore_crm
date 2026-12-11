// Shared, client-safe constants (no server imports here).

/** Members whose plan expires within this many days are "near expiry" and get a WhatsApp reminder. */
export const NEAR_EXPIRY_DAYS = 2;

/** Expired-plan alerts are only sent for plans that lapsed within this many days (avoids alerting on old backlog). */
export const EXPIRED_ALERT_LOOKBACK_DAYS = 7;

export const COURSE_OPTIONS = [
  { value: "calisthenics", label: "Calisthenics" },
  { value: "gymnastics", label: "Gymnastics" },
  { value: "mma", label: "MMA" },
  { value: "yoga", label: "Yoga" },
] as const;

export type CourseValue = (typeof COURSE_OPTIONS)[number]["value"];
export const COURSE_VALUES = COURSE_OPTIONS.map((c) => c.value) as [
  CourseValue,
  ...CourseValue[],
];

export const GENDER_OPTIONS = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
] as const;

export type GenderValue = (typeof GENDER_OPTIONS)[number]["value"];
export const GENDER_VALUES = GENDER_OPTIONS.map((g) => g.value) as [
  GenderValue,
  ...GenderValue[],
];

export const PAYMENT_METHOD_OPTIONS = [
  { value: "upi", label: "UPI" },
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "bank_transfer", label: "Bank Transfer" },
] as const;

export type PaymentMethodValue = (typeof PAYMENT_METHOD_OPTIONS)[number]["value"];
export const PAYMENT_METHOD_VALUES = PAYMENT_METHOD_OPTIONS.map((p) => p.value) as [
  PaymentMethodValue,
  ...PaymentMethodValue[],
];

/** Age bands used by the Students Analytics filters and breakdowns (ordered youngest first). */
export const AGE_GROUPS = [
  { value: "under_18", label: "Under 18", min: 0, max: 17 },
  { value: "18_25", label: "18–25", min: 18, max: 25 },
  { value: "26_35", label: "26–35", min: 26, max: 35 },
  { value: "36_50", label: "36–50", min: 36, max: 50 },
  { value: "above_50", label: "Above 50", min: 51, max: Number.POSITIVE_INFINITY },
] as const;

export type AgeGroupValue = (typeof AGE_GROUPS)[number]["value"];

export function ageGroupOf(age: number): AgeGroupValue {
  return (AGE_GROUPS.find((g) => age >= g.min && age <= g.max) ?? AGE_GROUPS[AGE_GROUPS.length - 1]).value;
}

export function ageGroupLabel(value: string): string {
  return AGE_GROUPS.find((g) => g.value === value)?.label ?? value;
}

/** A student's membership status as of today. */
export const STUDENT_STATUS_OPTIONS = [
  { value: "active", label: "Active" },
  { value: "near_expiry", label: "Expiring soon" },
  { value: "expired", label: "Expired" },
  { value: "no_plan", label: "No plan" },
] as const;

export type StudentStatus = (typeof STUDENT_STATUS_OPTIONS)[number]["value"];

export function studentStatusLabel(value: string): string {
  return STUDENT_STATUS_OPTIONS.find((s) => s.value === value)?.label ?? value;
}

export type FeeStatus = "pending" | "partially_paid" | "paid";

export const FEE_STATUS_LABELS: Record<FeeStatus, string> = {
  pending: "Pending",
  partially_paid: "Partially Paid",
  paid: "Paid",
};

export function courseLabel(value: string | null | undefined): string {
  if (!value) return "—";
  return COURSE_OPTIONS.find((c) => c.value === value)?.label ?? value;
}

export function genderLabel(value: string | null | undefined): string {
  if (!value) return "—";
  return GENDER_OPTIONS.find((g) => g.value === value)?.label ?? value;
}

export function paymentMethodLabel(value: string | null | undefined): string {
  if (!value) return "—";
  return PAYMENT_METHOD_OPTIONS.find((p) => p.value === value)?.label ?? value;
}

/** Rounds to paise to avoid floating point drift in money sums. */
export function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Derives a fee/salary status from the total and the amount paid so far.
 * Anything within half a paisa of the total counts as fully paid.
 */
export function deriveFeeStatus(total: number, paid: number): FeeStatus {
  if (paid <= 0.004) return total <= 0.004 ? "paid" : "pending";
  if (paid + 0.005 >= total) return "paid";
  return "partially_paid";
}
