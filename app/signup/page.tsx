"use client";

import { PRIMARY_REGULATORS } from "@/lib/authorities";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import AuthShell, { authInput, authLabel, authButton, authError, authLink } from "@/components/AuthShell";

export default function SignupPage() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [authority, setAuthority] = useState("DHA");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const res = await fetch("/api/signup", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, authority, email, password }),
    });

    setLoading(false);

    if (!res.ok) {
      const data = await res.json();
      setError(data.error || "Something went wrong.");
      return;
    }

    router.push("/onboarding");
  }

  return (
    <AuthShell
      title="Create your account"
      subtitle="Track every license and get reminded before it lapses."
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className={authLink}>
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="name" className={authLabel}>
            Clinic or business name
          </label>
          <input
            id="name"
            type="text"
            autoComplete="organization"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className={authInput}
            placeholder="e.g. Al Noor Diagnostic Center"
          />
        </div>

        <div>
          <label htmlFor="authority" className={authLabel}>
            Regulating authority
          </label>
          <select
            id="authority"
            value={authority}
            onChange={(e) => setAuthority(e.target.value)}
            className={authInput}
          >
            {PRIMARY_REGULATORS.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </div>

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
            placeholder="you@clinic.ae"
          />
        </div>

        <div>
          <label htmlFor="password" className={authLabel}>
            Password
          </label>
          <input
            id="password"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={authInput}
            placeholder="At least 6 characters"
          />
        </div>

        {error && (
          <p role="alert" className={authError}>
            {error}
          </p>
        )}

        <button type="submit" disabled={loading} className={authButton}>
          {loading ? "Creating account…" : "Create account"}
        </button>
      </form>
    </AuthShell>
  );
}