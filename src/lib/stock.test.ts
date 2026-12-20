import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { loginFormError, safeLoginMessage, usernameToEmail } from "@/lib/auth";
import { bangkokDate, formatBangkokDateTime, isBusinessDate } from "@/lib/dates";
import { toCsv, toExcelXml } from "@/lib/export-table";
import { buildReportBlocks, sheetRows } from "@/lib/report";
import {
  QTY_RULE,
  STOCK_COLUMNS,
  acceptQtyDraft,
  assembleBoard,
  collectSaveLines,
  dashboardPartLines,
  omitUnsavedInactiveParts,
  compareLines,
  daySignature,
  filterPartLines,
  groupBySection,
  missingQuantities,
  parseQty,
  recentSupplierIds,
  resolveCountTime,
  type SupplierDay,
} from "@/lib/stock";
import type { EntryRecord, MasterPart, SupplierRecord } from "@/lib/types";

const shin: SupplierRecord = { id: "s1", name: "ShinSung", sortOrder: 10, isActive: true };
const duck: SupplierRecord = { id: "duck", name: "Ducksung", sortOrder: 60, isActive: true };
const hidden: SupplierRecord = { id: "old", name: "Old Mill", sortOrder: 70, isActive: false };

const parts: MasterPart[] = [
  { id: "p1", supplierId: "s1", partNo: "3650EY3002A", partName: "Handle ขาว", sectionLabel: null, sortOrder: 10, isActive: true },
  { id: "p2", supplierId: "s1", partNo: "3650EY3002G", partName: "Handle เทา", sectionLabel: null, sortOrder: 20, isActive: true },
  { id: "gone", supplierId: "s1", partNo: "OLD", partName: "Retired", sectionLabel: null, sortOrder: 30, isActive: false },
  { id: "d1", supplierId: "duck", partNo: "MEK64006702", partName: "Housing,Gear(Lower)", sectionLabel: "25, 27", sortOrder: 10, isActive: true },
  { id: "d2", supplierId: "duck", partNo: "MEK64006702", partName: "Housing,Gear(Lower)", sectionLabel: "AGT", sortOrder: 20, isActive: true },
];

function entry(partial: Partial<EntryRecord> & Pick<EntryRecord, "supplierId" | "lines">): EntryRecord {
  return {
    id: partial.id ?? "e1",
    supplierId: partial.supplierId,
    inspectorName: partial.inspectorName ?? "Tanachot",
    countTime: partial.countTime ?? "08:30",
    remark: partial.remark ?? "",
    savedAt: partial.savedAt ?? "2026-12-13T01:41:00.000Z",
    savedByUsername: partial.savedByUsername ?? "staff1",
    updatedAt: partial.updatedAt ?? "2026-12-13T01:41:00.000Z",
    lines: partial.lines,
  };
}

