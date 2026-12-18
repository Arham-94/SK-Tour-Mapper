"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Lock } from "lucide-react";
import { dataRepo } from "@/lib/data";
import { useSession } from "@/components/providers/SessionProvider";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  PlayerName,
  useToast,
} from "@/components/ui";
import { getPasswordStrength } from "@/lib/utils";

export default function ChangePasswordPage() {
  const router = useRouter();
  const { user, loading: sessionLoading } = useSession();
  const { toast } = useToast();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (sessionLoading) {
    return (
      <div className="mx-auto max-w-md px-4 py-14 text-slate-400">
        Loading...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EmptyState
          icon={Lock}
          title="Sign in required"
          description="You must be signed in to change your password."
          action={
            <Link href="/login?next=/change-password">
              <Button>Log in</Button>
            </Link>
          }
        />
      </div>
    );
  }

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
    setSubmitting(true);
    try {
      await dataRepo.updatePassword(password);
      toast({
        title: "Password changed!",
        type: "success",
      });
      setPassword("");
      setConfirm("");
      router.push("/profile");
    } catch (err) {
      toast({
        title:
          err instanceof Error ? err.message : "Failed to change password.",
        type: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-12 sm:px-6 space-y-4">
      <Link
        href="/profile"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-cyan-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Profile
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono uppercase tracking-wider">
            <KeyRound className="h-4 w-4" />
            Account Security
          </div>
          <CardTitle className="text-2xl text-white">Change Password</CardTitle>
          <CardDescription>
            Update the password for{" "}
            <span className="font-mono text-slate-200">
              <PlayerName ign={user.ign} />
            </span>
            .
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
                <p className="text-[11px] text-slate-400">
                  Strength:{" "}
                  <span className="text-slate-200">
                    {getPasswordStrength(password).label}
                  </span>
                </p>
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
              loading={submitting}
            >
              Save New Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
