import { z } from "zod";
import {
  COURSE_VALUES,
  EXPENSE_CATEGORIES,
  GENDER_VALUES,
  PAYMENT_METHOD_VALUES,
} from "@/lib/constants";

const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,15}$/;
const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

const paymentMethodSchema = z.enum(PAYMENT_METHOD_VALUES);

/** Optional number field: "", null and undefined mean "not provided". */
function optionalNumber(min: number, max: number, label: string) {
  return z.preprocess(
    (v) => (v === "" || v === null || v === undefined ? null : Number(v)),
    z
      .number({ message: `${label} must be a number` })
      .min(min, `${label} must be at least ${min}`)
      .max(max, `${label} cannot exceed ${max}`)
      .nullable()
  );
}

const optionalDateString = z
  .string()
  .optional()
  .refine((v) => !v || !Number.isNaN(new Date(v).getTime()), "Enter a valid date");

const requiredDateString = (label: string) =>
  z
    .string()
    .min(1, `${label} is required`)
    .refine((v) => !Number.isNaN(new Date(v).getTime()), `Enter a valid ${label.toLowerCase()}`);

const studentProfileFields = {
  gender: z.enum(GENDER_VALUES, { message: "Select a gender" }),
  course: z.enum(COURSE_VALUES, { message: "Select a course" }),
  heightCm: optionalNumber(50, 250, "Height (cm)"),
  weightKg: optionalNumber(10, 300, "Weight (kg)"),
};

/** Fee fields shared by enrollment and renewal: total fee, amount collected now, due date for any balance. */
const feeFields = {
  totalFee: z.coerce
    .number()
    .positive("Total course fee must be greater than 0")
    .max(1000000, "Total course fee seems too large"),
  amount: z.coerce
    .number()
    .min(0, "Amount paid cannot be negative")
    .max(1000000, "Amount seems too large"),
  paymentMethod: paymentMethodSchema.default("upi"),
  paymentDueDate: optionalDateString,
};

const amountWithinFee = {
  check: (data: { amount: number; totalFee: number }) => data.amount <= data.totalFee + 0.001,
  error: { message: "Amount paid cannot exceed the total course fee", path: ["amount"] },
};

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(4, "Password must be at least 4 characters"),
});

export const createStudentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must be at least 2 characters")
      .max(100, "Name cannot exceed 100 characters"),
    age: z.coerce
      .number()
      .int("Age must be a whole number")
      .min(5, "Age must be at least 5")
      .max(100, "Age cannot exceed 100"),
    ...studentProfileFields,
    ...feeFields,
    packageId: z.string().min(1, "Select a membership package"),
    customMonths: z.coerce.number().int().min(1).max(60).optional(),
    phone: z
      .string()
      .trim()
      .regex(phoneRegex, "Enter a valid phone number (7-15 digits)"),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    startDate: z.string().min(1, "Start date is required"),
    expiryDate: z.string().min(1, "Expiry date is required"),
  })
  .refine(
    (data) => {
      const start = new Date(data.startDate);
      const expiry = new Date(data.expiryDate);
      return !Number.isNaN(start.getTime()) && !Number.isNaN(expiry.getTime()) && expiry >= start;
    },
    {
      message: "Expiry date must be on or after the start date",
      path: ["expiryDate"],
    }
  )
  .refine(amountWithinFee.check, amountWithinFee.error);

export const updateStudentSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Name must be at least 2 characters")
    .max(100, "Name cannot exceed 100 characters"),
  age: z.coerce
    .number()
    .int("Age must be a whole number")
    .min(5, "Age must be at least 5")
    .max(100, "Age cannot exceed 100"),
  phone: z
    .string()
    .trim()
    .regex(phoneRegex, "Enter a valid phone number (7-15 digits)"),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  gender: z.enum(GENDER_VALUES).nullable().optional(),
  course: z.enum(COURSE_VALUES).nullable().optional(),
  heightCm: optionalNumber(50, 250, "Height (cm)").optional(),
  weightKg: optionalNumber(10, 300, "Weight (kg)").optional(),
  expiryDate: z.string().optional(),
  amount: z.coerce
    .number()
    .positive("Price must be greater than 0")
    .max(1000000)
    .optional(),
});

export const updatePackagePricesSchema = z.object({
  packages: z
    .array(
      z.object({
        id: z.string().min(1),
        defaultPrice: z.coerce
          .number()
          .positive("Price must be greater than 0")
          .max(1000000),
      })
    )
    .min(1),
});

