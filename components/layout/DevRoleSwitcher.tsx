"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronDown, ChevronUp, RotateCcw, Wrench } from "lucide-react";
import { useSession } from "@/components/providers/SessionProvider";
import { useToast } from "@/components/ui";
import { dataRepo } from "@/lib/data";
import type { UserRole } from "@/lib/types";
import { cn, roleLabel } from "@/lib/utils";

const ROLES: Array<{ key: UserRole | "guest"; label: string }> = [
  { key: "guest", label: "Guest" },
  { key: "player", label: roleLabel("player") },
  { key: "admin", label: roleLabel("admin") },
  { key: "superuser", label: roleLabel("superuser") },
];

export function DevRoleSwitcher() {
  const { user, switchRole } = useSession();
  const { toast } = useToast();
  const router = useRouter();
  const [expanded, setExpanded] = useState(true);

  if (
    process.env.NODE_ENV !== "development" ||
    process.env.NEXT_PUBLIC_USE_MOCK !== "true"
  ) {
    return null;
  }

  const currentRole: UserRole | "guest" = user?.role ?? "guest";

  const handleSwitch = async (role: UserRole | "guest") => {
    await switchRole(role);
    toast({
      title: `Switched to ${role === "guest" ? "Signed Out (Guest)" : roleLabel(role).toUpperCase()}`,
      type: "info",
    });
    router.refresh();
  };

  const handleReset = async () => {
    await dataRepo.resetMockData();
    await switchRole("player");
    toast({
      title: "Mock database reset to seed state",
      type: "success",
    });
    window.location.reload();
  };

  return (
    <div className="fixed bottom-3 right-3 z-50">
      <div className="rounded-2xl border border-violet-500/40 bg-[#0b1022]/95 shadow-2xl shadow-black/70 backdrop-blur-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800/50 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Wrench className="h-3.5 w-3.5 text-violet-400" />
            <span>Switch role</span>
            <span className="rounded bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] uppercase text-violet-300">
              {currentRole === "guest" ? "Guest" : roleLabel(currentRole)}
            </span>
          </span>
          {expanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {expanded && (
          <div className="border-t border-slate-800/90 p-2.5 space-y-2">
            <div className="grid grid-cols-4 gap-1">
              {ROLES.map((r) => {
                const active = currentRole === r.key;
                return (
                  <button
                    key={r.key}
                    type="button"
                    onClick={() => handleSwitch(r.key)}
                    className={cn(
                      "rounded-lg px-2 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer",
                      active
                        ? "bg-gradient-to-r from-violet-600 to-cyan-500 text-white"
                        : "bg-slate-800/80 text-slate-300 hover:bg-slate-700"
                    )}
                  >
                    {r.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-400">
              <span className="truncate max-w-[160px] font-mono">
                {user ? user.ign : "Not signed in"}
              </span>
              <button
                type="button"
                onClick={handleReset}
                title="Reset mock store to initial seed"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 hover:text-orange-300 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
