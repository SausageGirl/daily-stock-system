import { formatBusinessDate, formatBangkokDateTime } from "@/lib/dates";
import { groupBySection, parseQty, qtyText, STOCK_COLUMNS, type SupplierDay } from "@/lib/stock";

export type StockImageSourceLine = {
  sectionLabel: string | null;
  partNo: string;
  partName: string;
  qty: number | null;
};

export type StockImageRow =
  | { kind: "section"; label: string }
  | { kind: "part"; no: number; partNo: string; partName: string; qty: string };

export type StockImageCard = {
  supplierName: string;
  date: string;
  dateLabel: string;
  updatedText: string;
  rows: StockImageRow[];
};

/** Same sentence the supplier card shows under the table. */
export function stockImageUpdatedText(savedAt: string | null, savedByUsername: string | null): string {
  const when = savedAt ? formatBangkokDateTime(savedAt) : "";
  if (!when) return "Not saved yet";
  const who = savedByUsername?.trim() ?? "";
  return who ? `Last updated ${when} by ${who}` : `Last updated ${when}`;
}

/** Quantities currently shown for this supplier, including unsaved drafts. Empty stays blank. */
export function imageLinesFromDay(day: Pick<SupplierDay, "lines" | "drafts">): StockImageSourceLine[] {
  return day.lines.map((line) => {
    const parsed = parseQty(day.drafts[line.key] ?? "");
    return {
      sectionLabel: line.sectionLabel,
      partNo: line.partNo,
      partName: line.partName,
      qty: parsed.ok ? parsed.qty : line.qty,
    };
  });
}

export function buildStockImageRows(lines: StockImageSourceLine[]): StockImageRow[] {
  const rows: StockImageRow[] = [];
  let number = 0;
  for (const group of groupBySection(lines)) {
    if (group.section) rows.push({ kind: "section", label: group.section });
    for (const line of group.lines) {
      number += 1;
      rows.push({
        kind: "part",
        no: number,
        partNo: line.partNo,
        partName: line.partName,
        qty: qtyText(line.qty),
      });
    }
  }
  return rows;
}

export function imageCardFromDay(
  day: Pick<SupplierDay, "supplierName" | "savedAt" | "savedByUsername" | "lines" | "drafts">,
  date: string,
): StockImageCard {
  return {
    supplierName: day.supplierName,
    date,
    dateLabel: formatBusinessDate(date),
    updatedText: stockImageUpdatedText(day.savedAt, day.savedByUsername),
    rows: buildStockImageRows(imageLinesFromDay(day)),
  };
}

export function stockImageFilename(date: string, supplierName: string): string {
  const slug = supplierName
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return `lg-daily-stock-${date}-${slug || "supplier"}.png`;
}

export function stockImageShareText(card: StockImageCard): { title: string; text: string } {
  return {
    title: `${card.supplierName} ${card.dateLabel}`,
    text: `${card.supplierName} · ${card.dateLabel} · ${card.updatedText}`,
  };
}

export const STOCK_IMAGE_COLUMNS = [...STOCK_COLUMNS];
