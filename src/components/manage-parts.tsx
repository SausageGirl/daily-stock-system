"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { createPart, fetchBoardInputs, saveSort, setPartActive, updatePart } from "@/lib/api";
import { moveRow, sortOrders } from "@/lib/reorder";
import type { MasterPart, SupplierRecord } from "@/lib/types";

export function ManageParts() {
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [parts, setParts] = useState<MasterPart[]>([]);
  const [supplierId, setSupplierId] = useState("");
  const [partNo, setPartNo] = useState("");
  const [partName, setPartName] = useState("");
  const [section, setSection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<MasterPart | null>(null);
  const [pendingHide, setPendingHide] = useState<MasterPart | null>(null);

  async function load() {
    const inputs = await fetchBoardInputs("2000-01-01");
    setSuppliers(inputs.suppliers);
    setParts(inputs.parts);
    setSupplierId((current) => current || inputs.suppliers.find((item) => item.isActive)?.id || inputs.suppliers[0]?.id || "");
  }

  useEffect(() => {
    let cancelled = false;
    fetchBoardInputs("2000-01-01")
      .then((inputs) => {
        if (cancelled) return;
        setSuppliers(inputs.suppliers);
        setParts(inputs.parts);
        setSupplierId(inputs.suppliers.find((item) => item.isActive)?.id || inputs.suppliers[0]?.id || "");
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load parts.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
      await load();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "The change could not be saved.");
    }
  }

  const forSupplier = parts
    .filter((part) => part.supplierId === supplierId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.partNo.localeCompare(b.partNo));
  const active = forSupplier.filter((part) => part.isActive);
  const hidden = forSupplier.filter((part) => !part.isActive);

  async function move(index: number, direction: -1 | 1) {
    const next = moveRow(active, index, direction);
    if (!next) return;
    const orders = sortOrders(next.length);
    await run(() => saveSort("parts", next.map((part, position) => ({ id: part.id, sortOrder: orders[position] }))));
  }

  return (
    <div className="flex flex-col gap-4">
      <label className="field max-w-sm">
        <span>Supplier</span>
        <select className="select" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
          {suppliers.map((supplier) => (
            <option key={supplier.id} value={supplier.id}>
              {supplier.name}
              {supplier.isActive ? "" : " (hidden)"}
            </option>
          ))}
        </select>
      </label>
      <form
        className="grid gap-3 md:grid-cols-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (!supplierId || !partNo.trim() || !partName.trim()) return;
          void run(async () => {
            await createPart({
              supplierId,
              partNo,
              partName,
              sectionLabel: section,
            });
            setPartNo("");
            setPartName("");
            setSection("");
          });
        }}
      >
        <label className="field">
          <span>Part No.</span>
          <input className="input" value={partNo} onChange={(event) => setPartNo(event.target.value)} />
        </label>
        <label className="field md:col-span-2">
          <span>Part Name</span>
          <input className="input" value={partName} onChange={(event) => setPartName(event.target.value)} />
        </label>
        <label className="field">
          <span>Section heading</span>
          <input
            className="input"
            value={section}
            placeholder="Optional, for groups"
            onChange={(event) => setSection(event.target.value)}
          />
        </label>
        <button className="btn btn-primary md:col-span-4 md:w-fit" type="submit">
          Add part
        </button>
      </form>
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row-list">
        {active.map((part, index) => (
          <div className="row-item" key={part.id}>
            {editing?.id === part.id ? (
              <div className="grid flex-1 gap-2 md:grid-cols-3">
                <input
                  className="input"
                  aria-label="Part No."
                  value={editing.partNo}
                  onChange={(event) => setEditing({ ...editing, partNo: event.target.value })}
                />
                <input
                  className="input"
                  aria-label="Part Name"
                  value={editing.partName}
                  onChange={(event) => setEditing({ ...editing, partName: event.target.value })}
                />
                <input
                  className="input"
                  aria-label="Section heading"
                  value={editing.sectionLabel ?? ""}
                  onChange={(event) => setEditing({ ...editing, sectionLabel: event.target.value || null })}
                />
              </div>
            ) : (
              <p>
                {part.sectionLabel ? <span className="mr-2 font-semibold text-brand">{part.sectionLabel}</span> : null}
                <span className="part-no">{part.partNo}</span> {part.partName}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-small" disabled={index === 0} onClick={() => void move(index, -1)}>
                Move up
              </button>
              <button
                type="button"
                className="btn btn-small"
                disabled={index === active.length - 1}
                onClick={() => void move(index, 1)}
              >
                Move down
              </button>
              {editing?.id === part.id ? (
                <>
                  <button
                    type="button"
                    className="btn btn-small btn-primary"
                    onClick={() =>
                      void run(async () => {
                        await updatePart({
                          id: part.id,
                          partNo: editing.partNo,
                          partName: editing.partName,
                          sectionLabel: editing.sectionLabel ?? "",
                        });
                        setEditing(null);
                      })
                    }
                  >
                    Save part
                  </button>
                  <button type="button" className="btn btn-small" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-small" onClick={() => setEditing(part)}>
                  Edit
                </button>
              )}
              <button type="button" className="btn btn-small btn-danger" onClick={() => setPendingHide(part)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
      {active.length === 0 ? <p className="legend">No active parts for this supplier.</p> : null}
      {hidden.length > 0 ? (
        <div>
          <h3 className="font-semibold">Hidden</h3>
          <p className="legend mb-2">Saved days keep the part line. A hidden part does not appear on dates that were never saved.</p>
          <div className="row-list">
            {hidden.map((part) => (
              <div className="row-item" key={part.id}>
                <p>
                  <span className="part-no">{part.partNo}</span> {part.partName}
                </p>
                <button type="button" className="btn btn-small" onClick={() => void run(() => setPartActive(part.id, true))}>
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {pendingHide ? (
        <ConfirmDialog
          title={`Delete ${pendingHide.partNo}?`}
          body="Days already saved keep this part line. It will not appear on dates that were never saved."
          confirmLabel="Delete"
          onCancel={() => setPendingHide(null)}
          onConfirm={() => {
            const id = pendingHide.id;
            setPendingHide(null);
            void run(() => setPartActive(id, false));
          }}
        />
      ) : null}
    </div>
  );
}
