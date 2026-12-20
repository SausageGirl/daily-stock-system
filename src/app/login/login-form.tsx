"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheckIcon } from "@/components/icons";
import { SetupMessage } from "@/components/setup-message";
import { loginFormError, safeLoginMessage, usernameToEmail } from "@/lib/auth";
import { publicSupabaseEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(disabled ? "This account is disabled." : null);
  const [submitting, setSubmitting] = useState(false);
  const configured = Boolean(publicSupabaseEnv());

  useEffect(() => {
    if (!disabled || !configured) return;
    const supabase = createClient();
    void supabase.auth.signOut();
  }, [configured, disabled]);

  if (!configured) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center px-4 py-16">
        <SetupMessage />
      </main>
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fieldError = loginFormError(username, password);
    if (fieldError) {
      setError(fieldError);
      return;
    }
    const nextUsername = username.trim().toLowerCase();
    setSubmitting(true);
    setError(null);
    const supabase = createClient();
    const { error: signInError } = await supabase.auth.signInWithPassword({
      email: usernameToEmail(nextUsername),
      password,
    });
    if (signInError) {
      setSubmitting(false);
      setError(safeLoginMessage(signInError.message));
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setSubmitting(false);
      setError("Username or password is wrong.");
      return;
    }
    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("is_active")
      .eq("id", user.id)
      .maybeSingle();
    if (profileError || !profile) {
      await supabase.auth.signOut();
      setSubmitting(false);
      setError("This account is not ready. Ask an admin to check it.");
      return;
    }
    if (!profile.is_active) {
      await supabase.auth.signOut();
      setSubmitting(false);
      setError("This account is disabled.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <form className="card w-full max-w-md" onSubmit={(event) => void onSubmit(event)}>
        <div className="h-1 -mx-4 -mt-4 mb-5 rounded-t-lg bg-brand" />
        <p className="lg-mark inline-block">LG</p>
        <h1 className="page-title mt-4">
          <ClipboardCheckIcon />
          STOCK CHECK
        </h1>
        <p className="mt-1 text-muted">Morning stock check for local purchasing.</p>
        <div className="mt-6 flex flex-col gap-4">
          <label className="field">
            <span>Username</span>
            <input
              className="input"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              data-testid="login-username"
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              className="input"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              data-testid="login-password"
            />
          </label>
          {error ? (
            <p className="notice notice-error" role="alert">
              {error}
            </p>
          ) : null}
          <button className="btn btn-primary" type="submit" disabled={submitting} data-testid="login-submit">
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </div>
      </form>
    </main>
  );
}
