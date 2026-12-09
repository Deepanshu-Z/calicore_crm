"use client";

import React, { useCallback, useState } from "react";
import {
  BellRing,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Play,
  RefreshCw,
  Send,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader, readJson } from "@/components/finance/shared";
import type { WhatsAppConfigStatus } from "@/lib/whatsapp";
import { EXPIRED_ALERT_LOOKBACK_DAYS, NEAR_EXPIRY_DAYS } from "@/lib/constants";
import { formatDateDisplay } from "@/lib/utils";
import { format } from "date-fns";

export interface NotificationLogRow {
  id: string;
  kind: "expiry_reminder" | "expired" | "test";
  studentId: string | null;
  studentName: string | null;
  expiryDate: string | null;
  status: "pending" | "sent" | "failed";
  attempts: number;
  error: string | null;
  message: string;
  sentAt: string | null;
  createdAt: string;
}

const KIND_LABEL: Record<NotificationLogRow["kind"], string> = {
  expiry_reminder: `${NEAR_EXPIRY_DAYS}-day reminder`,
  expired: "Expired",
  test: "Test",
};

const PROVIDER_LABEL: Record<string, string> = {
  callmebot: "CallMeBot",
  twilio: "Twilio",
  meta: "WhatsApp Cloud API (Meta)",
};

export function NotificationsWorkspace({
  initialConfig,
  initialLogs,
}: {
  initialConfig: WhatsAppConfigStatus;
  initialLogs: NotificationLogRow[];
}) {
  const [config, setConfig] = useState(initialConfig);
  const [logs, setLogs] = useState(initialLogs);
  const [running, setRunning] = useState(false);
  const [testing, setTesting] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications");
      if (!res.ok) throw new Error();
      const json = await res.json();
      setConfig(json.config);
      setLogs(json.logs);
    } catch {
      toast.error("Could not refresh alert log");
    }
  }, []);

  const runNow = async () => {
    setRunning(true);
    try {
      const res = await fetch("/api/notifications/run", { method: "POST" });
      const json = await readJson<{
        notifications: { configured: boolean; reason?: string; sent: number; failed: number; skipped: number };
      }>(res);
      if (!res.ok) return toast.error(json.error ?? "Run failed");
      const n = json.notifications;
      if (!n.configured) toast.warning(n.reason ?? "WhatsApp is not configured");
      else if (n.failed) toast.error(`${n.sent} sent, ${n.failed} failed — see the log below`);
      else if (n.sent) toast.success(`${n.sent} WhatsApp alert${n.sent === 1 ? "" : "s"} sent`);
      else toast.info(n.reason ?? "Nothing new to send — all alerts are already sent");
      reload();
    } catch {
      toast.error("Network error");
    } finally {
      setRunning(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const res = await fetch("/api/notifications/test", { method: "POST" });
      const json = await readJson(res);
      if (!res.ok) toast.error(json.error ?? "Test message failed");
      else toast.success("Test message sent — check WhatsApp");
      reload();
    } catch {
      toast.error("Network error");
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader eyebrow="Automation" title="WHATSAPP ALERTS">
        <Button type="button" variant="outline" size="sm" onClick={reload}>
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </Button>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className={config.configured ? "border-emerald-500/30" : "border-amber-500/30"}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display text-2xl tracking-wider">
              <MessageCircle className="h-5 w-5 text-primary" />
              STATUS
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <div className="flex items-center gap-2">
              {config.configured ? (
                <Badge variant="success">
                  <CheckCircle2 className="h-3 w-3" /> Connected
                </Badge>
              ) : (
                <Badge variant="warning">
                  <XCircle className="h-3 w-3" /> Not configured
                </Badge>
              )}
            </div>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
              <dt className="text-muted-foreground">Provider</dt>
              <dd>{config.provider ? PROVIDER_LABEL[config.provider] : "—"}</dd>
              <dt className="text-muted-foreground">Sends to</dt>
              <dd className="font-mono">{config.recipientMasked ?? "—"}</dd>
              <dt className="text-muted-foreground">Format</dt>
              <dd>{config.usesTemplate ? "Approved template" : "Text message"}</dd>
            </dl>
            {!config.configured && (
              <p className="rounded-md border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-amber-200">
                Missing in <code>.env</code>: {config.missing.join(", ")}. See the README section “WhatsApp alerts”,
                then restart the server.
              </p>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <Button type="button" size="sm" onClick={runNow} disabled={running}>
                {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
                Run check now
              </Button>
              <Button type="button" size="sm" variant="outline" onClick={sendTest} disabled={testing || !config.configured}>
                {testing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                Send test
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-display text-2xl tracking-wider">
              <BellRing className="h-5 w-5 text-primary" />
              HOW IT WORKS
            </CardTitle>
            <CardDescription>Runs automatically — no action needed once configured.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-sm text-zinc-300 list-disc pl-5">
              <li>
                <strong className="text-foreground">{NEAR_EXPIRY_DAYS} days before</strong> a plan expires you get one
                WhatsApp reminder with the student&apos;s name, mobile, course, expiry date and any pending payment.
              </li>
              <li>
                <strong className="text-foreground">When the plan expires</strong> (the day after the expiry date) you get
                a second alert, and the student moves to the Expired list in Students Data.
              </li>
              <li>
                Each alert is sent <strong className="text-foreground">only once</strong> per plan. Renewing a plan starts
                a fresh cycle for the new expiry date.
              </li>
              <li>
                Failed sends are retried automatically (up to 3 tries). Expired alerts are only sent for plans that
                lapsed in the last {EXPIRED_ALERT_LOOKBACK_DAYS} days, so old records never flood your phone.
              </li>
              <li>
                Checks run every 30 minutes between 9 AM and 9 PM while the server is running, and whenever the daily cron
                endpoint is called.
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="font-display text-2xl tracking-wider">ALERT LOG</CardTitle>
          <CardDescription>Latest 100 messages. Tap a row to see the exact text that was sent.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border border-border overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead>When</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Student</TableHead>
                  <TableHead>Plan expiry</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="h-28 text-center text-muted-foreground">
                      No WhatsApp alerts have been sent yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  logs.map((log) => (
                    <React.Fragment key={log.id}>
                      <TableRow className="cursor-pointer" onClick={() => setExpanded((id) => (id === log.id ? null : log.id))}>
                        <TableCell className="whitespace-nowrap text-zinc-300">
                          {format(new Date(log.sentAt ?? log.createdAt), "dd MMM, hh:mm a")}
                        </TableCell>
                        <TableCell>
                          <Badge variant={log.kind === "expired" ? "destructive" : log.kind === "test" ? "outline" : "warning"}>
                            {KIND_LABEL[log.kind]}
                          </Badge>
                        </TableCell>
                        <TableCell className="font-semibold text-foreground">{log.studentName ?? "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{log.expiryDate ? formatDateDisplay(log.expiryDate) : "—"}</TableCell>
                        <TableCell>
                          {log.status === "sent" ? (
                            <Badge variant="success">Sent</Badge>
                          ) : log.status === "failed" ? (
                            <Badge variant="destructive">Failed ({log.attempts}/3)</Badge>
                          ) : (
                            <Badge variant="secondary">Sending…</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                      {expanded === log.id && (
                        <TableRow className="bg-[#0d0e12] hover:bg-[#0d0e12]">
                          <TableCell colSpan={5}>
                            <pre className="whitespace-pre-wrap font-sans text-xs text-zinc-300">{log.message}</pre>
                            {log.error && <p className="mt-2 text-xs text-red-400">Error: {log.error}</p>}
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
