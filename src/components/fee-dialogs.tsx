"use client";

import React, { useState } from "react";
import { IndianRupee, Pencil } from "lucide-react";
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
import { DatePicker } from "@/components/ui/date-picker";
import { PaymentMethodSelect, readJson } from "@/components/finance/shared";
import { formatCurrency, toDateInputValue } from "@/lib/utils";

export interface FeePaymentTarget {
  feeId: string;
  studentName: string;
  description: string;
  total: number;
  paid: number;
  remaining: number;
  dueDate: string;
}

function RecordPaymentForm({
  fee,
  onDone,
  onCancel,
}: {
  fee: FeePaymentTarget;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState(String(fee.remaining));
  const [method, setMethod] = useState("upi");
  const [date, setDate] = useState(toDateInputValue(new Date()));
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!value || value <= 0) return toast.error("Enter an amount greater than 0");
    if (value > fee.remaining + 0.001) {
      return toast.error(`Amount cannot exceed the remaining ${formatCurrency(fee.remaining)}`);
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/fees/${fee.feeId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: value, paymentMethod: method, paymentDate: date }),
      });
      const json = await readJson(res);
      if (!res.ok) return toast.error(json.error ?? "Could not record payment");
      toast.success(`${formatCurrency(value)} received from ${fee.studentName}`);
      onDone();
    } catch {
      toast.error("Network error while recording payment");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-[#0d0e12] p-3 text-xs">
        <div>
          <p className="text-muted-foreground">Total fee</p>
          <p className="font-semibold text-foreground">{formatCurrency(fee.total)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Paid</p>
          <p className="font-semibold text-emerald-400">{formatCurrency(fee.paid)}</p>
        </div>
        <div>
          <p className="text-muted-foreground">Remaining</p>
          <p className="font-semibold text-amber-300">{formatCurrency(fee.remaining)}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Amount received (₹)</Label>
          <Input
            type="number"
            step="0.01"
            min="0.01"
            max={fee.remaining}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label>Payment mode</Label>
          <PaymentMethodSelect value={method} onChange={setMethod} />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label>Payment date</Label>
        <DatePicker value={date} onChange={setDate} />
      </div>
      <DialogFooter className="gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Record Payment"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function RecordFeePaymentDialog({
  fee,
  open,
  onOpenChange,
  onSaved,
}: {
  fee: FeePaymentTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <IndianRupee className="h-5 w-5 text-primary" />
            RECORD PAYMENT
          </DialogTitle>
          <DialogDescription>
            {fee ? (
              <>
                <span className="font-semibold text-foreground">{fee.studentName}</span> ·{" "}
                {fee.description}
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        {open && fee && (
          <RecordPaymentForm
            key={fee.feeId}
            fee={fee}
            onCancel={() => onOpenChange(false)}
            onDone={() => {
              onOpenChange(false);
              onSaved();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function EditFeeForm({
  fee,
  onDone,
  onCancel,
}: {
  fee: FeePaymentTarget;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [total, setTotal] = useState(String(fee.total));
  const [dueDate, setDueDate] = useState(toDateInputValue(fee.dueDate));
  const [saving, setSaving] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(total);
    if (!value || value <= 0) return toast.error("Total fee must be greater than 0");
    if (value + 0.001 < fee.paid) {
      return toast.error(`Total fee cannot be less than the ${formatCurrency(fee.paid)} already paid`);
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/fees/${fee.feeId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totalAmount: value, dueDate }),
      });
      const json = await readJson(res);
      if (!res.ok) return toast.error(json.error ?? "Could not update fee");
      toast.success("Fee updated");
      onDone();
    } catch {
      toast.error("Network error while updating fee");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Total course fee (₹)</Label>
        <Input
          type="number"
          step="0.01"
          min="0.01"
          value={total}
          onChange={(e) => setTotal(e.target.value)}
          required
        />
        <p className="text-[11px] text-muted-foreground">
          Already paid: {formatCurrency(fee.paid)}
        </p>
      </div>
      <div className="space-y-1.5">
        <Label>Payment due date</Label>
        <DatePicker value={dueDate} onChange={setDueDate} />
      </div>
      <DialogFooter className="gap-2 pt-1">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? "Saving..." : "Save Fee"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function EditFeeDialog({
  fee,
  open,
  onOpenChange,
  onSaved,
}: {
  fee: FeePaymentTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-primary" />
            EDIT FEE
          </DialogTitle>
          <DialogDescription>
            {fee ? (
              <>
                <span className="font-semibold text-foreground">{fee.studentName}</span> ·{" "}
                {fee.description}
              </>
            ) : null}
          </DialogDescription>
        </DialogHeader>
        {open && fee && (
          <EditFeeForm
            key={fee.feeId}
            fee={fee}
            onCancel={() => onOpenChange(false)}
            onDone={() => {
              onOpenChange(false);
              onSaved();
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
