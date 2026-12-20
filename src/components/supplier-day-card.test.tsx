import React from "react";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { DashboardScreen } from "@/components/dashboard-screen";
import { ManageScreen } from "@/components/manage-screen";
import { ProfileProvider } from "@/components/shell";
import { SupplierDayCard } from "@/components/supplier-day-card";
import { SupplierTabs } from "@/components/supplier-tabs";
import type { SupplierDay } from "@/lib/stock";
import type { InspectorRecord } from "@/lib/types";

const day: SupplierDay = {
  supplierId: "s1",
  supplierName: "ShinSung",
  supplierActive: true,
  sortOrder: 10,
  entryId: "e1",
  updatedAt: "2026-12-13T01:41:00.000Z",
  savedAt: "2026-12-13T01:41:00.000Z",
  savedByUsername: "staff1",
  inspectorName: "Former Checker",
  countTime: "08:30",
  remark: "Morning",
  lines: [
    {
      key: "p1",
      partId: "p1",
      partNo: "3650EY3002A",
      partName: "Handle ขาว",
      sectionLabel: null,
      sortOrder: 10,
      qty: null,
    },
  ],
  drafts: { p1: "" },
};

const inspectors: InspectorRecord[] = [
  { id: "a", name: "Tanachot", sortOrder: 10, isActive: true },
  { id: "b", name: "Former Checker", sortOrder: 20, isActive: false },
  { id: "c", name: "Old Name", sortOrder: 30, isActive: false },
];

function card(inspectorName = "Former Checker", countTime = "08:30") {
  return renderToStaticMarkup(
    <SupplierDayCard
      day={{ ...day, inspectorName, countTime }}
      date="2026-12-13"
      inspectors={inspectors}
      partQuery=""
      saving={false}
      conflict={false}
      justSaved={false}
      error={null}
      onDraft={() => undefined}
      onInspector={() => undefined}
      onCountTime={() => undefined}
      onRemark={() => undefined}
      onSave={() => undefined}
      onReload={() => undefined}
    />,
  );
}