export const renewMembershipSchema = z
  .object({
    packageId: z.string().min(1, "Select a package"),
    customMonths: z.coerce.number().int().min(1).max(60).optional(),
    ...feeFields,
    customExpiryDate: z.string().optional(),
  })
  .refine(amountWithinFee.check, amountWithinFee.error);

// ---------------------------------------------------------------------------
// Pending payments
// ---------------------------------------------------------------------------

export const recordFeePaymentSchema = z.object({
  amount: z.coerce
    .number()
    .positive("Payment amount must be greater than 0")
    .max(1000000),
  paymentMethod: paymentMethodSchema.default("upi"),
  paymentDate: optionalDateString,
});

export const updateFeeSchema = z.object({
  totalAmount: z.coerce
    .number()
    .positive("Total fee must be greater than 0")
    .max(1000000),
  dueDate: requiredDateString("Due date"),
});

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------

export const expenseSchema = z
  .object({
    name: z.string().trim().min(2, "Expense name must be at least 2 characters").max(120),
    category: z
      .string()
      .trim()
      .min(2, "Select or enter a category")
      .max(60)
      .default(EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1]),
    amount: z.coerce
      .number()
      .positive("Expense amount must be greater than 0")
      .max(10000000, "Expense amount seems too large"),
    expenseDate: requiredDateString("Expense date"),
    status: z.enum(["paid", "unpaid"]).default("paid"),
    paymentMode: paymentMethodSchema.nullable().optional(),
    description: z.string().trim().max(500, "Remarks cannot exceed 500 characters").optional(),
  })
  .refine((d) => d.status === "unpaid" || Boolean(d.paymentMode), {
    message: "Select the payment mode for a paid expense",
    path: ["paymentMode"],
  });

// ---------------------------------------------------------------------------
// Staff & salaries
// ---------------------------------------------------------------------------

const aadhaarSchema = z
  .string()
  .transform((v) => v.replace(/[\s-]/g, ""))
  .refine((v) => /^[2-9]\d{11}$/.test(v), "Aadhaar number must be 12 digits (cannot start with 0 or 1)");

const bankDetailsSchema = z.object({
  accountHolderName: z.string().trim().min(2, "Account holder name is required").max(100),
  bankName: z.string().trim().min(2, "Bank name is required").max(100),
  accountNumber: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .refine((v) => /^\d{9,18}$/.test(v), "Account number must be 9-18 digits"),
  ifsc: z
    .string()
    .trim()
    .toUpperCase()
    .refine((v) => /^[A-Z]{4}0[A-Z0-9]{6}$/.test(v), "Enter a valid 11-character IFSC code"),
});

export type BankDetails = z.infer<typeof bankDetailsSchema>;

const employeeBaseFields = {
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  age: z.coerce
    .number()
    .int("Age must be a whole number")
    .min(14, "Age must be at least 14")
    .max(100, "Age cannot exceed 100"),
  phone: z
    .string()
    .trim()
    .optional()
    .refine((v) => !v || phoneRegex.test(v), "Enter a valid phone number"),
  designation: z.string().trim().max(60).optional(),
  dateOfJoining: requiredDateString("Date of joining"),
  monthlySalary: z.coerce
    .number()
    .min(0, "Salary cannot be negative")
    .max(10000000, "Salary seems too large"),
};

/**
 * Sensitive fields on create/update:
 *   undefined -> leave unchanged, null -> clear, value -> encrypt and store.
 */
export const employeeSchema = z.object({
  ...employeeBaseFields,
  isActive: z.boolean().optional(),
  aadhaar: aadhaarSchema.nullable().optional(),
  bankDetails: bankDetailsSchema.nullable().optional(),
});

export const salaryMonthSchema = z
  .string()
  .regex(monthRegex, "Month must be in YYYY-MM format");

export const generatePayrollSchema = z.object({ month: salaryMonthSchema });

export const updateSalaryRecordSchema = z.object({
  totalSalary: z.coerce.number().min(0, "Salary cannot be negative").max(10000000),
  leavesTaken: z.coerce
    .number()
    .int("Leaves must be a whole number")
    .min(0, "Leaves cannot be negative")
    .max(31, "Leaves cannot exceed 31"),
  notes: z.string().trim().max(300).optional(),
});

export const salaryPaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment must be greater than 0").max(10000000),
  paymentDate: requiredDateString("Payment date"),
  paymentMode: paymentMethodSchema.default("bank_transfer"),
  note: z.string().trim().max(200).optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type RenewMembershipInput = z.infer<typeof renewMembershipSchema>;
export type ExpenseInput = z.infer<typeof expenseSchema>;
export type EmployeeInput = z.infer<typeof employeeSchema>;
