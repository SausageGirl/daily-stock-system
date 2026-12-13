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
  /** Lines painted above the part table. Dashboard has three; the report image has two. */
  headerLines: string[];
  updatedText: string;
  rows: StockImageRow[];
};

/** Dashboard sentence. The person is the selected Updated by inspector, not the login that saved. */
export function stockImageUpdatedText(savedAt: string | null, updatedBy: string | null): string {
  const when = savedAt ? formatBangkokDateTime(savedAt) : "";
  if (!when) return "Not saved yet";
  const who = updatedBy?.trim() ?? "";
  return who ? `Last updated ${when} by ${who}` : `Last updated ${when}`;
}

/** Report heading and the report LINE image. Exactly these two lines. */
export function reportImageHeader(supplierName: string, dateLabel: string, updatedBy: string | null): [string, string] {
  const who = updatedBy?.trim() || "Not set";
  return [`${supplierName} : ${dateLabel}`, `by ${who}`];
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
  day: Pick<SupplierDay, "supplierName" | "savedAt" | "inspectorName" | "lines" | "drafts">,
  date: string,
  layout: "dashboard" | "report" = "dashboard",
): StockImageCard {
  const dateLabel = formatBusinessDate(date);
  const updatedText = stockImageUpdatedText(day.savedAt, day.inspectorName);
  const headerLines =
    layout === "report"
      ? reportImageHeader(day.supplierName, dateLabel, day.inspectorName)
      : [day.supplierName, dateLabel, updatedText];
  return {
    supplierName: day.supplierName,
    date,
    dateLabel,
    headerLines: [...headerLines],
    updatedText,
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
  const report = card.headerLines.length === 2;
  return {
    title: report ? card.headerLines[0] : `${card.supplierName} ${card.dateLabel}`,
    text: card.headerLines.join("\n"),
  };
}

export const STOCK_IMAGE_COLUMNS = [...STOCK_COLUMNS];
