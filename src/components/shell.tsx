"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Profile } from "@/lib/types";

const ProfileContext = createContext<Profile | null>(null);

export function useProfile(): Profile {
  const profile = useContext(ProfileContext);
  if (!profile) throw new Error("Profile is only available after sign-in.");
  return profile;
}

export function ProfileProvider({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  return <ProfileContext.Provider value={profile}>{children}</ProfileContext.Provider>;
}

const NAV = [
  { href: "/", label: "Dashboard" },
  { href: "/manage", label: "Supplier & Part Management" },
  { href: "/history", label: "Stock History" },
  { href: "/report", label: "Report & Export" },
];

export function Shell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <ProfileProvider profile={profile}>
      <a className="skip-link" href="#content">
        Skip to content
      </a>
      <header className="no-print border-b border-line bg-card">
        <div className="h-1 bg-brand" />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <Link href="/" className="order-1 flex items-center gap-2">
            <span className="lg-mark">LG</span>
            <span>
              <span className="block font-semibold leading-tight">Daily Stock</span>
              <span className="block text-xs text-muted">Local purchasing</span>
            </span>
          </Link>
          <nav
            className="order-3 flex w-full flex-wrap gap-x-2 gap-y-1 lg:order-2 lg:w-auto lg:min-w-80 lg:flex-1 lg:flex-nowrap"
            aria-label="Main"
          >
            {NAV.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-link"
                  aria-current={active ? "page" : undefined}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="order-2 ml-auto flex items-center gap-3 text-sm lg:order-3">
            <span>
              <span className="font-semibold">{profile.username}</span>
              <span className="ml-2 text-muted">{profile.role === "admin" ? "Admin" : "Staff"}</span>
            </span>
            <button type="button" className="btn btn-small" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <p className="print-only px-4 pt-4 text-lg font-semibold">LG Daily Stock</p>
      <main id="content" className="mx-auto w-full max-w-6xl px-4 py-6">
        {children}
      </main>
    </ProfileProvider>
  );
}
