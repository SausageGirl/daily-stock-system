import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderStockImage } from "@/lib/stock-image-canvas";
import {
  buildStockImageRows,
  imageCardFromDay,
  imageLinesFromDay,
  stockImageFilename,
  stockImageShareText,
  stockImageUpdatedText,
} from "@/lib/stock-image";
import type { SupplierDay } from "@/lib/stock";

const day: SupplierDay = {
  supplierId: "duck",
  supplierName: "Ducksung",
  supplierActive: true,
  sortOrder: 60,
  entryId: "e1",
  updatedAt: "2026-12-13T01:15:00.000Z",
  savedAt: "2026-12-13T01:15:00.000Z",
  savedByUsername: "staff1",
  inspectorName: "Tanachot",
  countTime: "08:30",
  remark: "Morning round",
  lines: [
    {
      key: "a",
      partId: "a",
      partNo: "MEK64006702",
      partName: "Housing,Gear(Lower)",
      sectionLabel: "25, 27",
      sortOrder: 10,
      qty: null,
    },
    {
      key: "b",
      partId: "b",
      partNo: "MHJ64496005",
      partName: "Shaft,Gear",
      sectionLabel: "25, 27",
      sortOrder: 20,
      qty: 0,
    },
    {
      key: "c",
      partId: "c",
      partNo: "MEK64006702",
      partName: "Housing,Gear(Lower)",
      sectionLabel: "AGT",
      sortOrder: 30,
      qty: 4,
    },
  ],
  drafts: { a: "", b: "0", c: "9" },
};

describe("stock image card", () => {
  it("keeps an empty quantity blank and a zero as 0", () => {
    const rows = buildStockImageRows(imageLinesFromDay(day));
    const parts = rows.filter((row) => row.kind === "part");
    assert.deepEqual(
      parts.map((row) => row.qty),
      ["", "0", "9"],
    );
    assert.equal(rows.some((row) => row.kind === "part" && row.qty === "null"), false);
  });

  it("numbers parts across section headings", () => {
    const rows = buildStockImageRows(imageLinesFromDay(day));
    assert.deepEqual(
      rows.map((row) => (row.kind === "section" ? row.label : row.no)),
      ["25, 27", 1, 2, "AGT", 3],
    );
  });

  it("uses the selected Updated by name and the draft quantity on the image header", () => {
    const card = imageCardFromDay(day, "2026-12-13");
    assert.equal(card.supplierName, "Ducksung");
    assert.equal(card.dateLabel, "13 Dec 2026");
    assert.equal(card.updatedText, "Last updated 13 Dec 2026, 08:15 by Tanachot");
    assert.equal(card.updatedText.includes("staff1"), false);
    assert.equal(card.updatedText.includes("Morning"), false);
    assert.deepEqual(card.headerLines, ["STOCK CHECK", "Ducksung : 13 Dec 2026", "Updated by: Tanachot"]);
    assert.equal(card.headerLines.some((line) => line.includes("Last updated")), false);
    assert.equal(card.headerLines.some((line) => line.includes("staff1")), false);
    assert.equal(card.headerLines.filter((line) => line.includes("13 Dec 2026")).length, 1);
    const last = card.rows.filter((row) => row.kind === "part").at(-1);
    assert.equal(last && last.kind === "part" ? last.qty : "", "9");
  });

  it("gives dashboard and report images the same three header lines", () => {
    const card = imageCardFromDay(day, "2026-12-13");
    assert.deepEqual(card.headerLines, ["STOCK CHECK", "Ducksung : 13 Dec 2026", "Updated by: Tanachot"]);
    const share = stockImageShareText(card);
    assert.equal(share.title, "Ducksung : 13 Dec 2026");
    assert.equal(share.text, "STOCK CHECK\nDucksung : 13 Dec 2026\nUpdated by: Tanachot");
  });

  it("uses No update yet when this date has no save", () => {
    const card = imageCardFromDay({ ...day, savedAt: null, inspectorName: "" }, "2026-12-20");
    assert.deepEqual(card.headerLines, ["STOCK CHECK", "Ducksung : 20 Dec 2026", "No update yet"]);
    assert.equal(card.headerLines.some((line) => line.includes("Updated by")), false);
  });

  it("uses the saved inspector name and not a hardcoded person", () => {
    const card = imageCardFromDay({ ...day, supplierName: "ShinSung", inspectorName: "Suphreeya" }, "2026-12-13");
    assert.deepEqual(card.headerLines, ["STOCK CHECK", "ShinSung : 13 Dec 2026", "Updated by: Suphreeya"]);
    assert.equal(card.headerLines.some((line) => line.includes("Tanachot")), false);
  });

  it("says not saved yet when this date has no save", () => {
    assert.equal(stockImageUpdatedText(null, null), "Not saved yet");
    assert.equal(stockImageUpdatedText("2026-12-13T01:15:00.000Z", "  "), "Last updated 13 Dec 2026, 08:15");
  });

  it("names the file from the filtered date and the supplier", () => {
    assert.equal(stockImageFilename("2026-12-13", "Dae-A"), "lg-daily-stock-2026-12-13-dae-a.png");
    assert.equal(stockImageFilename("2026-12-13", "  "), "lg-daily-stock-2026-12-13-supplier.png");
    const share = stockImageShareText(imageCardFromDay(day, "2026-12-13"));
    assert.equal(share.title, "Ducksung : 13 Dec 2026");
    assert.equal(share.text, "STOCK CHECK\nDucksung : 13 Dec 2026\nUpdated by: Tanachot");
  });

  it("paints STOCK CHECK, vendor : date, the stock-page update line, and the four-column table", async () => {
    const painted: string[] = [];
    const canvas = {
      width: 0,
      height: 0,
      style: {},
      getContext() {
        return {
          font: "",
          fillStyle: "",
          strokeStyle: "",
          textAlign: "left",
          textBaseline: "alphabetic",
          lineWidth: 1,
          measureText(text: string) {
            return { width: text.length * 8 };
          },
          fillText(text: string) {
            painted.push(text);
          },
          fillRect() {},
          beginPath() {},
          moveTo() {},
          lineTo() {},
          arcTo() {},
          closePath() {},
          fill() {},
          stroke() {},
          save() {},
          restore() {},
          clip() {},
          setTransform() {},
        };
      },
    };
    await renderStockImage(canvas as unknown as HTMLCanvasElement, imageCardFromDay(day, "2026-12-13"));
    assert.deepEqual(painted, [
      "STOCK CHECK",
      "Ducksung : 13 Dec 2026",
      "Updated by: Tanachot",
      "No.",
      "Part No.",
      "Part Name",
      "Stock Qty",
      "25, 27",
      "1",
      "MEK64006702",
      "Housing,Gear(Lower)",
      "",
      "2",
      "MHJ64496005",
      "Shaft,Gear",
      "0",
      "AGT",
      "3",
      "MEK64006702",
      "Housing,Gear(Lower)",
      "9",
    ]);
    assert.equal(painted.some((line) => line.includes("Last updated")), false);
    assert.equal(painted.some((line) => line.includes("staff1")), false);
    assert.equal(painted.includes("Morning round"), false);
    assert.equal(painted.filter((line) => line.includes("13 Dec 2026")).length, 1);
    assert.equal(painted.some((line) => line.startsWith("by ")), false);
    assert.ok(canvas.width >= 720);
    assert.ok(canvas.height > 200);
  });
});
