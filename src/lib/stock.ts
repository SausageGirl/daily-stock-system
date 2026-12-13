import { bangkokTime } from "@/lib/dates";
import type { EntryRecord, MasterPart, SnapshotLine, SupplierRecord } from "@/lib/types";

/** Column order shared by Dashboard, History, and Report. */
export const STOCK_COLUMNS = ["No.", "Part No.", "Part Name", "Stock Qty"] as const;

export const QTY_RULE = "Empty means not entered. Zero is a real count.";

export type DayLine = {
  key: string;
  partId: string | null;
  partNo: string;
  partName: string;
  sectionLabel: string | null;
  sortOrder: number;
  qty: number | null;
  /** True when this row was copied from a stock line already saved for the date. */
  savedLine?: boolean;
};

export type SupplierDay = {
  supplierId: string;
  supplierName: string;
  supplierActive: boolean;
  sortOrder: number;
  entryId: string | null;
  updatedAt: string | null;
  savedAt: string | null;
  savedByUsername: string | null;
  inspectorName: string;
  countTime: string;
  remark: string;
  lines: DayLine[];
  drafts: Record<string, string>;
};

export type SaveLine = {
  part_id: string | null;
  part_no: string;
  part_name: string;
  section_label: string | null;
  sort_order: number;
  qty: number | null;
};

export type ComparedLine = DayLine & {
  qtyA: number | null;
  qtyB: number | null;
};

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function draftsFor(lines: DayLine[]): Record<string, string> {
  const drafts: Record<string, string> = {};
  for (const line of lines) {
    drafts[line.key] = line.qty === null ? "" : String(line.qty);
  }
  return drafts;
}

function fromSnapshot(lines: SnapshotLine[]): DayLine[] {
  return lines
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.partNo.localeCompare(b.partNo))
    .map((line, index) => ({
      key: line.partId ?? `saved-${index}-${line.sortOrder}-${line.partNo}`,
      partId: line.partId,
      partNo: line.partNo,
      partName: line.partName,
      sectionLabel: blankToNull(line.sectionLabel),
      sortOrder: line.sortOrder,
      qty: line.qty,
      savedLine: true,
    }));
}

function fromMasters(parts: MasterPart[]): DayLine[] {
  return parts
    .filter((part) => part.isActive)
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder || a.partNo.localeCompare(b.partNo))
    .map((part) => ({
      key: part.id,
      partId: part.id,
      partNo: part.partNo,
      partName: part.partName,
      sectionLabel: blankToNull(part.sectionLabel),
      sortOrder: part.sortOrder,
      qty: null,
      savedLine: false,
    }));
}

/**
 * Build the grid for one supplier on one date.
 * No saved entry: active master parts, every quantity empty.
 * A deleted or inactive part is left out when this date has no saved line for it.
 * Saved entry: the snapshotted part number and name, plus active master parts
 * that have no line yet. Saved lines are not rewritten from the master.
 * Another date is never an input.
 */
export function buildSupplierDay(
  supplier: SupplierRecord,
  parts: MasterPart[],
  entry: EntryRecord | null,
): SupplierDay {
  const ownParts = parts.filter((part) => part.supplierId === supplier.id);
  let lines: DayLine[];

  if (!entry) {
    lines = fromMasters(ownParts);
  } else {
    lines = fromSnapshot(entry.lines);
    if (supplier.isActive) {
      const seen = new Set(lines.map((line) => line.partId).filter((id): id is string => Boolean(id)));
      let maxSort = lines.reduce((max, line) => Math.max(max, line.sortOrder), 0);
      const extras = ownParts
        .filter((part) => part.isActive && !seen.has(part.id))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.partNo.localeCompare(b.partNo));
      for (const part of extras) {
        maxSort += 10;
        lines.push({
          key: part.id,
          partId: part.id,
          partNo: part.partNo,
          partName: part.partName,
          sectionLabel: blankToNull(part.sectionLabel),
          sortOrder: maxSort,
          qty: null,
          savedLine: false,
        });
      }
    }
  }

  return {
    supplierId: supplier.id,
    supplierName: supplier.name,
    supplierActive: supplier.isActive,
    sortOrder: supplier.sortOrder,
    entryId: entry?.id ?? null,
    updatedAt: entry?.updatedAt ?? null,
    savedAt: entry?.savedAt ?? null,
    savedByUsername: entry?.savedByUsername ?? null,
    inspectorName: entry?.inspectorName?.trim() ?? "",
    countTime: normalizeCountTime(entry?.countTime ?? null),
    remark: entry?.remark ?? "",
    lines,
    drafts: draftsFor(lines),
  };
}

/**
 * Dashboard entry grid. An inactive master part is omitted, including when this
 * date already has a stock line for it. Stock History uses assembleBoard and
 * keeps the snapshotted part number and name. A line with no part id stays.
 */
export function dashboardPartLines(lines: DayLine[], parts: MasterPart[]): DayLine[] {
  const inactive = new Set(parts.filter((part) => part.isActive !== true).map((part) => part.id));
  return lines.filter((line) => !line.partId || !inactive.has(line.partId));
}

export function assembleBoard(
  suppliers: SupplierRecord[],
  parts: MasterPart[],
  entries: EntryRecord[],
): SupplierDay[] {
  const entryBySupplier = new Map(entries.map((entry) => [entry.supplierId, entry]));
  return suppliers
    .filter((supplier) => supplier.isActive || entryBySupplier.has(supplier.id))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name))
    .map((supplier) => buildSupplierDay(supplier, parts, entryBySupplier.get(supplier.id) ?? null));
}

