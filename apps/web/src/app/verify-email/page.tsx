"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type VerifyState = "verifying" | "verified" | "invalid";

function VerifyEmailContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const [state, setState] = useState<VerifyState>("verifying");

  useEffect(() => {
    if (!token) {
      setState("invalid");
      return;
    }

    let cancelled = false;
    api
      .post("/auth/verify-email", { token })
      .then(() => {
        if (!cancelled) {
          setState("verified");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setState("invalid");
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-xl">
          {state === "verifying" ? "Verifying your email…" : state === "verified" ? "Email verified" : "Invalid link"}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {state === "verifying" ? (
          <p className="text-sm text-slate-500">Hang tight, checking your verification link.</p>
        ) : state === "verified" ? (
          <div className="space-y-4">
            <div className="rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
              Your email address is now verified.
            </div>
            <Link href="/login" className="block text-sm font-medium text-violet-600 hover:underline">
              Continue to log in
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
              This verification link is invalid or has expired.
            </div>
            <p className="text-sm text-slate-500">
              Log in and request a new verification email from your account.
            </p>
            <Link href="/login" className="block text-sm font-medium text-violet-600 hover:underline">
              Back to log in
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function VerifyEmailPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <Suspense fallback={null}>
        <VerifyEmailContent />
      </Suspense>
    </main>
  );
}
