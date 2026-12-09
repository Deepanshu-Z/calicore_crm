"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Filter,
  IndianRupee,
  Loader2,
  Pencil,
  Save,
  Search,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { DatePicker } from "@/components/ui/date-picker";
import { StudentProfileSheet } from "@/components/student-profile-sheet";
import type { PackageOption } from "@/components/renew-dialog";
import type { StudentRow } from "@/lib/gym-queries";
import {
  COURSE_OPTIONS,
  GENDER_OPTIONS,
  NEAR_EXPIRY_DAYS,
  PAYMENT_METHOD_OPTIONS,
  courseLabel,
} from "@/lib/constants";
import {
  calculateExpiryDate,
  formatCurrency,
  formatDateDisplay,
  getDaysDeltaFromToday,
  toDateInputValue,
} from "@/lib/utils";

const phoneRegex = /^[+]?[(]?[0-9]{1,4}[)]?[-\s./0-9]{6,15}$/;

const optionalMeasure = (min: number, max: number, label: string) =>
  z
    .string()
    .optional()
    .refine((v) => {
      if (!v) return true;
      const n = Number(v);
      return !Number.isNaN(n) && n >= min && n <= max;
    }, `${label} must be between ${min} and ${max}`);

const addStudentFormSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
    age: z
      .string()
      .min(1, "Age is required")
      .refine((v) => {
        const n = Number(v);
        return Number.isInteger(n) && n >= 5 && n <= 100;
      }, "Age must be a whole number between 5 and 100"),
    gender: z.string().min(1, "Select a gender"),
    course: z.string().min(1, "Select a course"),
    heightCm: optionalMeasure(50, 250, "Height (cm)"),
    weightKg: optionalMeasure(10, 300, "Weight (kg)"),
    totalFee: z
      .string()
      .min(1, "Total course fee is required")
      .refine((v) => {
        const n = Number(v);
        return !Number.isNaN(n) && n > 0;
      }, "Enter a fee greater than 0"),
    amount: z
      .string()
      .min(1, "Enter 0 if nothing was paid yet")
      .refine((v) => {
        const n = Number(v);
        return !Number.isNaN(n) && n >= 0;
      }, "Amount cannot be negative"),
    paymentDueDate: z.string().optional(),
    packageId: z.string().min(1, "Select a package"),
    customMonths: z.string().optional(),
    phone: z
      .string()
      .trim()
      .regex(phoneRegex, "Enter a valid phone number (7-15 digits)"),
    email: z.string().trim().toLowerCase().email("Enter a valid email address"),
    startDate: z.string().min(1, "Start date is required"),
    expiryDate: z.string().min(1, "Expiry date is required"),
    paymentMethod: z.enum(["cash", "card", "upi", "bank_transfer"]),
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
  .refine((data) => Number(data.amount) <= Number(data.totalFee), {
    message: "Amount paid cannot exceed the total course fee",
    path: ["amount"],
  });

type AddStudentFormValues = z.infer<typeof addStudentFormSchema>;

interface AddStudentWorkspaceProps {
  packages: PackageOption[];
  initialStudents: {
    rows: StudentRow[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
  };
}

export function AddStudentWorkspace({
  packages,
  initialStudents,
}: AddStudentWorkspaceProps) {
  const [packageList, setPackageList] = useState<PackageOption[]>(packages);
  const [showEditPrices, setShowEditPrices] = useState(false);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(packages.map((p) => [p.id, String(p.defaultPrice)]))
  );
  const [savingPrices, setSavingPrices] = useState(false);

  const defaultPkg = packageList[0];
  const todayStr = toDateInputValue(new Date());
  const defaultExpiryStr = defaultPkg
    ? toDateInputValue(calculateExpiryDate(new Date(), defaultPkg.durationMonths))
    : todayStr;

