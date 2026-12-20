"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState } from "react";
import { BoxesIcon, ClipboardCheckIcon, CloseIcon, HistoryIcon, MenuIcon, ReportIcon } from "@/components/icons";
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
  { href: "/", label: "STOCK CHECK", icon: ClipboardCheckIcon },
  { href: "/manage", label: "Supplier & Part Management", icon: BoxesIcon },
  { href: "/history", label: "Stock History", icon: HistoryIcon },
  { href: "/report", label: "Report & Export", icon: ReportIcon },
];

export function Shell({ profile, children }: { profile: Profile; children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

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
      <header className="app-header no-print border-b border-line bg-card">
        <div className="h-1 bg-brand" />
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-3 py-3 md:px-4">
          <Link href="/" className="order-1 flex min-w-0 items-center gap-2">
            <span className="lg-mark">LG</span>
            <span className="min-w-0">
              <span className="block truncate font-semibold leading-tight">Daily Stock</span>
              <span className="block truncate text-xs text-muted">Local purchasing</span>
            </span>
          </Link>
          <button
            type="button"
            className="nav-toggle order-2 ml-auto"
            aria-expanded={menuOpen}
            aria-controls="main-nav"
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <CloseIcon /> : <MenuIcon />}
          </button>
          <nav
            id="main-nav"
            className={`main-nav order-4 lg:order-2 lg:flex lg:w-auto lg:min-w-0 lg:flex-1 lg:flex-nowrap lg:gap-x-1${menuOpen ? " is-open" : ""}`}
            aria-label="Main"
          >
            {NAV.map((item) => {
              const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="nav-link"
                  aria-current={active ? "page" : undefined}
                >
                  <Icon />
                  {item.label}
                </Link>
              );
            })}
          </nav>
          <div className="order-3 ml-auto hidden items-center gap-3 text-sm lg:flex">
            <span>
              <span className="font-semibold">{profile.username}</span>
              <span className="ml-2 text-muted">{profile.role === "admin" ? "Admin" : "Staff"}</span>
            </span>
            <button type="button" className="btn btn-small" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
          <div className={`order-5 flex w-full items-center justify-between gap-3 text-sm lg:hidden${menuOpen ? "" : " hidden"}`}>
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
      <main id="content" className="app-main mx-auto w-full max-w-6xl px-4 py-6">
        {children}
      </main>
    </ProfileProvider>
  );
}
