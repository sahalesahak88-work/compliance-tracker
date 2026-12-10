"use client";

import { useState } from "react";
import Link from "next/link";
import AuthShell, { authInput, authLabel, authButton, authError, authLink } from "@/components/AuthShell";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await fetch("/api/forgot-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });

    setLoading(false);

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong.");
      return;
    }

    // The API always returns the same generic message whether or not
    // the email is registered, so this screen never reveals which
    // case happened either.
    setSent(true);
  }

  const back = (
    <Link href="/login" className={authLink}>
      Back to log in
    </Link>
  );

  if (sent) {
    return (
      <AuthShell
        title="Check your email"
        subtitle={
          <>
            If an account exists for <span className="text-ink-soft">{email}</span>, we&apos;ve
            sent a link to reset your password. It expires in 1 hour.
          </>
        }
        footer={back}
      >
        {null}
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email and we'll send you a link to reset your password."
      footer={back}
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="email" className={authLabel}>
            Email
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={authInput}
          />
        </div>

        {error && (
          <p role="alert" className={authError}>
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className={authButton}>
          {loading ? "Sending…" : "Send reset link"}
        </button>
      </form>
    </AuthShell>
  );
}