export function normalizeCountTime(value: string | null): string {
  if (!value) return "";
  const match = value.match(/^(\d{2}:\d{2})/);
  return match ? match[1] : "";
}

/** Keep a typed update time. An empty time becomes the current Asia/Bangkok clock time. */
export function resolveCountTime(value: string, now = new Date()): string {
  return normalizeCountTime(value) || bangkokTime(now);
}

export function parseQty(
  raw: string,
): { ok: true; qty: number | null } | { ok: false; message: string } {
  const trimmed = raw.trim();
  if (trimmed === "") return { ok: true, qty: null };
  if (!/^\d{1,10}$/.test(trimmed)) {
    return { ok: false, message: "Enter a whole number, or leave the cell empty." };
  }
  const qty = Number(trimmed);
  if (!Number.isSafeInteger(qty) || qty > 1000000000) {
    return { ok: false, message: "That quantity is too large." };
  }
  return { ok: true, qty };
}

/** Reject keystrokes that are not an empty cell or a whole number. */
export function acceptQtyDraft(raw: string): string | null {
  if (raw === "") return "";
  if (/^\d{1,10}$/.test(raw)) return raw;
  return null;
}

export function missingQuantities<T extends { qty: number | null }>(lines: T[]): T[] {
  return lines.filter((line) => line.qty === null);
}

export function missingFromDrafts(day: Pick<SupplierDay, "lines" | "drafts">): DayLine[] {
  return day.lines.filter((line) => {
    const parsed = parseQty(day.drafts[line.key] ?? "");
    return parsed.ok && parsed.qty === null;
  });
}

export function filterPartLines<T extends { partNo: string; partName: string }>(
  lines: T[],
  query: string,
  fields: "both" | "partNo" = "both",
): T[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return lines;
  return lines.filter((line) => {
    if (line.partNo.toLowerCase().includes(needle)) return true;
    return fields === "both" && line.partName.toLowerCase().includes(needle);
  });
}

export function groupBySection<T extends { sectionLabel: string | null }>(
  lines: T[],
): { section: string | null; lines: T[] }[] {
  const groups: { section: string | null; lines: T[] }[] = [];
  for (const line of lines) {
    const section = line.sectionLabel?.trim() ? line.sectionLabel.trim() : null;
    const last = groups[groups.length - 1];
    if (last && last.section === section) last.lines.push(line);
    else groups.push({ section, lines: [line] });
  }
  return groups;
}

function matchKey(line: Pick<DayLine, "partId" | "partNo" | "sectionLabel" | "sortOrder" | "partName">): string {
  if (line.partId) return `id:${line.partId}`;
  return `snap:${line.partNo}|${line.sectionLabel ?? ""}|${line.sortOrder}|${line.partName}`;
}

/** Match rows by the snapshotted part, not by part number. No change column. */
export function compareLines(left: DayLine[], right: DayLine[]): ComparedLine[] {
  const rightByKey = new Map(right.map((line) => [matchKey(line), line]));
  const used = new Set<string>();
  const compared: ComparedLine[] = [];

  for (const line of left) {
    const key = matchKey(line);
    const other = rightByKey.get(key);
    if (other) used.add(key);
    compared.push({
      ...line,
      qtyA: line.qty,
      qtyB: other ? other.qty : null,
    });
  }

  for (const line of right) {
    const key = matchKey(line);
    if (used.has(key)) continue;
    compared.push({
      ...line,
      key: `${line.key}:b`,
      qtyA: null,
      qtyB: line.qty,
    });
  }

  return compared;
}

export function daySignature(day: Pick<SupplierDay, "inspectorName" | "countTime" | "remark" | "lines" | "drafts">): string {
  return JSON.stringify({
    inspectorName: day.inspectorName.trim(),
    countTime: day.countTime,
    remark: day.remark.trim(),
    qty: day.lines.map((line) => [line.key, day.drafts[line.key] ?? ""]),
  });
}

export function recentSupplierIds(
  rows: { supplierId: string; savedAt: string }[],
  limit = 12,
): string[] {
  const sorted = rows.slice().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  const ids: string[] = [];
  const seen = new Set<string>();
  for (const row of sorted) {
    if (seen.has(row.supplierId)) continue;
    seen.add(row.supplierId);
    ids.push(row.supplierId);
    if (ids.length >= limit) break;
  }
  return ids;
}

/** Drop a deleted part that this date has not already saved. Keep a saved snapshot line. */
export function omitUnsavedInactiveParts(
  lines: SaveLine[],
  dayLines: Pick<DayLine, "partId" | "savedLine">[],
  inactiveIds: ReadonlySet<string>,
): SaveLine[] {
  return lines.filter((line) => {
    if (!line.part_id || !inactiveIds.has(line.part_id)) return true;
    return dayLines.some((item) => item.partId === line.part_id && item.savedLine === true);
  });
}

export function collectSaveLines(
  day: Pick<SupplierDay, "lines" | "drafts">,
): { ok: true; lines: SaveLine[] } | { ok: false; message: string } {
  const lines: SaveLine[] = [];
  for (const line of day.lines) {
    const parsed = parseQty(day.drafts[line.key] ?? "");
    if (!parsed.ok) return { ok: false, message: `${line.partNo}: ${parsed.message}` };
    lines.push({
      part_id: line.partId,
      part_no: line.partNo,
      part_name: line.partName,
      section_label: line.sectionLabel,
      sort_order: line.sortOrder,
      qty: parsed.qty,
    });
  }
  return { ok: true, lines };
}

export function qtyText(qty: number | null): string {
  return qty === null ? "" : String(qty);
}