  const emptyValues: AddStudentFormValues = {
    name: "",
    age: "",
    gender: "",
    course: "",
    heightCm: "",
    weightKg: "",
    totalFee: defaultPkg ? String(defaultPkg.defaultPrice) : "1500",
    amount: defaultPkg ? String(defaultPkg.defaultPrice) : "1500",
    paymentDueDate: todayStr,
    packageId: defaultPkg?.id ?? "",
    customMonths: "2",
    phone: "",
    email: "",
    startDate: todayStr,
    expiryDate: defaultExpiryStr,
    paymentMethod: "upi",
  };

  const form = useForm<AddStudentFormValues>({
    resolver: zodResolver(addStudentFormSchema),
    defaultValues: emptyValues,
  });

  const watchedPkgId = form.watch("packageId");
  const watchedStartDate = form.watch("startDate");
  const watchedCustomMonths = form.watch("customMonths");
  const watchedTotalFee = Number(form.watch("totalFee") || 0);
  const watchedAmount = Number(form.watch("amount") || 0);
  const balanceDue = Math.max(0, watchedTotalFee - watchedAmount);

  const selectedPackage = useMemo(
    () => packageList.find((p) => p.id === watchedPkgId),
    [packageList, watchedPkgId]
  );

  const [expiryManuallyEdited, setExpiryManuallyEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedPackage || !watchedStartDate || expiryManuallyEdited) return;
    const start = new Date(watchedStartDate);
    if (Number.isNaN(start.getTime())) return;
    const months = selectedPackage.isCustom
      ? Math.max(1, parseInt(watchedCustomMonths || "1", 10) || 1)
      : selectedPackage.durationMonths;
    form.setValue(
      "expiryDate",
      toDateInputValue(calculateExpiryDate(start, months)),
      { shouldValidate: true }
    );
  }, [
    selectedPackage,
    watchedStartDate,
    watchedCustomMonths,
    expiryManuallyEdited,
    form,
  ]);

  // Table state
  const [rows, setRows] = useState<StudentRow[]>(initialStudents.rows);
  const [totalCount, setTotalCount] = useState(initialStudents.totalCount);
  const [page, setPage] = useState(initialStudents.page);
  const [totalPages, setTotalPages] = useState(initialStudents.totalPages);
  const [search, setSearch] = useState("");
  const [durationFilter, setDurationFilter] = useState("all");
  const [loadingTable, setLoadingTable] = useState(false);
  const hasMountedRef = useRef(false);

  // Profile drawer state
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const fetchStudents = useCallback(
    async (nextPage: number, nextSearch: string, nextDuration: string) => {
      setLoadingTable(true);
      try {
        const qs = new URLSearchParams({
          page: String(nextPage),
          pageSize: "10",
          search: nextSearch,
          duration: nextDuration,
        });
        const res = await fetch(`/api/students?${qs.toString()}`);
        if (!res.ok) throw new Error("Failed");
        const data = await res.json();
        setRows(data.rows);
        setTotalCount(data.totalCount);
        setPage(data.page);
        setTotalPages(data.totalPages);
      } catch {
        toast.error("Failed to refresh students table");
      } finally {
        setLoadingTable(false);
      }
    },
    []
  );

  // Debounced live search & instant filter with immediate bottom loading state
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    const timer = setTimeout(() => {
      fetchStudents(page, search, durationFilter);
    }, 250);
    return () => clearTimeout(timer);
  }, [page, search, durationFilter, fetchStudents]);

  const handleSavePackagePrices = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = packageList.map((pkg) => ({
      id: pkg.id,
      defaultPrice: parseFloat(priceDrafts[pkg.id] ?? String(pkg.defaultPrice)),
    }));

    if (payload.some((p) => Number.isNaN(p.defaultPrice) || p.defaultPrice <= 0)) {
      toast.error("All package prices must be valid numbers greater than ₹0");
      return;
    }

    setSavingPrices(true);
    try {
      const res = await fetch("/api/packages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packages: payload }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to update prices");
        return;
      }

      const updated: PackageOption[] = json.packages;
      setPackageList(updated);
      setPriceDrafts(
        Object.fromEntries(updated.map((p) => [p.id, String(p.defaultPrice)]))
      );

      // Sync current form amount to the updated default price of selected package
      const currentSelected = updated.find((p) => p.id === form.getValues("packageId"));
      if (currentSelected) {
        form.setValue("totalFee", String(currentSelected.defaultPrice));
        form.setValue("amount", String(currentSelected.defaultPrice));
      }

      toast.success("Package prices updated (₹ INR)");
      setShowEditPrices(false);
    } catch {
      toast.error("Network error while saving package prices");
    } finally {
      setSavingPrices(false);
    }
  };

  const onSubmit = async (values: AddStudentFormValues) => {
    setSubmitting(true);
    try {
      const res = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: values.name,
          age: Number(values.age),
          gender: values.gender,
          course: values.course,
          heightCm: values.heightCm ? Number(values.heightCm) : null,
          weightKg: values.weightKg ? Number(values.weightKg) : null,
          totalFee: Number(values.totalFee),
          amount: Number(values.amount),
          paymentDueDate:
            Number(values.amount) < Number(values.totalFee) ? values.paymentDueDate || undefined : undefined,
          packageId: values.packageId,
          customMonths: selectedPackage?.isCustom
            ? Math.max(1, Number(values.customMonths || 1))
            : undefined,
          phone: values.phone,
          email: values.email,
          startDate: values.startDate,
          expiryDate: values.expiryDate,
          paymentMethod: values.paymentMethod,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Could not add student");
        return;
      }

      toast.success(`${values.name} enrolled successfully`);
      setExpiryManuallyEdited(false);
      form.reset(emptyValues);
      setPage(1);
      fetchStudents(1, search, durationFilter);
    } catch {
      toast.error("Network error while adding student");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Member Intake
          </p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wider text-foreground mt-1">
            ADD STUDENT
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            type="button"
            variant={showEditPrices ? "default" : "outline"}
            size="sm"
            onClick={() => setShowEditPrices((v) => !v)}
          >
            <Pencil className="h-3.5 w-3.5" />
            {showEditPrices ? "Close Edit Price" : "Edit Package Prices"}
          </Button>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Users className="h-4 w-4 text-primary" />
            <span>
              <strong className="text-foreground">{totalCount}</strong> matching members
            </span>
          </div>
        </div>
      </div>

      {/* Edit Package Prices Section */}
      {showEditPrices && (
        <Card className="border-primary/40 bg-primary/5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display text-2xl tracking-wider">
              <IndianRupee className="h-5 w-5 text-primary" />
              EDIT PACKAGE PRICES (₹ INR)
            </CardTitle>
            <CardDescription>
              Update default membership rates in INR. Changes immediately apply to new enrollments and renewals.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSavePackagePrices} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {packageList.map((pkg) => (
                  <div key={pkg.id} className="space-y-1.5">
                    <Label>{pkg.name} (₹)</Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      value={priceDrafts[pkg.id] ?? ""}
                      onChange={(e) =>
                        setPriceDrafts((prev) => ({
                          ...prev,
                          [pkg.id]: e.target.value,
                        }))
                      }
                      required
                    />
                  </div>
                ))}
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setPriceDrafts(
                      Object.fromEntries(
                        packageList.map((p) => [p.id, String(p.defaultPrice)])
                      )
                    );
                    setShowEditPrices(false);
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingPrices}>
                  <Save className="h-4 w-4" />
                  {savingPrices ? "Saving..." : "Save Package Prices"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Add Student Form Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 font-display text-2xl tracking-wider">
            <UserPlus className="h-5 w-5 text-primary" />
            NEW MEMBER REGISTRATION
          </CardTitle>
          <CardDescription>
            Enroll a student, choose their course and package, record the fee (full or partial), and calculate expiry automatically.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                Personal Details
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Student Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. Aarav Sharma" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="age"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Age (5 - 100)</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={5}
                          max={100}
                          placeholder="24"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="gender"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Gender</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select gender" />
                        </SelectTrigger>
                        <SelectContent>
                          {GENDER_OPTIONS.map((g) => (
                            <SelectItem key={g.value} value={g.value}>
                              {g.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="heightCm"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Height (cm)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.1" min={50} max={250} placeholder="170" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="weightKg"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Weight (kg)</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.1" min={10} max={300} placeholder="65" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="phone"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Phone Number</FormLabel>
                      <FormControl>
                        <Input placeholder="+91 98765 43210" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email Address</FormLabel>
                      <FormControl>
                        <Input
                          type="email"
                          placeholder="aarav@example.com"
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500 pt-2">
                Course & Plan
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="course"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Course</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue placeholder="Select course" />
                        </SelectTrigger>
                        <SelectContent>
                          {COURSE_OPTIONS.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="packageId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Package</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={(val) => {
                          field.onChange(val);
                          setExpiryManuallyEdited(false);
                          const pkg = packageList.find((p) => p.id === val);
                          if (pkg) {
                            form.setValue("totalFee", String(pkg.defaultPrice));
                            form.setValue("amount", String(pkg.defaultPrice));
                          }
                        }}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select package" />
                        </SelectTrigger>
                        <SelectContent>
                          {packageList.map((pkg) => (
                            <SelectItem key={pkg.id} value={pkg.id}>
                              {pkg.name} ({formatCurrency(pkg.defaultPrice)})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {selectedPackage?.isCustom && (
                  <FormField
                    control={form.control}
                    name="customMonths"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Custom Months</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={1}
                            max={60}
                            {...field}
                            onChange={(e) => {
                              setExpiryManuallyEdited(false);
                              field.onChange(e);
                            }}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                )}

                <FormField
                  control={form.control}
                  name="startDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Start Date</FormLabel>
                      <DatePicker
                        value={field.value}
                        onChange={(val) => {
                          setExpiryManuallyEdited(false);
                          field.onChange(val);
                        }}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="expiryDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Expiry Date (Editable)</FormLabel>
                      <DatePicker
                        value={field.value}
                        onChange={(val) => {
                          setExpiryManuallyEdited(true);
                          field.onChange(val);
                        }}
                      />
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-zinc-500 pt-2">
                Fees & Payment
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <FormField
                  control={form.control}
                  name="totalFee"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Total Course Fee (₹)</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" min="0.01" placeholder="1500.00" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="amount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Amount Paid Now (₹)</FormLabel>
                      <FormControl>
                        <Input type="number" step="0.01" min="0" placeholder="0 if unpaid" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="paymentMethod"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Payment Method</FormLabel>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PAYMENT_METHOD_OPTIONS.map((p) => (
                            <SelectItem key={p.value} value={p.value}>
                              {p.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {balanceDue > 0 ? (
                  <FormField
                    control={form.control}
                    name="paymentDueDate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Balance Due Date</FormLabel>
                        <DatePicker value={field.value ?? ""} onChange={field.onChange} />
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                ) : (
                  <div className="hidden xl:block" />
                )}
              </div>

              <div
                className={`rounded-lg border px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2 ${
                  balanceDue > 0
                    ? "border-amber-500/30 bg-amber-500/5 text-amber-200"
                    : "border-emerald-500/25 bg-emerald-500/5 text-emerald-300"
                }`}
              >
                <span>
                  {balanceDue > 0
                    ? "Balance will be added to Pending Payments"
                    : "Fully paid — no pending balance"}
                </span>
                <span className="font-semibold">
                  Remaining: {formatCurrency(balanceDue)}
                </span>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setExpiryManuallyEdited(false);
                    form.reset();
                  }}
                >
                  Reset
                </Button>
                <Button type="submit" size="lg" disabled={submitting}>
                  <UserPlus className="h-4 w-4" />
                  {submitting ? "Enrolling..." : "Enroll Student"}
                </Button>
              </div>
            </form>
          </Form>
        </CardContent>
      </Card>

      {/* Searchable, Filterable, Paginated Students Directory */}
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-3">
              <CardTitle className="font-display text-2xl tracking-wider">
                ALL STUDENTS DIRECTORY
              </CardTitle>
              {loadingTable && (
                <Badge variant="default" className="gap-1.5 animate-pulse">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Loading...
                </Badge>
              )}
            </div>
            <CardDescription>
              Live search by name, phone, or email, filter by package month, and open member profiles.
            </CardDescription>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
            <div className="relative sm:w-72">
              <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setLoadingTable(true);
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, phone, or email..."
                className="pl-9"
              />
            </div>

            <Select
              value={durationFilter}
              onValueChange={(val) => {
                setLoadingTable(true);
                setDurationFilter(val);
                setPage(1);
              }}
            >
              <SelectTrigger className="sm:w-44">
                <Filter className="h-3.5 w-3.5 text-primary mr-1.5" />
                <SelectValue placeholder="Filter Package" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Packages</SelectItem>
                <SelectItem value="1">1 Month</SelectItem>
                <SelectItem value="3">3 Months</SelectItem>
                <SelectItem value="6">6 Months</SelectItem>
                <SelectItem value="12">12 Months</SelectItem>
                <SelectItem value="custom">Custom</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="relative rounded-lg border border-border overflow-hidden">
            {loadingTable && (
              <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-background/75 backdrop-blur-[2px]">
                <Loader2 className="h-7 w-7 animate-spin text-primary" />
                <span className="text-xs font-semibold uppercase tracking-wider text-primary">
                  Loading filtered students...
                </span>
              </div>
            )}

            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Student</TableHead>
                  <TableHead>Contact</TableHead>
                  <TableHead>Package</TableHead>
                  <TableHead>Last Paid / Due</TableHead>
                  <TableHead>Expiry Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingTable && rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-36 text-center text-muted-foreground"
                    >
                      Loading members...
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="h-28 text-center text-muted-foreground"
                    >
                      No students match your current search or package filter.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((student) => {
                    const delta = student.membership
                      ? getDaysDeltaFromToday(student.membership.expiryDate)
                      : null;
                    const isExpired =
                      student.membership?.status === "expired" ||
                      (delta !== null && delta < 0);
                    const isNear = !isExpired && delta !== null && delta <= NEAR_EXPIRY_DAYS;

                    return (
                      <TableRow key={student.id}>
                        <TableCell>
                          <div>
                            <p className="font-semibold text-foreground">
                              {student.name}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Age {student.age}
                              {student.course ? ` · ${courseLabel(student.course)}` : ""}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="text-xs space-y-0.5">
                            <p className="text-zinc-200">{student.phone}</p>
                            <p className="text-muted-foreground">{student.email}</p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {student.membership?.packageName ?? "None"}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-medium">
                          <div className="space-y-1">
                            <p>{formatCurrency(student.lastAmountPaid)}</p>
                            {student.pendingAmount > 0 && (
                              <Badge variant="warning" className="whitespace-nowrap">
                                Due {formatCurrency(student.pendingAmount)}
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-zinc-300">
                          {student.membership
                            ? formatDateDisplay(student.membership.expiryDate)
                            : "—"}
                        </TableCell>
                        <TableCell>
                          {!student.membership ? (
                            <Badge variant="outline">Unassigned</Badge>
                          ) : isExpired ? (
                            <Badge variant="destructive">
                              Expired ({Math.abs(delta ?? 0)}d)
                            </Badge>
                          ) : isNear ? (
                            <Badge variant="warning">
                              {delta === 0 ? "Expires Today" : `${delta}d left`}
                            </Badge>
                          ) : (
                            <Badge variant="success">Active</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setProfileStudentId(student.id);
                              setProfileOpen(true);
                            }}
                          >
                            <Eye className="h-3.5 w-3.5 text-primary" />
                            Profile
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination Controls */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
            <p className="text-xs text-muted-foreground">
              Page <strong className="text-foreground">{page}</strong> of{" "}
              <strong className="text-foreground">{totalPages}</strong> ({totalCount}{" "}
              total records)
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1 || loadingTable}
                onClick={() => {
                  setLoadingTable(true);
                  setPage((p) => Math.max(1, p - 1));
                }}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loadingTable}
                onClick={() => {
                  setLoadingTable(true);
                  setPage((p) => Math.min(totalPages, p + 1));
                }}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <StudentProfileSheet
        studentId={profileStudentId}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        packages={packageList}
        onUpdated={() => fetchStudents(page, search, durationFilter)}
      />
    </div>
  );
}
