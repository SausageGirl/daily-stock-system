"use client";

import React, { useState } from "react";
import { ManageInspectors } from "@/components/manage-inspectors";
import { ManageParts } from "@/components/manage-parts";
import { ManageSuppliers } from "@/components/manage-suppliers";
import { ManageUsers } from "@/components/manage-users";
import { useProfile } from "@/components/shell";

const TABS = [
  { id: "suppliers", label: "Suppliers" },
  { id: "parts", label: "Parts" },
  { id: "inspectors", label: "Inspectors" },
  { id: "users", label: "Users" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isTab(value: string): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export function ManageScreen({ initialTab }: { initialTab: string }) {
  const profile = useProfile();
  const admin = profile.role === "admin";
  const tabs = TABS.filter((item) => item.id !== "users" || admin);
  const opening = isTab(initialTab) && tabs.some((item) => item.id === initialTab) ? initialTab : "suppliers";
  const [tab, setTab] = useState<TabId>(opening);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="text-2xl font-semibold">Supplier & Part Management</h1>
        <p className="legend mt-1">
          Staff can change suppliers, parts, and inspector names. Only an admin can change accounts.
        </p>
      </div>
      <div className="flex gap-4 overflow-x-auto border-b border-line" role="tablist" aria-label="Management">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className="page-tab"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {tab === "suppliers" ? <ManageSuppliers /> : null}
      {tab === "parts" ? <ManageParts /> : null}
      {tab === "inspectors" ? <ManageInspectors /> : null}
      {admin && tab === "users" ? <ManageUsers /> : null}
    </div>
  );
}