describe("daily stock rules", () => {
  it("opens a date with empty quantities and does not invent zeros", () => {
    const [day] = assembleBoard([shin], parts, []);
    assert.equal(day.lines.length, 2);
    assert.deepEqual(
      day.lines.map((line) => line.qty),
      [null, null],
    );
    assert.equal(missingQuantities(day.lines).length, 2);
    assert.equal(day.lines[0].partName, "Handle ขาว");
  });

  it("keeps zero as a real count and leaves an empty cell missing", () => {
    const [day] = assembleBoard(
      [shin],
      parts,
      [
        entry({
          supplierId: "s1",
          lines: [
            { partId: "p1", partNo: "3650EY3002A", partName: "Handle ขาว", sectionLabel: null, sortOrder: 10, qty: 0 },
            { partId: "p2", partNo: "3650EY3002G", partName: "Handle เทา", sectionLabel: null, sortOrder: 20, qty: null },
          ],
        }),
      ],
    );
    assert.equal(day.lines[0].qty, 0);
    assert.equal(day.lines[1].qty, null);
    assert.deepEqual(
      missingQuantities(day.lines).map((line) => line.partNo),
      ["3650EY3002G"],
    );
  });

  it("hides a deleted part when the day has no saved line and keeps the snapshot when it does", () => {
    const retired = parts.map((part) =>
      part.id === "p2" ? { ...part, isActive: false, partNo: "NEW-NO", partName: "Renamed after delete" } : part,
    );
    const unsaved = assembleBoard([shin], retired, []);
    assert.deepEqual(
      unsaved[0].lines.map((line) => line.partId),
      ["p1"],
    );

    const savedWithoutLine = assembleBoard(
      [shin],
      retired,
      [
        entry({
          supplierId: "s1",
          lines: [
            { partId: "p1", partNo: "3650EY3002A", partName: "Handle ขาว", sectionLabel: null, sortOrder: 10, qty: 3 },
          ],
        }),
      ],
    );
    assert.deepEqual(
      savedWithoutLine[0].lines.map((line) => line.partId),
      ["p1"],
    );

    const savedWithLine = assembleBoard(
      [shin],
      retired,
      [
        entry({
          supplierId: "s1",
          lines: [
            { partId: "p2", partNo: "3650EY3002G", partName: "Handle เทา", sectionLabel: null, sortOrder: 20, qty: null },
          ],
        }),
      ],
    );
    assert.equal(savedWithLine[0].lines[0].partNo, "3650EY3002G");
    assert.equal(savedWithLine[0].lines[0].partName, "Handle เทา");
    assert.equal(savedWithLine[0].lines[0].qty, null);
    assert.equal(
      savedWithLine[0].lines.some((line) => line.partNo === "NEW-NO" || line.partName === "Renamed after delete"),
      false,
    );
    assert.equal(savedWithLine[0].lines.some((line) => line.partId === "p1"), true);
    assert.equal(savedWithLine[0].lines.find((line) => line.partId === "p2")?.savedLine, true);
    assert.equal(unsaved[0].lines[0].savedLine, false);

    const [openDay] = unsaved;
    const collected = collectSaveLines({
      ...openDay,
      lines: [
        ...openDay.lines,
        {
          key: "p2",
          partId: "p2",
          partNo: "3650EY3002G",
          partName: "Handle เทา",
          sectionLabel: null,
          sortOrder: 20,
          qty: null,
          savedLine: false,
        },
      ],
      drafts: { ...openDay.drafts, p2: "4" },
    });
    assert.equal(collected.ok, true);
    if (!collected.ok) return;
    const kept = omitUnsavedInactiveParts(collected.lines, [
      { partId: "p1", savedLine: false },
      { partId: "p2", savedLine: false },
    ], new Set(["p2"]));
    assert.deepEqual(kept.map((line) => line.part_id), ["p1"]);
    const historical = omitUnsavedInactiveParts(collected.lines, [
      { partId: "p1", savedLine: false },
      { partId: "p2", savedLine: true },
    ], new Set(["p2"]));
    assert.deepEqual(historical.map((line) => line.part_id), ["p1", "p2"]);
    assert.equal(historical[1].part_no, "3650EY3002G");
    assert.equal(historical[1].part_name, "Handle เทา");
    assert.deepEqual(
      dashboardPartLines(savedWithLine[0].lines, retired).map((line) => line.partId),
      ["p1"],
    );
    assert.equal(savedWithLine[0].lines.some((line) => line.partId === "p2"), true);
  });

  it("omits inactive ShinSung tub parts from the dashboard and keeps them in the snapshot", () => {
    const tubTd = "21cfd322-3067-4d08-8b14-636a1d8d2ded";
    const tubTb = "091fc3b3-4f79-41fa-bc64-5f92d9afa241";
    const masters: MasterPart[] = [
      ...parts,
      {
        id: tubTd,
        supplierId: "s1",
        partNo: "AJQ75298110",
        partName: "Tub Drum TD",
        sectionLabel: null,
        sortOrder: 80,
        isActive: false,
      },
      {
        id: tubTb,
        supplierId: "s1",
        partNo: "AJQ75298114",
        partName: "Tub Drum TB",
        sectionLabel: null,
        sortOrder: 90,
        isActive: false,
      },
    ];
    const [saved] = assembleBoard(
      [shin],
      masters,
      [
        entry({
          supplierId: "s1",
          lines: [
            { partId: "p1", partNo: "3650EY3002A", partName: "Handle ขาว", sectionLabel: null, sortOrder: 10, qty: 2 },
            { partId: tubTd, partNo: "AJQ75298110", partName: "Tub Drum TD", sectionLabel: null, sortOrder: 80, qty: null },
            { partId: tubTb, partNo: "AJQ75298114", partName: "Tub Drum TB", sectionLabel: null, sortOrder: 90, qty: 4 },
          ],
        }),
      ],
    );
    assert.deepEqual(
      saved.lines.filter((line) => line.partId === tubTd || line.partId === tubTb).map((line) => line.partNo),
      ["AJQ75298110", "AJQ75298114"],
    );
    assert.equal(saved.lines.find((line) => line.partId === tubTd)?.partName, "Tub Drum TD");
    const grid = dashboardPartLines(saved.lines, masters);
    assert.equal(grid.some((line) => line.partNo === "AJQ75298110" || line.partNo === "AJQ75298114"), false);
    assert.equal(grid.some((line) => line.partId === "p1"), true);
    const [open] = assembleBoard([shin], masters, []);
    assert.equal(open.lines.some((line) => line.partId === tubTd || line.partId === tubTb), false);
  });

  it("keeps the snapshot name when the master part is renamed", () => {
    const renamed = parts.map((part) =>
      part.id === "p1" ? { ...part, partName: "Handle renamed", partNo: "NEW-NO" } : part,
    );
    const [day] = assembleBoard(
      [shin],
      renamed,
      [
        entry({
          supplierId: "s1",
          lines: [
            { partId: "p1", partNo: "3650EY3002A", partName: "Heater Assemby", sectionLabel: null, sortOrder: 10, qty: 4 },
          ],
        }),
      ],
    );
    assert.equal(day.lines[0].partName, "Heater Assemby");
    assert.equal(day.lines[0].partNo, "3650EY3002A");
    assert.equal(day.lines[0].qty, 4);
    assert.equal(day.lines[1].partId, "p2");
    assert.equal(day.lines[1].qty, null);
  });

  it("hides an inactive supplier with no saved day and still shows a saved snapshot", () => {
    const without = assembleBoard([hidden], parts, []);
    assert.equal(without.length, 0);
    const withEntry = assembleBoard(
      [hidden],
      [
        {
          id: "h1",
          supplierId: "old",
          partNo: "X",
          partName: "Current name",
          sectionLabel: null,
          sortOrder: 10,
          isActive: true,
        },
      ],
      [
        entry({
          supplierId: "old",
          lines: [{ partId: "h1", partNo: "X", partName: "Saved name", sectionLabel: null, sortOrder: 10, qty: 2 }],
        }),
      ],
    );
    assert.equal(withEntry[0].lines.length, 1);
    assert.equal(withEntry[0].lines[0].partName, "Saved name");
  });

  it("keeps repeated Ducksung part numbers as separate rows and separate compare lines", () => {
    const [day] = assembleBoard([duck], parts, []);
    assert.equal(day.lines.length, 2);
    assert.deepEqual(
      day.lines.map((line) => line.sectionLabel),
      ["25, 27", "AGT"],
    );
    const compared = compareLines(
      [
        { ...day.lines[0], qty: 1 },
        { ...day.lines[1], qty: 2 },
      ],
      [
        { ...day.lines[0], qty: 5, partName: "Changed" },
        { ...day.lines[1], qty: null },
      ],
    );
    assert.equal(compared.length, 2);
    assert.equal(compared[0].qtyA, 1);
    assert.equal(compared[0].qtyB, 5);
    assert.equal(compared[0].partName, "Housing,Gear(Lower)");
    assert.equal(compared[1].qtyA, 2);
    assert.equal(compared[1].qtyB, null);
    assert.equal("change" in compared[0], false);
  });

  it("keeps two AGT groups apart when another section sits between them", () => {
    const groups = groupBySection([
      { sectionLabel: "AGT", partNo: "A" },
      { sectionLabel: "AGT", partNo: "B" },
      { sectionLabel: "27", partNo: "C" },
      { sectionLabel: "AGT", partNo: "D" },
    ]);
    assert.equal(groups.length, 3);
    assert.equal(groups[2].section, "AGT");
    assert.equal(groups[2].lines[0].partNo, "D");
  });

  it("saves every line, including ones a part search would hide", () => {
    const [day] = assembleBoard([shin], parts, []);
    const edited: SupplierDay = {
      ...day,
      drafts: { ...day.drafts, p1: "0", p2: "" },
    };
    const hiddenBySearch = filterPartLines(edited.lines, "3650EY3002G", "both");
    assert.equal(hiddenBySearch.length, 1);
    const collected = collectSaveLines(edited);
    assert.equal(collected.ok, true);
    if (!collected.ok) return;
    assert.equal(collected.lines.length, 2);
    assert.equal(collected.lines[0].qty, 0);
    assert.equal(collected.lines[1].qty, null);
    assert.equal(collected.lines[0].part_name, "Handle ขาว");
  });

  it("parses empty as not entered and zero as zero", () => {
    assert.deepEqual(parseQty(""), { ok: true, qty: null });
    assert.deepEqual(parseQty("0"), { ok: true, qty: 0 });
    assert.deepEqual(parseQty("12"), { ok: true, qty: 12 });
    assert.equal(parseQty("-1").ok, false);
    assert.equal(parseQty("1.5").ok, false);
    assert.equal(acceptQtyDraft("3"), "3");
    assert.equal(acceptQtyDraft("3a"), null);
  });

  it("keeps the saved inspector name on the day", () => {
    const [day] = assembleBoard(
      [shin],
      parts,
      [
        entry({
          supplierId: "s1",
          inspectorName: "Former Checker",
          lines: [
            { partId: "p1", partNo: "3650EY3002A", partName: "Handle ขาว", sectionLabel: null, sortOrder: 10, qty: 2 },
          ],
        }),
      ],
    );
    assert.equal(day.inspectorName, "Former Checker");
  });

  it("defaults an empty update time to the current Bangkok time and keeps a typed time", () => {
    const now = new Date("2026-12-13T13:41:00.000Z");
    assert.equal(resolveCountTime("", now), "20:41");
    assert.equal(resolveCountTime("   ", now), "20:41");
    assert.equal(resolveCountTime("08:30", now), "08:30");
    assert.equal(resolveCountTime("08:30:00", now), "08:30");
    assert.equal(resolveCountTime("", new Date("2026-12-13T17:05:00.000Z")), "00:05");
  });

  it("treats a typed quantity as unsaved and recent suppliers by latest save", () => {
    const [day] = assembleBoard([shin], parts, []);
    const baseline = daySignature(day);
    const typed = daySignature({ ...day, drafts: { ...day.drafts, p1: "0" } });
    assert.notEqual(baseline, typed);
    assert.deepEqual(
      recentSupplierIds([
        { supplierId: "a", savedAt: "2026-12-13T01:00:00.000Z" },
        { supplierId: "b", savedAt: "2026-12-13T02:00:00.000Z" },
        { supplierId: "a", savedAt: "2026-12-13T03:00:00.000Z" },
      ]),
      ["a", "b"],
    );
  });
});

