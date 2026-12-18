"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowLeft, CheckCircle2, Mail } from "lucide-react";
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

function ForgotPasswordForm() {
  const { toast } = useToast();
  const searchParams = useSearchParams();
  const linkInvalid = searchParams.get("error") === "link_invalid";

  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [rateLimitError, setRateLimitError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRateLimitError("");
    if (!email.trim() || !email.includes("@")) {
      toast({ title: "Enter a valid email address.", type: "error" });
      return;
    }

    setLoading(true);
    try {
      const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
      const siteUrl = (configuredSiteUrl || window.location.origin).replace(
        /\/+$/,
        ""
      );
      const redirectTo = `${siteUrl}/auth/callback?next=/update-password`;
      await dataRepo.requestPasswordReset(email, redirectTo);
      setSent(true);
      toast({
        title: "If an account exists for that email, we sent a reset link",
        type: "success",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (
        msg.toLowerCase().includes("too many") ||
        msg.toLowerCase().includes("rate limit")
      ) {
        const friendly = "Too many requests. Please try again in a few minutes.";
        setRateLimitError(friendly);
        toast({ title: friendly, type: "error" });
      } else {
        // Keep response neutral so account existence is never revealed
        setSent(true);
        toast({
          title: "If an account exists for that email, we sent a reset link",
          type: "success",
        });
      }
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

        <CardContent className="space-y-4">
          {linkInvalid && !sent && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
              <span>
                This password reset link is invalid or expired. Please request a
                new one below.
              </span>
            </div>
          )}

          {rateLimitError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {rateLimitError}
            </div>
          )}

          {sent ? (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-4 space-y-3 text-sm text-emerald-100">
              <div className="flex items-center gap-2 font-semibold text-emerald-300">
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                Check Your Inbox
              </div>
              <p className="text-xs text-emerald-200/90">
                If an account exists for that email, we sent a reset link. Open
                it in this browser to choose a new password.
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

export default function ForgotPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-14 text-slate-400">
          Loading...
        </div>
      }
    >
      <ForgotPasswordForm />
    </Suspense>
  );
}
