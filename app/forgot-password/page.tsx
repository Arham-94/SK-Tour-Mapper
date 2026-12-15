"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Mail } from "lucide-react";
import { dataRepo } from "@/lib/data";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  useToast,
} from "@/components/ui";

export default function ForgotPasswordPage() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      toast({ title: "Enter a valid email address.", type: "error" });
      return;
    }
    setLoading(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=/update-password`;
      await dataRepo.requestPasswordReset(email, redirectTo);
      setSent(true);
      toast({
        title: "Password reset email sent",
        description: "Check your inbox for the reset link.",
        type: "success",
      });
    } catch (err) {
      toast({
        title: err instanceof Error ? err.message : "Failed to send reset link.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-14 sm:px-6 space-y-4">
      <Link
        href="/login"
        className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-cyan-300"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Login
      </Link>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-cyan-400 text-xs font-mono uppercase tracking-wider">
            <Mail className="h-4 w-4" />
            Password Recovery
          </div>
          <CardTitle className="text-2xl text-white">Reset Password</CardTitle>
          <CardDescription>
            Enter your account email and we will send you a link to set a new
            password.
          </CardDescription>
        </CardHeader>

        <CardContent>
          {sent ? (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-3 text-sm text-emerald-100">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                Reset Link Sent
              </div>
              <p className="text-xs text-emerald-200/90">
                If an account exists for <strong className="font-mono">{email}</strong>,
                check your email and follow the link to update your password.
              </p>
              <Link href="/login" className="block pt-1">
                <Button variant="secondary" size="sm" className="w-full">
                  Return to Sign In
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                label="Email Address"
                type="email"
                placeholder="player@sktourmapper.gg"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <Button
                type="submit"
                size="lg"
                className="w-full"
                loading={loading}
              >
                Send Reset Link
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