describe("dates and login text", () => {
  it("uses the Bangkok business date across midnight UTC", () => {
    assert.equal(bangkokDate(new Date("2026-12-13T17:30:00.000Z")), "2026-12-14");
    assert.equal(bangkokDate(new Date("2026-12-13T16:30:00.000Z")), "2026-12-13");
    assert.equal(isBusinessDate("2026-02-31"), false);
    const formatted = formatBangkokDateTime("2026-12-13T01:41:00.000Z");
    assert.match(formatted, /08:41/);
    assert.match(formatted, /2026/);
  });

  it("never returns the synthetic mailbox from a sign-in error", () => {
    const email = usernameToEmail("morning.staff");
    const message = safeLoginMessage(`Invalid login credentials for ${email}`);
    assert.equal(message.includes("@"), false);
    assert.equal(message.includes("dailystock"), false);
    assert.equal(safeLoginMessage("Failed to fetch"), "Could not reach the sign-in service.");
    assert.equal(loginFormError("", ""), "Enter your username and password.");
    assert.equal(loginFormError("morning.staff", ""), "Enter your username and password.");
    assert.match(loginFormError("a", "secret123") ?? "", /2–32/);
    assert.equal(loginFormError("morning.staff", "secret123"), null);
  });
});

describe("report export", () => {
  it("keeps the column order and writes zero differently from empty", () => {
    const [day] = assembleBoard(
      [shin],
      parts,
      [
        entry({
          supplierId: "s1",
          lines: [
            { partId: "p1", partNo: "3650EY3002A", partName: "Handle ขาว", sectionLabel: null, sortOrder: 10, qty: 0 },
          ],
        }),
      ],
    );
    const blocks = buildReportBlocks({
      days: [day],
      compareDays: null,
      dateLabel: "13 Dec 2026",
      compareDateLabel: null,
    });
    const rows = sheetRows(blocks);
    const header = rows.find((row) => row.kind === "cells" && row.cells[0] === "No.");
    assert.ok(header && header.kind === "cells");
    assert.deepEqual(header.cells, [...STOCK_COLUMNS]);
    const csv = toCsv(rows);
    assert.match(csv, /3650EY3002A,Handle ขาว,0/);
    const xml = toExcelXml(rows);
    assert.match(xml, /Handle ขาว/);
    assert.equal(xml.includes("Delta"), false);
    assert.equal(csv.toLowerCase().includes("delta"), false);
  });

  it("compares two dates by part row and quotes commas", () => {
    const [left] = assembleBoard([duck], parts, []);
    const right: SupplierDay = {
      ...left,
      lines: left.lines.map((line, index) => ({ ...line, qty: index === 0 ? 3 : null })),
      drafts: {},
    };
    const withQty = {
      ...left,
      lines: left.lines.map((line, index) => ({ ...line, qty: index === 0 ? 1 : 2 })),
    };
    const blocks = buildReportBlocks({
      days: [withQty],
      compareDays: [right],
      dateLabel: "13 Dec 2026",
      compareDateLabel: "12 Dec 2026",
    });
    assert.equal(blocks[0].lines.length, 2);
    assert.equal(blocks[0].lines[0].qty, 1);
    assert.equal(blocks[0].lines[0].qtyB, 3);
    assert.equal(blocks[0].lines[1].qtyB, null);
    const csv = toCsv(sheetRows(blocks, { a: "13 Dec 2026", b: "12 Dec 2026" }));
    assert.match(csv, /"Housing,Gear\(Lower\)"/);
    assert.match(csv, /Stock Qty \(13 Dec 2026\)/);
    assert.equal(csv.toLowerCase().includes("delta"), false);
  });
});

