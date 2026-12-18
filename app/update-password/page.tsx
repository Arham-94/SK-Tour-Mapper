"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, KeyRound } from "lucide-react";
import { dataRepo, isMockMode } from "@/lib/data";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { useSession } from "@/components/providers/SessionProvider";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Skeleton,
  useToast,
} from "@/components/ui";
import { getPasswordStrength } from "@/lib/utils";

export default function UpdatePasswordPage() {
  const router = useRouter();
  const { user, loading: sessionLoading, logout } = useSession();
  const { toast } = useToast();

  const [checkingSession, setCheckingSession] = useState(true);
  const [hasRecoverySession, setHasRecoverySession] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    async function verifyRecoverySession() {
      if (isMockMode) {
        if (!sessionLoading && active) {
          setHasRecoverySession(Boolean(user));
          setCheckingSession(false);
        }
        return;
      }

      try {
        const supabase = createSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (active) {
          setHasRecoverySession(Boolean(session?.user));
        }
      } catch {
        if (active) setHasRecoverySession(false);
      } finally {
        if (active) setCheckingSession(false);
      }
    }
    void verifyRecoverySession();
    return () => {
      active = false;
    };
  }, [sessionLoading, user]);

  const strength = getPasswordStrength(password);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast({
        title: "Password must be at least 8 characters.",
        type: "error",
      });
      return;
    }
    if (password !== confirm) {
      toast({ title: "Passwords do not match.", type: "error" });
      return;
    }
    setLoading(true);
    try {
      await dataRepo.updatePassword(password);
      await logout();
      toast({
        title: "Password updated! Sign in with your new password.",
        type: "success",
      });
      router.push("/login");
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Failed to update password.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession || (isMockMode && sessionLoading)) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (!hasRecoverySession) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-amber-400 text-xs font-mono uppercase tracking-wider">
              <AlertTriangle className="h-4 w-4" />
              Recovery Link Problem
            </div>
            <CardTitle className="text-2xl text-white">
              This link is invalid or expired
            </CardTitle>
            <CardDescription>
              Password reset links expire quickly and can only be used once.
              Request a fresh link to continue.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2.5">
            <Link href="/forgot-password">
              <Button variant="primary" className="w-full">
                Request a New Reset Link
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="secondary" className="w-full">
                Back to Sign In
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono uppercase tracking-wider">
            <KeyRound className="h-4 w-4" />
            Password Reset
          </div>
          <CardTitle className="text-2xl text-white">
            Set New Password
          </CardTitle>
          <CardDescription>
            Choose a strong new password (at least 8 characters) for your SK
            Tour Mapper account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Input
                label="New Password"
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
              />
              {password.length > 0 && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full transition-all ${
                        strength.label === "Too short"
                          ? "w-1/4 bg-rose-500"
                          : strength.label === "Weak"
                            ? "w-2/4 bg-orange-400"
                            : strength.label === "Fair"
                              ? "w-3/4 bg-amber-300"
                              : "w-full bg-emerald-400"
                      }`}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Strength: <span className={strength.colorClass}>{strength.label}</span>
                    {password.length < 8
                      ? " — Use at least 8 characters"
                      : " — Mix letters, numbers, and symbols"}
                  </p>
                </div>
              )}
            </div>
            <Input
              label="Confirm New Password"
              type="password"
              placeholder="Repeat password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              minLength={8}
              required
            />
            <Button
              type="submit"
              size="lg"
              className="w-full"
              loading={loading}
            >
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
