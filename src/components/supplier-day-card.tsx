"use client";

import Link from "next/link";
import { acceptQtyDraft, missingFromDrafts, QTY_RULE, type SupplierDay } from "@/lib/stock";
import { formatBangkokDateTime } from "@/lib/dates";
import type { InspectorRecord } from "@/lib/types";
import { StockTable } from "@/components/stock-table";
import { useState } from "react";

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
  onAddInspector,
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
  onAddInspector: (name: string) => Promise<string | null>;
}) {
  const [newName, setNewName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const missing = missingFromDrafts(day);
  const names = inspectors.map((inspector) => inspector.name);
  const selected = names.includes(day.inspectorName) ? day.inspectorName : "";

  async function addInspector() {
    const name = newName.trim();
    if (!name) return;
    setAdding(true);
    setAddError(null);
    const message = await onAddInspector(name);
    setAdding(false);
    if (message) {
      setAddError(message);
      return;
    }
    setNewName("");
    onInspector(name);
  }

  return (
    <section className="card flex flex-col gap-4" aria-label={day.supplierName}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className="text-2xl font-semibold">{day.supplierName}</h2>
        {!day.supplierActive ? <p className="text-sm text-muted">Hidden from new dates. This saved day stays.</p> : null}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="field">
          <span>Updated By</span>
          <select
            className="select"
            value={selected}
            disabled={saving}
            onChange={(event) => onInspector(event.target.value)}
          >
            <option value="">Select inspector</option>
            {inspectors.map((inspector) => (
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
        <div className="md:col-span-2 flex flex-wrap items-end gap-2">
          <label className="field min-w-48 flex-1">
            <span>Add an inspector</span>
            <input
              className="input"
              value={newName}
              placeholder="Type a name to keep on the list"
              disabled={saving}
              onChange={(event) => setNewName(event.target.value)}
            />
          </label>
          <button type="button" className="btn" disabled={saving || adding || newName.trim() === ""} onClick={() => void addInspector()}>
            Add
          </button>
        </div>
        {addError ? (
          <p className="notice notice-error md:col-span-2" role="alert">
            {addError}
          </p>
        ) : null}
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

      <p className="text-sm">
        <span className="meta-label">Last updated </span>
        {day.savedAt
          ? `${formatBangkokDateTime(day.savedAt)}${day.savedByUsername ? ` by ${day.savedByUsername}` : ""}`
          : "Not saved yet"}
      </p>

      {missing.length > 0 ? (
        <div>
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
      ) : (
        <p className="text-sm text-muted">Every part on this supplier has a quantity.</p>
      )}

      <p className="legend">{QTY_RULE}</p>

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

      <div className="flex flex-wrap items-center gap-3">
        <button type="button" className="btn btn-primary" disabled={saving} onClick={onSave} data-testid="save-stock">
          {saving ? "Saving…" : "Save"}
        </button>
        {justSaved ? <p className="notice notice-ok">Saved.</p> : null}
        <Link className="font-semibold text-brand" href={`/history?date=${date}&supplier=${day.supplierId}&revisions=1`}>
          Edit history
        </Link>
      </div>
    </section>
  );
}
