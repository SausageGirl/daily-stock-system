"use client";

import { useEffect, useState } from "react";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { createInspector, fetchInspectors, renameInspector, saveSort, setInspectorActive } from "@/lib/api";
import { moveRow, sortOrders } from "@/lib/reorder";
import type { InspectorRecord } from "@/lib/types";

export function ManageInspectors() {
  const [rows, setRows] = useState<InspectorRecord[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [pendingInactive, setPendingInactive] = useState<InspectorRecord | null>(null);

  async function load() {
    setRows(await fetchInspectors(false));
  }

  useEffect(() => {
    let cancelled = false;
    fetchInspectors(false)
      .then((items) => {
        if (!cancelled) setRows(items);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load inspectors.");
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

  const active = rows.filter((row) => row.isActive);
  const inactive = rows.filter((row) => !row.isActive);

  async function move(index: number, direction: -1 | 1) {
    const next = moveRow(active, index, direction);
    if (!next) return;
    const orders = sortOrders(next.length);
    await run(() =>
      saveSort(
        "inspectors",
        next.map((row, position) => ({ id: row.id, sortOrder: orders[position] })),
      ),
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="legend">
        These names are the Updated by list. Renaming a name does not rewrite days already saved. Setting a name
        inactive does not change those days either. A saved day keeps the inspector name from the moment it was saved.
      </p>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!name.trim()) return;
          void run(async () => {
            await createInspector(name);
            setName("");
          });
        }}
      >
        <label className="field min-w-56 flex-1">
          <span>Inspector name</span>
          <input className="input" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button className="btn btn-primary" type="submit">
          Add inspector
        </button>
      </form>
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      <div>
        <h3 className="font-semibold">Active</h3>
        <div className="row-list mt-2">
          {active.map((row, index) => (
            <div className="row-item" key={row.id}>
              {editing?.id === row.id ? (
                <input
                  className="input max-w-xs"
                  value={editing.name}
                  onChange={(event) => setEditing({ id: row.id, name: event.target.value })}
                />
              ) : (
                <p className="font-semibold">
                  {row.name} <span className="text-sm font-medium text-muted">Active</span>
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
                {editing?.id === row.id ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-small btn-primary"
                      onClick={() =>
                        void run(async () => {
                          await renameInspector(row.id, editing.name);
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
                <button type="button" className="btn btn-small btn-danger" onClick={() => setPendingInactive(row)}>
                  Deactivate
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
      {inactive.length > 0 ? (
        <div>
          <h3 className="font-semibold">Inactive</h3>
          <div className="row-list mt-2">
            {inactive.map((row) => (
              <div className="row-item" key={row.id}>
                <p>
                  {row.name} <span className="text-sm text-muted">Inactive</span>
                </p>
                <button type="button" className="btn btn-small" onClick={() => void run(() => setInspectorActive(row.id, true))}>
                  Activate
                </button>
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {pendingInactive ? (
        <ConfirmDialog
          title={`Deactivate ${pendingInactive.name}?`}
          body="They leave the Updated by list. Days already saved keep the inspector name from that save."
          confirmLabel="Deactivate"
          onCancel={() => setPendingInactive(null)}
          onConfirm={() => {
            const id = pendingInactive.id;
            setPendingInactive(null);
            void run(() => setInspectorActive(id, false));
          }}
        />
      ) : null}
    </div>
  );
}