describe("dashboard layout", () => {
  it("keeps the page heading as DAILY STOCK MONITORING and the supplier tabs horizontal", () => {
    const html = renderToStaticMarkup(<DashboardScreen />);
    assert.match(html, /<h1[^>]*page-title[^>]*>[\s\S]*DAILY STOCK MONITORING<\/h1>/);
    assert.equal(/<h1[^>]*page-title[^>]*>[\s\S]*STOCK CHECK<\/h1>/.test(html), false);
    assert.equal(html.includes(">Dashboard<"), false);
    assert.match(html, /Stock Date/);
    assert.equal(html.includes("Empty means not entered"), false);
    assert.equal(html.includes("*พาร์ทที่ยังไม่ได้อัพเดทสต๊อค"), false);
    assert.equal(html.includes("Search suppliers"), false);
    assert.equal(html.includes("Filter suppliers"), false);
    assert.equal(html.includes(">Recent<"), false);
    const tabs = renderToStaticMarkup(
      <SupplierTabs
        suppliers={[
          { id: "s1", name: "ShinSung" },
          { id: "s2", name: "Paracom" },
        ]}
        activeId="all"
        onSelect={() => undefined}
      />,
    );
    assert.match(tabs, /role="tablist"/);
    assert.match(tabs, /<span>Supplier<\/span>/);
    assert.ok(tabs.indexOf(">Supplier<") < tabs.indexOf('role="tablist"'));
    assert.match(tabs, /All Suppliers/);
    assert.match(tabs, /ShinSung/);
    assert.equal(tabs.includes("Recent"), false);
    assert.equal(tabs.includes("Search suppliers"), false);
    assert.equal(tabs.includes("<input"), false);
    assert.equal(tabs.includes("<select"), false);
  });

  it("places the saved inspector name, meta, and buttons under the table", () => {
    const html = card();
    const tableAt = html.indexOf("<table");
    const updatedAt = html.indexOf("Updated By");
    const timeAt = html.indexOf("Update Time");
    const remarkAt = html.indexOf("Remark");
    const lastAt = html.indexOf("Last updated");
    const editAt = html.indexOf("Edit history");
    const saveAt = html.indexOf(">Save<");
    assert.ok(tableAt >= 0 && tableAt < updatedAt);
    assert.ok(updatedAt < timeAt && timeAt < remarkAt && remarkAt < lastAt);
    assert.ok(lastAt < editAt && editAt < saveAt);
    assert.match(html, /justify-end/);
    assert.equal(html.includes("Add an inspector"), false);
    assert.match(html, /Former Checker/);
    assert.equal(html.includes("Old Name"), false);
    assert.match(html, /<option[^>]*>Tanachot<\/option>/);
    assert.equal(/<option[^>]*>Former Checker<\/option>/.test(html), false);
  });

  it("blocks save until an active inspector is selected and leaves time and remark optional", () => {
    const blocked = card("Former Checker", "");
    assert.equal(blocked.includes("Select Updated by before saving"), false);
    assert.match(blocked, /<button[^>]*disabled[^>]*data-testid="save-stock"/);
    assert.match(blocked, /class="hidden lg:block"/);
    assert.match(blocked, /Not entered \(1\)/);
    const ready = card("Tanachot", "");
    assert.equal(ready.includes("Select Updated by before saving"), false);
    assert.equal(/<button[^>]*disabled[^>]*data-testid="save-stock"/.test(ready), false);
    assert.match(ready, /data-testid="save-stock"/);
    assert.equal(ready.includes("required"), false);
    assert.match(ready, /<textarea/);
  });

  it("shows the vendor header and keeps Export image with the vendor, aligned to the right", () => {
    const html = card();
    assert.match(html, /STOCK CHECK/);
    assert.match(html, /ShinSung : 13 Dec 2026/);
    assert.match(html, /Updated by: Former Checker/);
    const nameAt = html.indexOf("ShinSung : 13 Dec 2026");
    const exportAt = html.indexOf("Export image");
    const tableAt = html.indexOf("<table");
    assert.ok(nameAt >= 0 && nameAt < exportAt && exportAt < tableAt);
    assert.match(html, /btn-export/);
    assert.equal(html.includes("Choose a supplier"), false);
    assert.equal(html.includes("Send on LINE"), false);
    assert.match(html, /Last updated <\/span>13 Dec 2026, 08:41 by Former Checker/);
    assert.equal(html.includes("by staff1"), false);
  });

  it("shows a clear empty state when the supplier has no update yet", () => {
    const html = renderToStaticMarkup(
      <SupplierDayCard
        day={{ ...day, savedAt: null, updatedAt: null, inspectorName: "" }}
        date="2026-12-13"
        inspectors={inspectors}
        partQuery=""
        saving={false}
        conflict={false}
        justSaved={false}
        error={null}
        onDraft={() => undefined}
        onInspector={() => undefined}
        onCountTime={() => undefined}
        onRemark={() => undefined}
        onSave={() => undefined}
        onReload={() => undefined}
      />,
    );
    assert.match(html, /No update yet/);
    assert.equal(html.includes("Updated by: Not set"), false);
  });

  it("selects an active saved name in the dropdown and hides inactive names", () => {
    const html = card("Tanachot");
    assert.match(html, /<option[^>]*selected[^>]*>Tanachot<\/option>|<option[^>]*value="Tanachot"[^>]*>/);
    assert.equal(html.includes("Former Checker"), false);
    assert.equal(html.includes("Old Name"), false);
  });

  it("shows the Users tab only for an admin, including a direct tab link", () => {
    const staff = renderToStaticMarkup(
      <ProfileProvider profile={{ id: "staff", username: "staff1", role: "staff" }}>
        <ManageScreen initialTab="users" />
      </ProfileProvider>,
    );
    assert.match(staff, /Suppliers/);
    assert.match(staff, /Inspectors/);
    assert.equal(staff.includes(">Users<"), false);
    assert.equal(staff.includes("Create account"), false);
    assert.equal(staff.includes("Accounts"), false);

    const admin = renderToStaticMarkup(
      <ProfileProvider profile={{ id: "admin", username: "boss", role: "admin" }}>
        <ManageScreen initialTab="suppliers" />
      </ProfileProvider>,
    );
    assert.match(admin, />Users</);
    assert.equal(admin.includes("Create account"), false);
  });
});
