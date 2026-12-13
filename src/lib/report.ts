import { formatBangkokDateTime } from "@/lib/dates";
import {
  STOCK_COLUMNS,
  compareLines,
  missingQuantities,
  qtyText,
  type SupplierDay,
} from "@/lib/stock";

export type ReportLine = {
  key: string;
  sectionLabel: string | null;
  partNo: string;
  partName: string;
  qty: number | null;
  qtyB: number | null;
};

export type ReportBlock = {
  supplierId: string;
  supplierName: string;
  sortOrder: number;
  /** Selected Updated by inspector for this supplier on the stock date. */
  updatedBy: string;
  meta: { label: string; value: string }[];
  compared: boolean;
  lines: ReportLine[];
};

function metaFor(day: SupplierDay | undefined, prefix: string): { label: string; value: string }[] {
  const label = (name: string) => (prefix ? `${prefix} ${name}` : name);
  return [
    { label: label("Updated by"), value: day?.inspectorName || "Not set" },
    { label: label("Update time"), value: day?.countTime || "Not set" },
    {
      label: label("Saved at"),
      value: day?.savedAt ? formatBangkokDateTime(day.savedAt) : "Not saved",
    },
    { label: label("Saved by"), value: day?.savedByUsername || "Not saved" },
    { label: label("Remark"), value: day?.remark || "None" },
    {
      label: label("Not entered"),
      value: String(missingQuantities(day?.lines ?? []).length),
    },
  ];
}

export function blockHeaders(compared: boolean, labels?: { a: string; b: string }): string[] {
  if (compared && labels) {
    return [
      STOCK_COLUMNS[0],
      STOCK_COLUMNS[1],
      STOCK_COLUMNS[2],
      `Stock Qty (${labels.a})`,
      `Stock Qty (${labels.b})`,
    ];
  }
  return [...STOCK_COLUMNS];
}

export function buildReportBlocks(input: {
  days: SupplierDay[];
  compareDays: SupplierDay[] | null;
  dateLabel: string;
  compareDateLabel: string | null;
}): ReportBlock[] {
  const compareById = new Map((input.compareDays ?? []).map((day) => [day.supplierId, day]));
  const seen = new Set<string>();
  const ordered = [...input.days];

  if (input.compareDays) {
    for (const day of input.compareDays) {
      if (!ordered.some((item) => item.supplierId === day.supplierId)) ordered.push(day);
    }
  }

  ordered.sort((a, b) => a.sortOrder - b.sortOrder || a.supplierName.localeCompare(b.supplierName));

  return ordered.filter((day) => {
    if (seen.has(day.supplierId)) return false;
    seen.add(day.supplierId);
    return true;
  }).map((day) => {
    const other = input.compareDays ? compareById.get(day.supplierId) : undefined;
    const primary = input.days.find((item) => item.supplierId === day.supplierId);
    const compared = Boolean(input.compareDays && input.compareDateLabel);
    const lines = compared
      ? compareLines(primary?.lines ?? [], other?.lines ?? []).map((line) => ({
          key: line.key,
          sectionLabel: line.sectionLabel,
          partNo: line.partNo,
          partName: line.partName,
          qty: line.qtyA,
          qtyB: line.qtyB,
        }))
      : (primary ?? day).lines.map((line) => ({
          key: line.key,
          sectionLabel: line.sectionLabel,
          partNo: line.partNo,
          partName: line.partName,
          qty: line.qty,
          qtyB: null,
        }));

    const meta = compared
      ? [
          ...metaFor(primary, input.dateLabel),
          ...metaFor(other, input.compareDateLabel ?? ""),
        ]
      : metaFor(primary ?? day, "");

    const source = primary ?? other ?? day;
    return {
      supplierId: day.supplierId,
      supplierName: source.supplierName,
      sortOrder: source.sortOrder,
      updatedBy: source.inspectorName.trim(),
      meta,
      compared,
      lines,
    };
  });
}

export type SheetRow = { kind: "section"; text: string } | { kind: "cells"; cells: string[] };

export function sheetRows(blocks: ReportBlock[], labels?: { a: string; b: string }): SheetRow[] {
  const rows: SheetRow[] = [];
  for (const block of blocks) {
    rows.push({ kind: "section", text: block.supplierName });
    for (const item of block.meta) {
      rows.push({ kind: "cells", cells: [item.label, item.value] });
    }
    const headers = blockHeaders(block.compared, labels);
    rows.push({ kind: "cells", cells: headers });
    let number = 0;
    let lastSection: string | null | undefined;
    for (const line of block.lines) {
      const section = line.sectionLabel?.trim() ? line.sectionLabel.trim() : null;
      if (section !== lastSection) {
        lastSection = section;
        if (section) rows.push({ kind: "section", text: section });
      }
      number += 1;
      const cells = [String(number), line.partNo, line.partName, qtyText(line.qty)];
      if (block.compared) cells.push(qtyText(line.qtyB));
      rows.push({ kind: "cells", cells });
    }
  }
  return rows;
}
