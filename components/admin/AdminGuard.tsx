"use client";

import React, { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { useSession } from "@/components/providers/SessionProvider";
import { Skeleton } from "@/components/ui";

export interface AdminGuardProps {
  children: React.ReactNode;
  requireSuperuser?: boolean;
}

export function AdminGuard({
  children,
  requireSuperuser = false,
}: AdminGuardProps) {
  const { user, loading } = useSession();
  const router = useRouter();

  const isAuthorized = Boolean(
    user &&
      (requireSuperuser
        ? user.role === "superuser"
        : user.role === "admin" || user.role === "superuser")
  );

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login");
    } else if (!isAuthorized) {
      router.replace("/");
    }
  }, [loading, user, isAuthorized, router]);

  if (loading || !isAuthorized) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 space-y-4">
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <ShieldAlert className="h-4 w-4 text-violet-400" />
          <span>Checking permissions...</span>
        </div>
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  return <>{children}</>;
}
