"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  createSupplier,
  fetchBoardInputs,
  renameSupplier,
  saveSort,
  setSupplierActive,
} from "@/lib/api";
import { moveRow, sortOrders } from "@/lib/reorder";
import type { SupplierRecord } from "@/lib/types";

export function ManageSuppliers() {
  const [rows, setRows] = useState<SupplierRecord[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [pendingHide, setPendingHide] = useState<SupplierRecord | null>(null);

  const load = useCallback(async () => {
    const inputs = await fetchBoardInputs("2000-01-01");
    setRows(inputs.suppliers);
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchBoardInputs("2000-01-01")
      .then((inputs) => {
        if (!cancelled) setRows(inputs.suppliers);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load suppliers.");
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

  async function move(index: number, direction: -1 | 1, list: SupplierRecord[]) {
    const next = moveRow(list, index, direction);
    if (!next) return;
    const orders = sortOrders(next.length);
    await run(() => saveSort("suppliers", next.map((row, position) => ({ id: row.id, sortOrder: orders[position] }))));
  }

  const active = rows.filter((row) => row.isActive);
  const hidden = rows.filter((row) => !row.isActive);

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const next = name.trim();
          if (!next) return;
          void run(async () => {
            await createSupplier(next);
            setName("");
          });
        }}
      >
        <label className="field min-w-56 flex-1">
          <span>Supplier name</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit">
          Add supplier
        </button>
      </form>
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      <div className="row-list">
        {active.map((row, index) => (
          <div className="row-item" key={row.id}>
            {editing?.id === row.id ? (
              <input
                className="input max-w-xs"
                value={editing.name}
                onChange={(event) => setEditing({ id: row.id, name: event.target.value })}
              />
            ) : (
              <p className="font-semibold">{row.name}</p>
            )}
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-small" disabled={index === 0} onClick={() => void move(index, -1, active)}>
                Move up
              </button>
              <button
                type="button"
                className="btn btn-small"
                disabled={index === active.length - 1}
                onClick={() => void move(index, 1, active)}
              >
                Move down
              </button>
              {editing?.id === row.id ? (
                <>
                  <button
                    type="button"
                    className="btn btn-small btn-primary"
                    onClick={() =>
                      void run(async () => {
                        await renameSupplier(row.id, editing.name);
                        setEditing(null);
                      })
                    }
                  >
                    Save name
                  </button>
                  <button type="button" className="btn btn-small" onClick={() => setEditing(null)}>
                    Cancel
                  </button>
                </>
              ) : (
                <button type="button" className="btn btn-small" onClick={() => setEditing({ id: row.id, name: row.name })}>
                  Rename
                </button>
              )}
              <button type="button" className="btn btn-small btn-danger" onClick={() => setPendingHide(row)}>
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
      {hidden.length > 0 ? (
        <div>
          <h3 className="font-semibold">Hidden</h3>
          <p className="legend mb-2">Past days still show the snapshot. Restore a supplier to use them on new dates.</p>
          <div className="row-list">
            {hidden.map((row) => (
              <div className="row-item" key={row.id}>
                <p>{row.name}</p>
                <button type="button" className="btn btn-small" onClick={() => void run(() => setSupplierActive(row.id, true))}>
                  Restore
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {pendingHide ? (
        <ConfirmDialog
          title={`Delete ${pendingHide.name}?`}
          body="They leave the entry tabs. Days already saved still show that supplier's snapshot."
          confirmLabel="Delete"
          onCancel={() => setPendingHide(null)}
          onConfirm={() => {
            const id = pendingHide.id;
            setPendingHide(null);
            void run(() => setSupplierActive(id, false));
          }}
        />
      ) : null}
    </div>
  );
}
