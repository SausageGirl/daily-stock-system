"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useProfile } from "@/components/shell";
import { fetchAccounts, type AccountRecord } from "@/lib/api";
import { isValidUsername, normalizeUsername } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";

async function accountRequest(method: "POST" | "PATCH", body: unknown): Promise<AccountRecord> {
  const response = await fetch("/api/admin/users", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => null)) as { error?: string; id?: string; username?: string; role?: "admin" | "staff"; isActive?: boolean } | null;
  if (!response.ok) {
    throw new Error(payload?.error || "The account could not be changed.");
  }
  return {
    id: String(payload?.id),
    username: String(payload?.username),
    role: payload?.role === "admin" ? "admin" : "staff",
    isActive: Boolean(payload?.isActive),
  };
}

export function ManageUsers() {
  const profile = useProfile();
  const router = useRouter();
  const admin = profile.role === "admin";
  const [rows, setRows] = useState<AccountRecord[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"staff" | "admin">("staff");
  const [passwords, setPasswords] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!admin) return;
    let cancelled = false;
    fetchAccounts()
      .then((items) => {
        if (!cancelled) setRows(items);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load accounts.");
      });
    return () => {
      cancelled = true;
    };
  }, [admin]);

  async function refresh() {
    setRows(await fetchAccounts());
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      await refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "The account could not be changed.");
    }
  }

  if (!admin) return null;

  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4" aria-labelledby="accounts-heading">
        <div>
          <h2 id="accounts-heading" className="text-lg font-semibold">
            Accounts
          </h2>
          <p className="legend mt-1">Create a username and password, set Admin or Staff, or disable an account.</p>
        </div>
        <form
          className="grid gap-3 md:grid-cols-4"
          onSubmit={(event) => {
            event.preventDefault();
            const nextUsername = normalizeUsername(username);
            if (!isValidUsername(nextUsername)) {
              setError("Use 2–32 characters: letters, numbers, dots, underscores, or hyphens.");
              return;
            }
            if (password.length < 8) {
              setError("Use at least 8 characters for the password.");
              return;
            }
            void run(async () => {
              await accountRequest("POST", { username: nextUsername, password, role });
              setUsername("");
              setPassword("");
              setRole("staff");
            });
          }}
        >
          <label className="field">
            <span>Username</span>
            <input
              className="input"
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Password</span>
            <input
              className="input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
          <label className="field">
            <span>Role</span>
            <select className="select" value={role} onChange={(event) => setRole(event.target.value === "admin" ? "admin" : "staff")}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
          <button className="btn btn-primary self-end" type="submit">
            Create account
          </button>
        </form>
        {error ? (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="row-list">
          {rows.map((row) => (
            <div className="row-item" key={row.id}>
              <div>
                <p className="font-semibold">{row.username}</p>
                <p className="text-sm text-muted">
                  {row.role === "admin" ? "Admin" : "Staff"}
                  {row.isActive ? "" : " · Disabled"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="field">
                  <span className="sr-only">Role for {row.username}</span>
                  <select
                    className="select"
                    aria-label={`Role for ${row.username}`}
                    value={row.role}
                    onChange={(event) => {
                      const next = event.target.value === "admin" ? "admin" : "staff";
                      void run(() => accountRequest("PATCH", { id: row.id, role: next }).then(() => undefined));
                    }}
                  >
                    <option value="staff">Staff</option>
                    <option value="admin">Admin</option>
                  </select>
                </label>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    void (async () => {
                      setError(null);
                      try {
                        await accountRequest("PATCH", { id: row.id, isActive: !row.isActive });
                        if (row.id === profile.id && row.isActive) {
                          await createClient().auth.signOut();
                          router.push("/login?disabled=1");
                          router.refresh();
                          return;
                        }
                        await refresh();
                      } catch (err: unknown) {
                        setError(err instanceof Error ? err.message : "The account could not be changed.");
                      }
                    })();
                  }}
                >
                  {row.isActive ? "Disable" : "Enable"}
                </button>
                <input
                  className="input max-w-40"
                  type="password"
                  autoComplete="new-password"
                  placeholder="New password"
                  aria-label={`New password for ${row.username}`}
                  value={passwords[row.id] ?? ""}
                  onChange={(event) => setPasswords((current) => ({ ...current, [row.id]: event.target.value }))}
                />
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() =>
                    void run(async () => {
                      await accountRequest("PATCH", { id: row.id, password: passwords[row.id] ?? "" });
                      setPasswords((current) => ({ ...current, [row.id]: "" }));
                    })
                  }
                >
                  Set password
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
      {/* Further admin settings stay on this tab, after Accounts. */}
    </div>
  );
}
