"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Lock, Mail, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("admin@calicore.gym");
  const [password, setPassword] = useState("admin123");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Invalid email or password");
        return;
      }
      toast.success(`Welcome back, ${data.user.name}`);
      router.push("/");
      router.refresh();
    } catch {
      toast.error("Unable to reach authentication server");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4 py-12 relative overflow-hidden">
      {/* Subtle athletic grid glow */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_center,rgba(200,255,0,0.08),transparent_55%)]" />

      <div className="w-full max-w-md space-y-6 relative z-10">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-[0_0_30px_-5px_rgba(200,255,0,0.55)]">
            <Dumbbell className="h-7 w-7 stroke-[2.5]" />
          </div>
          <h1 className="font-display text-5xl tracking-widest text-foreground mt-2">
            CALICORE CRM
          </h1>
          <p className="text-sm text-muted-foreground">
            Member Operations, Renewals & Revenue Command Center
          </p>
        </div>

        <Card className="border-border/90 bg-card/95 backdrop-blur">
          <CardHeader>
            <CardTitle className="font-display text-2xl tracking-wider">
              STAFF SIGN IN
            </CardTitle>
            <CardDescription>
              Sign in with your admin or front-desk staff account.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@calicore.gym"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">Password</Label>
                <div className="relative">
                  <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-9"
                    required
                  />
                </div>
              </div>

              <Button type="submit" className="w-full" size="lg" disabled={loading}>
                {loading ? "Signing In..." : "Access Dashboard"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            <div className="rounded-lg border border-border bg-[#0d0e12] p-3 space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                Seeded Demo Accounts
              </p>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs justify-start"
                  onClick={() => {
                    setEmail("admin@calicore.gym");
                    setPassword("admin123");
                  }}
                >
                  Admin Preset
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="text-xs justify-start"
                  onClick={() => {
                    setEmail("staff@calicore.gym");
                    setPassword("staff123");
                  }}
                >
                  Staff Preset
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
