import { z } from "zod";

const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,15}$/;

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
    amount: z.coerce
      .number()
      .positive("Amount must be greater than 0")
      .max(100000, "Amount seems too large"),
    packageId: z.string().min(1, "Select a membership package"),
    customMonths: z.coerce.number().int().min(1).max(60).optional(),
    phone: z
      .string()
      .trim()
      .regex(phoneRegex, "Enter a valid phone number (7-15 digits)"),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    startDate: z.string().min(1, "Start date is required"),
    expiryDate: z.string().min(1, "Expiry date is required"),
    paymentMethod: z
      .enum(["cash", "card", "upi", "bank_transfer"])
      .default("card"),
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
  );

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

export const renewMembershipSchema = z.object({
  packageId: z.string().min(1, "Select a package"),
  customMonths: z.coerce.number().int().min(1).max(60).optional(),
  amount: z.coerce
    .number()
    .positive("Renewal amount must be greater than 0")
    .max(100000),
  paymentMethod: z
    .enum(["cash", "card", "upi", "bank_transfer"])
    .default("card"),
  customExpiryDate: z.string().optional(),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type CreateStudentInput = z.infer<typeof createStudentSchema>;
export type UpdateStudentInput = z.infer<typeof updateStudentSchema>;
export type RenewMembershipInput = z.infer<typeof renewMembershipSchema>;
