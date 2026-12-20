"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { acceptQtyDraft, missingFromDrafts, type SupplierDay } from "@/lib/stock";
import type { InspectorRecord } from "@/lib/types";
import { ImageIcon } from "@/components/icons";
import { StockImageDialog } from "@/components/stock-image-dialog";
import { StockTable } from "@/components/stock-table";
import { formatBusinessDate } from "@/lib/dates";
import { imageCardFromDay, stockImageUpdatedText } from "@/lib/stock-image";

export function SupplierDayCard({
  day,
  date,
  inspectors,
  partQuery,
  saving,
  conflict,
  justSaved,
  error,
  onDraft,
  onInspector,
  onCountTime,
  onRemark,
  onSave,
  onReload,
}: {
  day: SupplierDay;
  date: string;
  inspectors: InspectorRecord[];
  partQuery: string;
  saving: boolean;
  conflict: boolean;
  justSaved: boolean;
  error: string | null;
  onDraft: (key: string, value: string) => void;
  onInspector: (name: string) => void;
  onCountTime: (value: string) => void;
  onRemark: (value: string) => void;
  onSave: () => void;
  onReload: () => void;
}) {
  const [imageOpen, setImageOpen] = useState(false);
  const imageCard = useMemo(() => imageCardFromDay(day, date), [day, date]);
  const missing = missingFromDrafts(day);
  const activeInspectors = inspectors.filter((inspector) => inspector.isActive);
  const savedName = day.inspectorName.trim();
  const savedIsListed = savedName !== "" && activeInspectors.some((inspector) => inspector.name === savedName);
  const dateLabel = formatBusinessDate(date);
  const updatedByText = !day.savedAt
    ? "No update yet"
    : savedName
      ? `Updated by: ${savedName}`
      : "Updated by: Not set";

  return (
    <section className="card flex flex-col gap-4" aria-label={day.supplierName}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="page-title">STOCK CHECK</h2>
          <p className="vendor-heading mt-1">
            {day.supplierName} : {dateLabel}
          </p>
          <p className="updated-by">{updatedByText}</p>
          {!day.supplierActive ? <p className="mt-1 text-sm text-muted">Hidden from new dates. This saved day stays.</p> : null}
        </div>
        {day.lines.length > 0 ? (
          <button
            type="button"
            className="btn btn-export no-print shrink-0 self-start"
            aria-label={`Export image for ${day.supplierName}`}
            onClick={() => setImageOpen(true)}
          >
            <ImageIcon />
            Export image
          </button>
        ) : null}
      </div>

      {missing.length > 0 ? (
        <div className="hidden lg:block">
          <p className="font-semibold">Not entered ({missing.length})</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {missing.slice(0, 8).map((line) => (
              <li key={line.key}>
                <button
                  type="button"
                  className="btn btn-small"
                  onClick={() => {
                    const input = document.getElementById(`qty-${line.key}`) as HTMLInputElement | null;
                    input?.focus();
                    input?.select();
                  }}
                >
                  {line.partNo}
                </button>
              </li>
            ))}
            {missing.length > 8 ? <li className="self-center text-sm text-muted">and {missing.length - 8} more</li> : null}
          </ul>
        </div>
      ) : day.lines.length > 0 ? (
        <p className="text-sm text-muted">Every part on this supplier has a quantity.</p>
      ) : null}

      {day.lines.length === 0 ? (
        <p>
          No parts for this supplier yet.{" "}
          <Link className="font-semibold text-brand" href="/manage?tab=parts">
            Add parts
          </Link>
        </p>
      ) : (
        <StockTable
          title={day.supplierName}
          lines={day.lines}
          editable
          disabled={saving}
          drafts={day.drafts}
          filterQuery={partQuery}
          onDraft={(key, value) => {
            const next = acceptQtyDraft(value.trim());
            if (next === null) return;
            onDraft(key, next);
          }}
        />
      )}

      {imageOpen ? <StockImageDialog card={imageCard} onClose={() => setImageOpen(false)} /> : null}

      <div className="grid gap-3 md:grid-cols-2">
        <label className="field">
          <span>Updated By</span>
          {savedName && !savedIsListed ? <span className="font-semibold">{savedName}</span> : null}
          <select
            className="select"
            value={savedIsListed ? savedName : ""}
            disabled={saving}
            onChange={(event) => {
              const next = event.target.value;
              if (next === "" && savedName && !savedIsListed) return;
              onInspector(next);
            }}
          >
            <option value="">Select inspector</option>
            {activeInspectors.map((inspector) => (
              <option key={inspector.id} value={inspector.name}>
                {inspector.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Update Time</span>
          <input
            className="input"
            type="time"
            step={60}
            value={day.countTime}
            disabled={saving}
            onChange={(event) => onCountTime(event.target.value)}
          />
        </label>
        <label className="field md:col-span-2">
          <span>Remark</span>
          <textarea
            className="textarea"
            maxLength={2000}
            value={day.remark}
            disabled={saving}
            onChange={(event) => onRemark(event.target.value)}
          />
        </label>
      </div>

      <p className="text-sm font-medium">
        <span className="meta-label">Last updated </span>
        {stockImageUpdatedText(day.savedAt, day.inspectorName).replace(/^Last updated /, "")}
      </p>

      {conflict ? (
        <div className="notice notice-error" role="alert">
          <p>Someone else saved this supplier for this date. Reload to see their figures.</p>
          <button type="button" className="btn mt-3" onClick={onReload}>
            Reload
          </button>
        </div>
      ) : null}
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}

      {justSaved ? <p className="notice notice-ok self-end">Saved.</p> : null}
      <div className="flex flex-wrap items-center justify-end gap-3">
        <Link className="btn" href={`/history?date=${date}&supplier=${day.supplierId}&revisions=1`}>
          Edit history
        </Link>
        <button
          type="button"
          className="btn btn-primary"
          disabled={saving || !savedIsListed}
          onClick={onSave}
          data-testid="save-stock"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </section>
  );
}
