import React from "react";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { StockTable } from "@/components/stock-table";

describe("stock table", () => {
  it("renders the four columns, section headings, and separate repeated part numbers", () => {
    const html = renderToStaticMarkup(
      <StockTable
        lines={[
          { key: "1", partNo: "MEK64006702", partName: "Housing,Gear(Lower)", sectionLabel: "25, 27", qty: null },
          { key: "2", partNo: "MHJ64496005", partName: "Shaft,Gear", sectionLabel: "25, 27", qty: 0 },
          { key: "3", partNo: "AEN74532308", partName: "Housing Assembly,Gear", sectionLabel: "27", qty: 1 },
          { key: "4", partNo: "MEK64006702", partName: "Housing,Gear(Lower)", sectionLabel: "AGT", qty: 4 },
        ]}
      />,
    );
    assert.match(html, /No\.<\/th>.*Part No\.<\/th>.*Part Name<\/th>.*Stock Qty<\/th>/s);
    assert.equal(html.includes(">Section<"), false);
    assert.equal((html.match(/MEK64006702/g) ?? []).length, 2);
    assert.match(html, /25, 27/);
    assert.match(html, /data-col="no">1</);
    assert.match(html, /data-col="no">4</);
    assert.match(html, />0</);
    assert.equal(html.toLowerCase().includes("delta"), false);
    const emptyCell = html.includes('class="qty qty-missing"></td>') || html.includes('class="qty qty-missing">');
    assert.equal(emptyCell, true);
  });

  it("keeps an editable zero distinct from an empty cell", () => {
    const html = renderToStaticMarkup(
      <StockTable
        editable
        lines={[
          { key: "a", partNo: "A", partName: "Alpha", sectionLabel: null, qty: 0 },
          { key: "b", partNo: "B", partName: "Beta", sectionLabel: null, qty: null },
        ]}
        drafts={{ a: "0", b: "" }}
      />,
    );
    assert.match(html, /value="0"/);
    assert.match(html, /value=""/);
  });

  it("adds a second quantity column when comparing and no change column", () => {
    const html = renderToStaticMarkup(
      <StockTable
        compareLabels={{ a: "13 Dec 2026", b: "12 Dec 2026" }}
        lines={[{ key: "a", partNo: "A", partName: "Alpha", sectionLabel: null, qty: 2, qtyB: null }]}
      />,
    );
    assert.match(html, /Stock Qty \(13 Dec 2026\)/);
    assert.match(html, /Stock Qty \(12 Dec 2026\)/);
    assert.equal(/change|delta/i.test(html), false);
  });
});
