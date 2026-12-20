import React, { useState } from "react";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { ReportBlocks } from "@/components/report-blocks";
import { ReportScreen } from "@/components/report-screen";
import { StockImageDialog, SupplierImagePicker } from "@/components/stock-image-dialog";
import { imageCardFromDay } from "@/lib/stock-image";
import type { SupplierDay } from "@/lib/stock";

const day: SupplierDay = {
  supplierId: "s1",
  supplierName: "ShinSung",
  supplierActive: true,
  sortOrder: 10,
  entryId: null,
  updatedAt: null,
  savedAt: null,
  savedByUsername: null,
  inspectorName: "",
  countTime: "",
  remark: "",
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

describe("stock image dialog", () => {
  it("previews one supplier with save and LINE, and no supplier picker", () => {
    const html = renderToStaticMarkup(
      <StockImageDialog card={imageCardFromDay(day, "2026-12-13")} onClose={() => undefined} />,
    );
    assert.match(html, /STOCK CHECK/);
    assert.match(html, /ShinSung : 13 Dec 2026/);
    assert.match(html, /No update yet/);
    assert.match(html, /Save image/);
    assert.match(html, /Send on LINE/);
    assert.equal(html.includes("Last updated"), false);
    assert.equal(html.includes("Not saved yet"), false);
    assert.equal(html.includes("by Not set"), false);
    assert.equal(html.includes("Choose a supplier"), false);
    assert.equal(html.includes("Choose another supplier"), false);
    assert.equal(html.includes("<select"), false);
  });

  it("previews STOCK CHECK, vendor and date, then the stock-page Updated by line", () => {
    const html = renderToStaticMarkup(
      <StockImageDialog
        card={imageCardFromDay(
          { ...day, inspectorName: "Suphreeya", savedAt: "2026-12-13T01:15:00.000Z" },
          "2026-12-13",
        )}
        onClose={() => undefined}
      />,
    );
    assert.match(html, /STOCK CHECK/);
    assert.match(html, /ShinSung : 13 Dec 2026/);
    assert.match(html, /Updated by: Suphreeya/);
    assert.match(html, /Save image/);
    assert.match(html, /Send on LINE/);
    assert.equal(html.includes("Last updated"), false);
    assert.equal(html.includes("staff1"), false);
    assert.equal(html.includes("by Suphreeya"), false);
    assert.equal((html.match(/13 Dec 2026/g) ?? []).length, 1);
  });

  it("lays the report out as those same two lines", () => {
    const html = renderToStaticMarkup(
      <ReportBlocks
        dateLabel="13 Dec 2026"
        blocks={[
          {
            supplierId: "s1",
            supplierName: "ShinSung",
            sortOrder: 10,
            updatedBy: "Suphreeya",
            meta: [{ label: "Saved by", value: "staff1" }],
            compared: false,
            lines: [],
          },
        ]}
      />,
    );
    assert.match(html, /ShinSung : 13 Dec 2026/);
    assert.match(html, /by Suphreeya/);
    assert.equal(html.includes("Saved by"), false);
    assert.equal(html.includes("staff1"), false);
  });

  it("asks for a supplier before the preview on the report", () => {
    const html = renderToStaticMarkup(
      <SupplierImagePicker
        suppliers={[
          { id: "s1", name: "ShinSung" },
          { id: "s2", name: "Paracom" },
        ]}
        dateLabel="13 Dec 2026"
        onPick={() => undefined}
        onClose={() => undefined}
      />,
    );
    assert.match(html, /Choose a supplier/);
    assert.match(html, /13 Dec 2026/);
    assert.match(html, /ShinSung/);
    assert.match(html, /Paracom/);
    assert.equal(html.includes("Send on LINE"), false);
    assert.equal(html.includes("Save image"), false);
  });

  it("puts Export image on the report with the other exports and does not add a menu", () => {
    const html = renderToStaticMarkup(<ReportScreen initialDate="2026-12-13" />);
    const csv = html.indexOf("Export CSV");
    const excel = html.indexOf("Export Excel");
    const image = html.indexOf("Export image");
    const print = html.indexOf(">Print<");
    assert.ok(csv >= 0 && excel >= 0 && image >= 0 && print >= 0);
    assert.ok(csv < excel && excel < image && image < print);
    assert.equal(html.includes("Choose a supplier"), false);
    assert.equal((html.match(/nav-link/g) ?? []).length, 0);
  });
});

function PickerThenPreview() {
  const [id, setId] = useState("");
  if (!id) {
    return (
      <SupplierImagePicker
        suppliers={[{ id: "s1", name: "ShinSung" }]}
        dateLabel="13 Dec 2026"
        onPick={setId}
        onClose={() => undefined}
      />
    );
  }
  return <StockImageDialog card={imageCardFromDay(day, "2026-12-13")} onClose={() => undefined} onBack={() => setId("")} />;
}

describe("report image steps", () => {
  it("shows the LINE actions only after a supplier is chosen", () => {
    const first = renderToStaticMarkup(<PickerThenPreview />);
    assert.match(first, /Choose a supplier/);
    assert.equal(first.includes("Send on LINE"), false);
  });
});
