"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound } from "lucide-react";
import { dataRepo } from "@/lib/data";
import { useSession } from "@/components/providers/SessionProvider";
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

export default function UpdatePasswordPage() {
  const router = useRouter();
  const { refreshUser } = useSession();
  const { toast } = useToast();

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      toast({
        title: "Password must be at least 6 characters.",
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
      await refreshUser();
      toast({
        title: "Password updated successfully!",
        type: "success",
      });
      router.push("/profile");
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
            Choose a strong new password for your SK Tour Mapper account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="New Password"
              type="password"
              placeholder="At least 6 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            <Input
              label="Confirm New Password"
              type="password"
              placeholder="Repeat password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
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
