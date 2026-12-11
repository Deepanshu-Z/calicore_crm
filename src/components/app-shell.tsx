"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Briefcase,
  Dumbbell,
  IndianRupee,
  LineChart,
  LogOut,
  MessageCircle,
  PieChart,
  Receipt,
  ShieldCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { SessionPayload } from "@/lib/auth";

interface NavItem {
  title: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_SECTIONS: { title: string; items: NavItem[] }[] = [
  {
    title: "Members",
    items: [
      { title: "Add Student", href: "/", icon: UserPlus },
      { title: "Students Data", href: "/students-data", icon: Users },
      { title: "Students Analytics", href: "/student-analytics", icon: PieChart },
      { title: "Pending Payments", href: "/payments", icon: IndianRupee },
    ],
  },
  {
    title: "Finance",
    items: [
      { title: "Profit & Loss", href: "/profit-loss", icon: LineChart, adminOnly: true },
      { title: "Expenses", href: "/expenses", icon: Receipt },
      { title: "Staff & Salaries", href: "/staff", icon: Briefcase, adminOnly: true },
      { title: "Revenue Analytics", href: "/analytics", icon: BarChart3 },
    ],
  },
  {
    title: "Automation",
    items: [{ title: "WhatsApp Alerts", href: "/notifications", icon: MessageCircle, adminOnly: true }],
  },
];

function isActivePath(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNavContent({ user }: { user: SessionPayload }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setMobileOpen } = useSidebar();

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      toast.success("Signed out");
      router.push("/login");
      router.refresh();
    } catch {
      toast.error("Failed to sign out");
    }
  };

  return (
    <>
      <SidebarHeader>
        <Link
          href="/"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-3 group"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-[0_0_20px_-4px_rgba(200,255,0,0.5)]">
            <Dumbbell className="h-5 w-5 stroke-[2.5]" />
          </div>
          <div>
            <span className="font-display text-2xl tracking-widest text-foreground block leading-none">
              CALICORE
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">
              Gym CRM
            </span>
          </div>
        </Link>
      </SidebarHeader>

      <SidebarContent className="space-y-5">
        {NAV_SECTIONS.map((section) => {
          const items = section.items.filter((i) => !i.adminOnly || user.role === "admin");
          if (items.length === 0) return null;
          return (
            <div key={section.title}>
              <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-zinc-500">
                {section.title}
              </div>
              <SidebarMenu>
                {items.map((item) => {
                  const Icon = item.icon;
                  const active = isActivePath(pathname, item.href);
                  return (
                    <SidebarMenuItem key={item.href}>
                      <Link
                        href={item.href}
                        onClick={() => setMobileOpen(false)}
                        className="block"
                      >
                        <SidebarMenuButton isActive={active} type="button">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span>{item.title}</span>
                        </SidebarMenuButton>
                      </Link>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </div>
          );
        })}
      </SidebarContent>

      <SidebarFooter>
        <div className="rounded-lg border border-border bg-[#111216] p-3 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {user.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
            <Badge
              variant={user.role === "admin" ? "default" : "secondary"}
              className="uppercase text-[10px] shrink-0"
            >
              <ShieldCheck className="h-3 w-3" />
              {user.role}
            </Badge>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="w-full justify-center text-xs"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </Button>
        </div>
      </SidebarFooter>
    </>
  );
}

export function AppShell({
  user,
  children,
}: {
  user: SessionPayload;
  children: React.ReactNode;
}) {
  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarNavContent user={user} />
      </Sidebar>

      <div className="flex flex-1 flex-col min-w-0">
        {/* Mobile top header bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 backdrop-blur px-4 lg:hidden">
          <div className="flex items-center gap-3">
            <SidebarTrigger />
            <div className="flex items-center gap-2">
              <Dumbbell className="h-5 w-5 text-primary" />
              <span className="font-display text-xl tracking-widest">
                CALICORE
              </span>
            </div>
          </div>
          <Badge variant="outline" className="uppercase text-[10px]">
            {user.role}
          </Badge>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </SidebarProvider>
  );
}
