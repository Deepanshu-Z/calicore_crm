"use client";

import React, { useMemo, useState } from "react";
import { RefreshCw, CalendarCheck2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DatePicker } from "@/components/ui/date-picker";
import { PAYMENT_METHOD_OPTIONS } from "@/lib/constants";
import {
  computeRenewedExpiryDate,
  formatCurrency,
  formatDateDisplay,
  toDateInputValue,
} from "@/lib/utils";

export interface PackageOption {
  id: string;
  name: string;
  durationMonths: number;
  defaultPrice: number;
  isCustom: boolean;
}

interface RenewStudentTarget {
  id: string;
  name: string;
  currentExpiry: string | null;
  currentPackageId?: string | null;
}

interface RenewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  student: RenewStudentTarget | null;
  packages: PackageOption[];
  onRenewed: () => void;
}

function RenewDialogForm({
  student,
  packages,
  onOpenChange,
  onRenewed,
}: {
  student: RenewStudentTarget;
  packages: PackageOption[];
  onOpenChange: (open: boolean) => void;
  onRenewed: () => void;
}) {
  const defaultPkg = useMemo(() => {
    if (!packages.length) return undefined;
    return (
      packages.find((p) => p.id === student.currentPackageId) ?? packages[0]
    );
  }, [packages, student.currentPackageId]);

  const initialExpiry = useMemo(() => {
    if (!defaultPkg) return "";
    const currentExpiry = student.currentExpiry
      ? new Date(student.currentExpiry)
      : new Date();
    return toDateInputValue(
      computeRenewedExpiryDate(currentExpiry, defaultPkg.durationMonths)
    );
  }, [defaultPkg, student.currentExpiry]);

  const [packageId, setPackageId] = useState<string>(defaultPkg?.id ?? "");
  const [customMonths, setCustomMonths] = useState<number>(
    Math.max(1, defaultPkg?.durationMonths ?? 1)
  );
  const [totalFee, setTotalFee] = useState<string>(
    defaultPkg ? String(defaultPkg.defaultPrice) : ""
  );
  const [amount, setAmount] = useState<string>(
    defaultPkg ? String(defaultPkg.defaultPrice) : ""
  );
  const [paymentDueDate, setPaymentDueDate] = useState<string>(
    toDateInputValue(new Date())
  );
  const [paymentMethod, setPaymentMethod] = useState<string>("upi");
  const [expiryOverride, setExpiryOverride] = useState<string>(initialExpiry);
  const [submitting, setSubmitting] = useState(false);

  const selectedPackage = useMemo(
    () => packages.find((p) => p.id === packageId),
    [packages, packageId]
  );

  const handlePackageChange = (nextPkgId: string) => {
    setPackageId(nextPkgId);
    const pkg = packages.find((p) => p.id === nextPkgId);
    if (!pkg) return;
    setTotalFee(String(pkg.defaultPrice));
    setAmount(String(pkg.defaultPrice));
    const months = pkg.isCustom ? customMonths : pkg.durationMonths;
    const currentExpiry = student.currentExpiry
      ? new Date(student.currentExpiry)
      : new Date();
    setExpiryOverride(
      toDateInputValue(computeRenewedExpiryDate(currentExpiry, months))
    );
  };

  const handleCustomMonthsChange = (monthsVal: number) => {
    const safeMonths = Math.max(1, Math.min(60, monthsVal || 1));
    setCustomMonths(safeMonths);
    const currentExpiry = student.currentExpiry
      ? new Date(student.currentExpiry)
      : new Date();
    setExpiryOverride(
      toDateInputValue(computeRenewedExpiryDate(currentExpiry, safeMonths))
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const numericFee = parseFloat(totalFee);
    const numericAmount = parseFloat(amount || "0");
    if (Number.isNaN(numericFee) || numericFee <= 0) {
      toast.error("Enter a total fee greater than 0");
      return;
    }
    if (Number.isNaN(numericAmount) || numericAmount < 0) {
      toast.error("Amount paid cannot be negative");
      return;
    }
    if (numericAmount > numericFee) {
      toast.error("Amount paid cannot exceed the total fee");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/students/${student.id}/renew`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          packageId,
          customMonths: selectedPackage?.isCustom ? customMonths : undefined,
          totalFee: numericFee,
          amount: numericAmount,
          paymentMethod,
          paymentDueDate: numericAmount < numericFee ? paymentDueDate : undefined,
          customExpiryDate: expiryOverride || undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Renewal failed");
        return;
      }
      toast.success(`Renewed membership for ${student.name}`);
      onOpenChange(false);
      onRenewed();
    } catch {
      toast.error("Network error while renewing package");
    } finally {
      setSubmitting(false);
    }
  };

  const balance = Math.max(0, (parseFloat(totalFee) || 0) - (parseFloat(amount) || 0));

  const isCurrentlyActive =
    student.currentExpiry &&
    new Date(student.currentExpiry) >= new Date(new Date().setHours(0, 0, 0, 0));

  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <RefreshCw className="h-5 w-5 text-primary" />
          RENEW MEMBERSHIP
        </DialogTitle>
        <DialogDescription>
          Extending package for{" "}
          <span className="font-semibold text-foreground">{student.name}</span>.
          {student.currentExpiry && (
            <>
              {" "}
              Current expiry:{" "}
              <span className="text-zinc-200 font-medium">
                {formatDateDisplay(student.currentExpiry)}
              </span>{" "}
              ({isCurrentlyActive ? "extends from current expiry" : "starts from today"}).
            </>
          )}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="space-y-1.5">
          <Label>Package</Label>
          <Select value={packageId} onValueChange={handlePackageChange}>
            <SelectTrigger>
              <SelectValue placeholder="Select package" />
            </SelectTrigger>
            <SelectContent>
              {packages.map((pkg) => (
                <SelectItem key={pkg.id} value={pkg.id}>
                  {pkg.name} — {formatCurrency(pkg.defaultPrice)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedPackage?.isCustom && (
          <div className="space-y-1.5">
            <Label>Custom Duration (Months)</Label>
            <Input
              type="number"
              min={1}
              max={60}
              value={customMonths}
              onChange={(e) =>
                handleCustomMonthsChange(parseInt(e.target.value, 10))
              }
            />
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label>Total Fee (₹)</Label>
            <Input
              type="number"
              step="0.01"
              min="0.01"
              value={totalFee}
              onChange={(e) => setTotalFee(e.target.value)}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label>Paid Now (₹)</Label>
            <Input
              type="number"
              step="0.01"
              min="0"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0 if unpaid"
            />
          </div>

          <div className="space-y-1.5">
            <Label>Payment Method</Label>
            <Select value={paymentMethod} onValueChange={setPaymentMethod}>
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
          </div>
          {balance > 0 && (
            <div className="space-y-1.5">
              <Label>Balance Due Date</Label>
              <DatePicker value={paymentDueDate} onChange={setPaymentDueDate} />
            </div>
          )}
        </div>

        {balance > 0 && (
          <p className="rounded-md border border-amber-500/25 bg-amber-500/5 px-3 py-2 text-xs text-amber-200">
            {formatCurrency(balance)} will be added to Pending Payments.
          </p>
        )}

        <div className="space-y-1.5">
          <Label className="flex items-center gap-1.5">
            <CalendarCheck2 className="h-3.5 w-3.5 text-primary" />
            New Expiry Date
          </Label>
          <DatePicker value={expiryOverride} onChange={setExpiryOverride} />
        </div>

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={submitting}>
            {submitting ? "Processing..." : "Confirm Renewal"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function RenewDialog({
  open,
  onOpenChange,
  student,
  packages,
  onRenewed,
}: RenewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && student ? (
          <RenewDialogForm
            key={student.id}
            student={student}
            packages={packages}
            onOpenChange={onOpenChange}
            onRenewed={onRenewed}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
