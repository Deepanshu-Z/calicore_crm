import React from "react";
import { ShieldAlert } from "lucide-react";

export function AdminOnly({ section }: { section: string }) {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-xl border border-border bg-card p-8 text-center space-y-3">
      <ShieldAlert className="mx-auto h-10 w-10 text-amber-300" />
      <h1 className="font-display text-3xl tracking-wider">ADMIN ONLY</h1>
      <p className="text-sm text-muted-foreground">
        {section} contains confidential financial information and is only available to admin accounts.
      </p>
    </div>
  );
}
