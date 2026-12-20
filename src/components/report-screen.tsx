"use client";

import React, { useEffect, useMemo, useState } from "react";
import { DateBar } from "@/components/date-bar";
import { ReportBlocks } from "@/components/report-blocks";
import { StockImageDialog, SupplierImagePicker } from "@/components/stock-image-dialog";
import { fetchBoardInputs } from "@/lib/api";
import { bangkokDate, formatBusinessDate, isBusinessDate } from "@/lib/dates";
import { downloadText, toCsv, toExcelXml } from "@/lib/export-table";
import { QTY_RULE, assembleBoard, type SupplierDay } from "@/lib/stock";
import { imageCardFromDay } from "@/lib/stock-image";
import { applyPartQuery, buildReportBlocks, sheetRows } from "@/lib/report-view";

export function ReportScreen({ initialDate }: { initialDate: string }) {
  const [date, setDate] = useState(isBusinessDate(initialDate) ? initialDate : bangkokDate());
  const [compareDate, setCompareDate] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [partQuery, setPartQuery] = useState("");
  const [days, setDays] = useState<SupplierDay[]>([]);
  const [compareDays, setCompareDays] = useState<SupplierDay[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [imageOpen, setImageOpen] = useState(false);
  const [imageSupplierId, setImageSupplierId] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    const compareOn = isBusinessDate(compareDate) && compareDate !== date;
    Promise.all([
      fetchBoardInputs(date),
      compareOn ? fetchBoardInputs(compareDate) : Promise.resolve(null),
    ])
      .then(([current, compared]) => {
        if (cancelled) return;
        setDays(assembleBoard(current.suppliers, current.parts, current.entries));
        setCompareDays(
          compared ? assembleBoard(compared.suppliers, compared.parts, compared.entries) : null,
        );
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the report.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, compareDate]);

  const compareOn = isBusinessDate(compareDate) && compareDate !== date;
  const labels = compareOn
    ? { a: formatBusinessDate(date), b: formatBusinessDate(compareDate) }
    : undefined;

  const blocks = useMemo(() => {
    const scoped = supplierId ? days.filter((day) => day.supplierId === supplierId) : days;
    const scopedCompare = compareDays
      ? supplierId
        ? compareDays.filter((day) => day.supplierId === supplierId)
        : compareDays
      : null;
    return buildReportBlocks({
      days: scoped,
      compareDays: compareOn ? scopedCompare : null,
      dateLabel: formatBusinessDate(date),
      compareDateLabel: compareOn ? formatBusinessDate(compareDate) : null,
    });
  }, [compareDays, compareOn, compareDate, date, days, supplierId]);

  const visible = applyPartQuery(blocks, partQuery, "partNo");

  function exportRows() {
    return sheetRows(visible, labels);
  }

  function filename(extension: string) {
    const compare = compareOn ? `-vs-${compareDate}` : "";
    return `lg-daily-stock-${date}${compare}.${extension}`;
  }

  function closeImage() {
    setImageOpen(false);
    setImageSupplierId("");
  }

  const imageDay = days.find((day) => day.supplierId === imageSupplierId) ?? null;
  const imageCard = useMemo(
    () => (imageDay ? imageCardFromDay(imageDay, date) : null),
    [imageDay, date],
  );

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="section-title">Report & Export</h1>
          <p className="legend mt-1">{QTY_RULE}</p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <button
            type="button"
            className="btn"
            onClick={() => downloadText(filename("csv"), toCsv(exportRows()), "text/csv;charset=utf-8")}
          >
            Export CSV
          </button>
          <button
            type="button"
            className="btn"
            onClick={() =>
              downloadText(filename("xls"), toExcelXml(exportRows()), "application/vnd.ms-excel")
            }
          >
            Export Excel
          </button>
          <button
            type="button"
            className="btn btn-export"
            disabled={loading || days.length === 0}
            onClick={() => {
              setImageSupplierId("");
              setImageOpen(true);
            }}
          >
            Export image
          </button>
          <button type="button" className="btn btn-primary" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>
      <div className="no-print flex flex-wrap gap-4">
        <DateBar label="Date" value={date} onChange={(value) => isBusinessDate(value) && setDate(value)} />
        <DateBar label="Compare with" value={compareDate} onChange={setCompareDate} />
        <label className="field min-w-52">
          <span>Supplier</span>
          <select className="select" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
            <option value="">All suppliers</option>
            {days.map((day) => (
              <option key={day.supplierId} value={day.supplierId}>
                {day.supplierName}
              </option>
            ))}
          </select>
        </label>
        <label className="field search-full min-w-52 flex-1">
          <span>Part No.</span>
          <input
            className="input"
            value={partQuery}
            placeholder="Search part no."
            onChange={(event) => setPartQuery(event.target.value)}
          />
        </label>
      </div>
      {compareDate && compareDate === date ? <p className="legend">Choose a different date to compare.</p> : null}
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p>Loading report…</p> : null}
      {!loading && visible.length === 0 ? (
        <p className="card">{partQuery.trim() ? "No parts match." : "Nothing to show for this date."}</p>
      ) : null}
      {!loading && visible.length > 0 ? (
        <ReportBlocks blocks={visible} labels={labels} dateLabel={formatBusinessDate(date)} />
      ) : null}

      {imageOpen && !imageCard ? (
        <SupplierImagePicker
          suppliers={days.map((day) => ({ id: day.supplierId, name: day.supplierName }))}
          dateLabel={formatBusinessDate(date)}
          onPick={setImageSupplierId}
          onClose={closeImage}
        />
      ) : null}
      {imageOpen && imageCard ? (
        <StockImageDialog card={imageCard} onBack={() => setImageSupplierId("")} onClose={closeImage} />
      ) : null}
    </div>
  );
}
