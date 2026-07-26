"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import { login, register } from "@/lib/api";
import { setSession } from "@/lib/auth";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const next = searchParams.get("next") || "/workflows";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("demo@n8n.local");
  const [password, setPassword] = useState("password123");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result =
        mode === "login"
          ? await login(email, password)
          : await register(email, password, name || undefined);
      setSession(result.token, result.user);
      router.replace(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Auth failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="relative flex min-h-screen items-center justify-center px-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,_#1a2438_0%,_#0b0f14_55%)]"
      />
      <form
        onSubmit={submit}
        className="w-full max-w-sm space-y-4 rounded-xl border border-[#1e2736] bg-[#121821] p-6"
      >
        <div>
          <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
            n8n-clone
          </p>
          <h1 className="mt-1 text-xl font-semibold text-white">
            {mode === "login" ? "Sign in" : "Create account"}
          </h1>
        </div>

        {mode === "register" && (
          <label className="block">
            <span className="mb-1 block text-xs text-slate-500">Name</span>
            <input
              className="field-input w-full"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
        )}

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Email</span>
          <input
            type="email"
            required
            className="field-input w-full"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="block">
          <span className="mb-1 block text-xs text-slate-500">Password</span>
          <input
            type="password"
            required
            minLength={6}
            className="field-input w-full"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>

        {error && <p className="text-xs text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-md bg-[#ea4b71] px-3 py-2 text-sm font-medium text-white hover:bg-[#d63e63] disabled:opacity-60"
        >
          {busy ? "Please wait…" : mode === "login" ? "Sign in" : "Register"}
        </button>

        <p className="text-center text-xs text-slate-500">
          {mode === "login" ? (
            <>
              No account?{" "}
              <button
                type="button"
                className="text-sky-400 hover:underline"
                onClick={() => setMode("register")}
              >
                Register
              </button>
            </>
          ) : (
            <>
              Have an account?{" "}
              <button
                type="button"
                className="text-sky-400 hover:underline"
                onClick={() => setMode("login")}
              >
                Sign in
              </button>
            </>
          )}
        </p>

        <p className="text-center text-[11px] text-slate-600">
          Demo: demo@n8n.local / password123 ·{" "}
          <Link href="/" className="hover:text-slate-400">
            Home
          </Link>
        </p>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen items-center justify-center bg-[#0b0f14] text-slate-400">
          Loading…
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