describe("seed and screens", () => {
  it("seeds the source list, including the spelling Heater Assemby", () => {
    const sql = readFileSync(
      new URL("../../supabase/migrations/20261213140000_init.sql", import.meta.url),
      "utf8",
    );
    for (const name of ["ShinSung", "Paracom", "Dae-A", "HSETH", "SHC", "Ducksung"]) {
      assert.equal(sql.includes(`'${name}'`), true, name);
    }
    for (const inspector of [
      "Tanachot",
      "Atthaphon",
      "Jhirasak",
      "Wirawut",
      "Udomsak",
      "Pakpoom",
      "Phuthiset",
      "Wanlapa",
      "Prasit",
      "Chingchai",
    ]) {
      assert.equal(sql.includes(`'${inspector}'`), true, inspector);
    }
    assert.equal(sql.includes("Heater Assemby"), true);
    assert.equal(sql.includes("Heater Assembly"), false);
    assert.equal(sql.split("EAD64205502").length - 1, 2);
    assert.equal(sql.split("MEK64006702").length - 1, 2);
    assert.equal(sql.split("MHJ64496005").length - 1, 2);
    assert.equal(sql.split("4370EA3011S").length - 1, 2);
    assert.match(sql, /unique \(supplier_id, stock_date\)/);
    const preserve = readFileSync(
      new URL("../../supabase/migrations/20261213180000_preserve_saved_part_lines.sql", import.meta.url),
      "utf8",
    );
    assert.match(preserve, /set qty = v_qty/);
    assert.match(preserve, /and is_active/);
    assert.equal(preserve.includes("delete from public.stock_lines"), false);
    assert.match(preserve, /Inactive masters are not inserted|snapshotted part number, name, and section stay/);
    assert.match(sql, /enable row level security/);
    assert.match(sql, /revoke all on table public\.suppliers from anon/);
    assert.equal(sql.includes("for delete"), false);
    assert.match(sql, /is_admin\(\)/);
  });

  it("does not show the mailbox or a previous-day copy in the screens", () => {
    const root = new URL("../..", import.meta.url);
    const files: string[] = [];
    function walk(directory: string) {
      for (const name of readdirSync(directory)) {
        const path = join(directory, name);
        if (name === "node_modules" || name === ".next") continue;
        const stat = statSync(path);
        if (stat.isDirectory()) walk(path);
        else if (name.endsWith(".tsx")) files.push(path);
      }
    }
    walk(join(root.pathname, "src"));
    const source = files
      .filter((file) => !file.endsWith(".test.tsx"))
      .map((file) => readFileSync(file, "utf8"))
      .join("\n");
    assert.equal(source.includes("dailystock.local"), false);
    assert.equal(/signInWithOAuth|magic link/i.test(source), false);
    assert.equal(/copy previous/i.test(source), false);
    assert.equal(/\bdelta\b/i.test(source), false);
    assert.equal(source.includes(QTY_RULE) || source.includes("QTY_RULE"), true);
    const dashboard = readFileSync(join(root.pathname, "src/components/dashboard-screen.tsx"), "utf8");
    const browserClient = readFileSync(join(root.pathname, "src/lib/supabase/client.ts"), "utf8");
    const card = readFileSync(join(root.pathname, "src/components/supplier-day-card.tsx"), "utf8");
    const tabs = readFileSync(join(root.pathname, "src/components/supplier-tabs.tsx"), "utf8");
    const manage = readFileSync(join(root.pathname, "src/components/manage-screen.tsx"), "utf8");
    const inspectors = readFileSync(join(root.pathname, "src/components/manage-inspectors.tsx"), "utf8");
    const users = readFileSync(join(root.pathname, "src/components/manage-users.tsx"), "utf8");
    const css = readFileSync(join(root.pathname, "src/app/globals.css"), "utf8");
    assert.equal(dashboard.includes("QTY_RULE"), false);
    assert.equal(dashboard.includes("Empty means not entered"), false);
    assert.equal(dashboard.includes("UNUPDATED_PARTS_NOTE"), false);
    assert.equal(dashboard.includes("unupdated-note"), false);
    assert.equal(dashboard.includes("*พาร์ทที่ยังไม่ได้อัพเดทสต๊อค"), false);
    assert.equal(dashboard.includes("Search suppliers"), false);
    assert.equal(dashboard.includes("Filter suppliers"), false);
    assert.match(dashboard, /sticky/);
    assert.match(dashboard, /DAILY STOCK MONITORING/);
    assert.equal(dashboard.includes("STOCK CHECK"), false);
    assert.match(dashboard, /page-title/);
    assert.match(dashboard, /resolveCountTime/);
    assert.match(dashboard, /visibilitychange/);
    assert.match(dashboard, /dashboardPartLines/);
    const history = readFileSync(join(root.pathname, "src/components/history-screen.tsx"), "utf8");
    assert.equal(history.includes("dashboardPartLines"), false);
    assert.match(browserClient, /cache: "no-store"/);
    assert.equal(dashboard.includes("Recent"), false);
    assert.equal(dashboard.includes("Add an inspector"), false);
    assert.equal(dashboard.includes("fetchRecentSupplierIds"), false);
    assert.equal(tabs.includes("Recent"), false);
    assert.equal(tabs.includes("Search suppliers"), false);
    assert.equal(tabs.includes("Filter suppliers"), false);
    assert.equal(tabs.includes("<select"), false);
    assert.match(tabs, />Supplier</);
    assert.match(tabs, /All Suppliers/);
    assert.equal(tabs.includes("<input"), false);
    assert.match(card, /hidden lg:block[\s\S]*Not entered/);
    assert.equal(card.includes("Select Updated by before saving"), false);
    assert.equal(dashboard.includes("Select Updated by before saving"), false);
    assert.equal(css.includes("unupdated-note"), false);
    assert.equal(card.includes("Add an inspector"), false);
    assert.equal(card.includes("justify-end"), true);
    assert.match(card, /Edit history/);
    assert.match(manage, /profile\.role === "admin"/);
    assert.match(manage, /admin && tab === "users"/);
    assert.match(inspectors, /Deactivate/);
    assert.match(inspectors, /Inactive/);
    assert.equal(inspectors.includes(">Delete<"), false);
    assert.match(users, /Accounts/);
    assert.equal(users.includes("Staff can open this page"), false);
    const api = readFileSync(join(root.pathname, "src/lib/api.ts"), "utf8");
    assert.match(api, /from\("inspectors"\)\.update\(\{ is_active: isActive \}\)/);
    assert.equal(api.includes("fetchRecentSupplierIds"), false);
  });
});
