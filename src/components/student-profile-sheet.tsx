"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  CreditCard,
  History,
  Mail,
  Phone,
  RefreshCw,
  Save,
  User,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { DatePicker } from "@/components/ui/date-picker";
import { RenewDialog, type PackageOption } from "@/components/renew-dialog";
import {
  formatCurrency,
  formatDateDisplay,
  getDaysDeltaFromToday,
  toDateInputValue,
} from "@/lib/utils";
import type { StudentProfileDetail } from "@/lib/gym-queries";

interface StudentProfileSheetProps {
  studentId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  packages: PackageOption[];
  onUpdated: () => void;
}

export function StudentProfileSheet({
  studentId,
  open,
  onOpenChange,
  packages,
  onUpdated,
}: StudentProfileSheetProps) {
  const [profile, setProfile] = useState<StudentProfileDetail | null>(null);
  const [saving, setSaving] = useState(false);
  const [renewOpen, setRenewOpen] = useState(false);

  // Editable fields
  const [name, setName] = useState("");
  const [age, setAge] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [expiryDate, setExpiryDate] = useState("");
  const [price, setPrice] = useState("");

  const applyProfile = useCallback((data: StudentProfileDetail) => {
    setProfile(data);
    setName(data.name);
    setAge(String(data.age));
    setPhone(data.phone);
    setEmail(data.email);
    setExpiryDate(
      data.membership ? toDateInputValue(data.membership.expiryDate) : ""
    );
    setPrice(
      data.transactions[0] ? String(data.transactions[0].amount) : ""
    );
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!studentId) return;
    try {
      const res = await fetch(`/api/students/${studentId}`);
      if (!res.ok) throw new Error("Failed");
      const data: StudentProfileDetail = await res.json();
      applyProfile(data);
    } catch {
      toast.error("Could not load student profile");
    }
  }, [studentId, applyProfile]);

  useEffect(() => {
    if (!open || !studentId) return;
    let cancelled = false;
    fetch(`/api/students/${studentId}`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed");
        return res.json() as Promise<StudentProfileDetail>;
      })
      .then((data) => {
        if (!cancelled) applyProfile(data);
      })
      .catch(() => {
        if (!cancelled) toast.error("Could not load student profile");
      });
    return () => {
      cancelled = true;
    };
  }, [open, studentId, applyProfile]);

  const loading = open && Boolean(studentId) && profile?.id !== studentId;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentId) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/students/${studentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          age: Number(age),
          phone,
          email,
          expiryDate: expiryDate || undefined,
          amount: price ? Number(price) : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error ?? "Failed to save changes");
        return;
      }
      applyProfile(json);
      toast.success("Member profile updated");
      onUpdated();
    } catch {
      toast.error("Network error while saving profile");
    } finally {
      setSaving(false);
    }
  };

  const daysDelta = profile?.membership
    ? getDaysDeltaFromToday(profile.membership.expiryDate)
    : null;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full sm:max-w-xl space-y-6">
          <SheetHeader>
            <div className="flex items-center justify-between pr-8">
              <SheetTitle className="text-3xl">
                {profile && !loading ? profile.name : "MEMBER PROFILE"}
              </SheetTitle>
              {profile && !loading && profile.membership && (
                <Badge
                  variant={
                    profile.membership.status === "expired"
                      ? "destructive"
                      : daysDelta !== null && daysDelta <= 7
                        ? "warning"
                        : "success"
                  }
                  className="uppercase"
                >
                  {profile.membership.status === "expired"
                    ? `Expired (${Math.abs(daysDelta ?? 0)}d ago)`
                    : daysDelta !== null && daysDelta <= 7
                      ? `Expiring in ${daysDelta}d`
                      : "Active"}
                </Badge>
              )}
            </div>
            <SheetDescription>
              View and edit member details, manage membership expiry, or renew their package.
            </SheetDescription>
          </SheetHeader>

          {loading ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              Loading member profile...
            </div>
          ) : profile ? (
            <div className="space-y-6">
              {/* Prominent Renew Package Callout */}
              <div className="rounded-xl border border-primary/30 bg-primary/5 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-primary">
                    Current Package
                  </p>
                  <p className="text-base font-semibold text-foreground">
                    {profile.membership?.packageName ?? "No Active Package"}
                  </p>
                  {profile.membership && (
                    <p className="text-xs text-muted-foreground">
                      Started {formatDateDisplay(profile.membership.startDate)} • Expires{" "}
                      <span className="text-zinc-200 font-medium">
                        {formatDateDisplay(profile.membership.expiryDate)}
                      </span>
                    </p>
                  )}
                </div>
                <Button
                  type="button"
                  size="lg"
                  onClick={() => setRenewOpen(true)}
                  className="shrink-0"
                >
                  <RefreshCw className="h-4 w-4" />
                  Renew Package
                </Button>
              </div>

              {/* Edit Student Details Form */}
              <form onSubmit={handleSave} className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                    <User className="h-3.5 w-3.5 text-primary" />
                    Member Details
                  </h4>
                  <span className="text-[11px] text-muted-foreground">
                    Added by {profile.createdByName}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label>Full Name</Label>
                    <Input
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Age</Label>
                    <Input
                      type="number"
                      min={5}
                      max={100}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1">
                      <Phone className="h-3 w-3" /> Phone
                    </Label>
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1">
                      <Mail className="h-3 w-3" /> Email
                    </Label>
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.membership && (
                    <div className="space-y-1.5">
                      <Label className="flex items-center gap-1">
                        <Calendar className="h-3 w-3" /> Expiry Date
                      </Label>
                      <DatePicker value={expiryDate} onChange={setExpiryDate} />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <Label className="flex items-center gap-1">
                      <CreditCard className="h-3 w-3" /> Latest Paid Price (₹)
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      min="1"
                      value={price}
                      onChange={(e) => setPrice(e.target.value)}
                      placeholder="1500"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <Button type="submit" variant="secondary" disabled={saving}>
                    <Save className="h-4 w-4" />
                    {saving ? "Saving..." : "Save Profile Changes"}
                  </Button>
                </div>
              </form>

              <Separator />

              {/* Renewal History */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-primary" />
                  Renewal History ({profile.renewalHistory.length})
                </h4>
                {profile.renewalHistory.length === 0 ? (
                  <p className="text-xs text-muted-foreground rounded-lg border border-border/70 bg-[#0d0e12] p-3">
                    No renewals logged yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {profile.renewalHistory.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-lg border border-border/70 bg-[#0d0e12] px-3.5 py-2.5 text-xs"
                      >
                        <div>
                          <span className="text-zinc-400">
                            {formatDateDisplay(item.previousExpiry)}
                          </span>{" "}
                          <span className="text-primary mx-1">→</span>{" "}
                          <span className="font-semibold text-zinc-100">
                            {formatDateDisplay(item.newExpiry)}
                          </span>
                        </div>
                        <span className="text-muted-foreground">
                          Renewed {formatDateDisplay(item.renewedAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <Separator />

              {/* Transaction History */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  <CreditCard className="h-3.5 w-3.5 text-primary" />
                  Transactions ({profile.transactions.length})
                </h4>
                <div className="space-y-2">
                  {profile.transactions.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between rounded-lg border border-border/70 bg-[#0d0e12] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <Badge
                          variant={tx.type === "renewal" ? "default" : "secondary"}
                          className="uppercase text-[10px]"
                        >
                          {tx.type}
                        </Badge>
                        <span className="text-zinc-300 capitalize">
                          {tx.paymentMethod.replace("_", " ")}
                        </span>
                        <span className="text-muted-foreground">
                          • {formatDateDisplay(tx.transactionDate)}
                        </span>
                      </div>
                      <span className="font-semibold text-foreground">
                        {formatCurrency(tx.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </SheetContent>
      </Sheet>

      <RenewDialog
        open={renewOpen}
        onOpenChange={setRenewOpen}
        student={
          profile
            ? {
                id: profile.id,
                name: profile.name,
                currentExpiry: profile.membership?.expiryDate ?? null,
                currentPackageId: profile.membership?.packageId ?? null,
              }
            : null
        }
        packages={packages}
        onRenewed={() => {
          refreshProfile();
          onUpdated();
        }}
      />
    </>
  );
}
