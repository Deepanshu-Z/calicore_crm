"use client";

import React, { useCallback, useState } from "react";
import { AlertTriangle, Check, Clock, Eye, MessageCircle, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RenewDialog, type PackageOption } from "@/components/renew-dialog";
import { StudentProfileSheet } from "@/components/student-profile-sheet";
import type { AlertState, ExpiryStudentItem } from "@/lib/gym-queries";
import { NEAR_EXPIRY_DAYS, courseLabel } from "@/lib/constants";
import { formatCurrency, formatDateDisplay } from "@/lib/utils";

function AlertBadge({ state }: { state: AlertState }) {
  if (state === "sent") {
    return (
      <Badge variant="success" className="whitespace-nowrap">
        <Check className="h-3 w-3" /> Sent
      </Badge>
    );
  }
  if (state === "failed") {
    return (
      <Badge variant="destructive" className="whitespace-nowrap">
        <X className="h-3 w-3" /> Failed
      </Badge>
    );
  }
  if (state === "pending") return <Badge variant="secondary">Sending…</Badge>;
  return <span className="text-xs text-muted-foreground">Not yet</span>;
}

interface StudentsDataWorkspaceProps {
  initialData: {
    nearExpiry: ExpiryStudentItem[];
    expired: ExpiryStudentItem[];
  };
  packages: PackageOption[];
}

export function StudentsDataWorkspace({
  initialData,
  packages,
}: StudentsDataWorkspaceProps) {
  const [data, setData] = useState(initialData);
  const [refreshing, setRefreshing] = useState(false);

  // Quick renew dialog state
  const [renewTarget, setRenewTarget] = useState<{
    id: string;
    name: string;
    currentExpiry: string | null;
    currentPackageId?: string | null;
  } | null>(null);
  const [renewOpen, setRenewOpen] = useState(false);

  // Profile drawer state
  const [profileStudentId, setProfileStudentId] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);

  const refreshLists = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/students-data");
      if (!res.ok) throw new Error("Failed");
      const json = await res.json();
      setData(json);
    } catch {
      toast.error("Could not refresh students data");
    } finally {
      setRefreshing(false);
    }
  }, []);

  const renderTable = (
    items: ExpiryStudentItem[],
    mode: "near" | "expired"
  ) => (
    <div className="rounded-lg border border-border overflow-hidden">
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Student</TableHead>
            <TableHead>Contact</TableHead>
            <TableHead>Package</TableHead>
            <TableHead>Expiry Date</TableHead>
            <TableHead>
              {mode === "near" ? "Days Remaining" : "Days Overdue"}
            </TableHead>
            <TableHead>Pending</TableHead>
            <TableHead>
              <span className="inline-flex items-center gap-1">
                <MessageCircle className="h-3 w-3" /> Alert
              </span>
            </TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={8}
                className="h-28 text-center text-muted-foreground"
              >
                No members in this category right now.
              </TableCell>
            </TableRow>
          ) : (
            items.map((item) => {
              const overdueDays = Math.abs(item.daysDelta);
              return (
                <TableRow key={item.id}>
                  <TableCell>
                    <p className="font-semibold text-foreground whitespace-nowrap">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{courseLabel(item.course)}</p>
                  </TableCell>
                  <TableCell>
                    <div className="text-xs space-y-0.5">
                      <p className="text-zinc-200 whitespace-nowrap">{item.phone}</p>
                      <p className="text-muted-foreground">{item.email}</p>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{item.packageName}</Badge>
                  </TableCell>
                  <TableCell className="text-zinc-200">
                    {formatDateDisplay(item.expiryDate)}
                  </TableCell>
                  <TableCell>
                    {mode === "near" ? (
                      <Badge variant="warning">
                        {item.daysDelta === 0
                          ? "Expires Today"
                          : `${item.daysDelta} day${item.daysDelta === 1 ? "" : "s"} left`}
                      </Badge>
                    ) : (
                      <Badge variant="destructive">
                        {overdueDays} day{overdueDays === 1 ? "" : "s"} overdue
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    {item.pendingAmount > 0 ? (
                      <span className="font-semibold text-amber-300">
                        {formatCurrency(item.pendingAmount)}
                      </span>
                    ) : (
                      <span className="text-xs text-muted-foreground">Nil</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <AlertBadge state={item.alertState} />
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          setRenewTarget({
                            id: item.id,
                            name: item.name,
                            currentExpiry: item.expiryDate,
                            currentPackageId: item.packageId,
                          });
                          setRenewOpen(true);
                        }}
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Renew
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setProfileStudentId(item.id);
                          setProfileOpen(true);
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Profile
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </Table>
    </div>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-primary">
            Retention & Follow-up
          </p>
          <h1 className="font-display text-4xl sm:text-5xl tracking-wider text-foreground mt-1">
            STUDENTS DATA
          </h1>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refreshLists}
          disabled={refreshing}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
          />
          Sync Status
        </Button>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-amber-500/25 bg-amber-500/5">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2 text-amber-300 font-semibold uppercase text-xs tracking-wider">
              <Clock className="h-4 w-4" />
              Near Expiry (Next {NEAR_EXPIRY_DAYS} Days)
            </CardDescription>
            <CardTitle className="font-display text-4xl text-foreground">
              {data.nearExpiry.length}
            </CardTitle>
          </CardHeader>
        </Card>

        <Card className="border-red-500/25 bg-red-500/5">
          <CardHeader className="pb-2">
            <CardDescription className="flex items-center gap-2 text-red-400 font-semibold uppercase text-xs tracking-wider">
              <AlertTriangle className="h-4 w-4" />
              Expired Packages
            </CardDescription>
            <CardTitle className="font-display text-4xl text-foreground">
              {data.expired.length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="near-expiry" className="w-full">
        <TabsList>
          <TabsTrigger value="near-expiry">
            <Clock className="h-4 w-4" />
            Near Expiry ({data.nearExpiry.length})
          </TabsTrigger>
          <TabsTrigger value="expired">
            <AlertTriangle className="h-4 w-4" />
            Expired ({data.expired.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="near-expiry">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-2xl tracking-wider">
                EXPIRING WITHIN {NEAR_EXPIRY_DAYS} DAYS
              </CardTitle>
              <CardDescription>
                A WhatsApp reminder is sent to you automatically {NEAR_EXPIRY_DAYS} days before each plan expires.
              </CardDescription>
            </CardHeader>
            <CardContent>{renderTable(data.nearExpiry, "near")}</CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="expired">
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-2xl tracking-wider">
                EXPIRED MEMBERSHIPS
              </CardTitle>
              <CardDescription>
                All members whose package expiry date has already passed. You get a WhatsApp alert when each plan expires.
              </CardDescription>
            </CardHeader>
            <CardContent>{renderTable(data.expired, "expired")}</CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <RenewDialog
        open={renewOpen}
        onOpenChange={setRenewOpen}
        student={renewTarget}
        packages={packages}
        onRenewed={refreshLists}
      />

      <StudentProfileSheet
        studentId={profileStudentId}
        open={profileOpen}
        onOpenChange={setProfileOpen}
        packages={packages}
        onUpdated={refreshLists}
      />
    </div>
  );
}
