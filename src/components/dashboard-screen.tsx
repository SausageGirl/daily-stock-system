"use client";

import { useEffect, useMemo, useState } from "react";
import { DateBar } from "@/components/date-bar";
import { SupplierDayCard } from "@/components/supplier-day-card";
import { SupplierTabs } from "@/components/supplier-tabs";
import { useProfile } from "@/components/shell";
import {
  createInspector,
  fetchBoardInputs,
  fetchInspectors,
  fetchRecentSupplierIds,
  fetchSupplierInputs,
  saveStock,
} from "@/lib/api";
import { bangkokDate, isBusinessDate } from "@/lib/dates";
import { DataError } from "@/lib/errors";
import {
  assembleBoard,
  collectSaveLines,
  daySignature,
  QTY_RULE,
  type SupplierDay,
} from "@/lib/stock";
import type { InspectorRecord } from "@/lib/types";

export function DashboardScreen() {
  const profile = useProfile();
  const [date, setDate] = useState(bangkokDate);
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [supplierQuery, setSupplierQuery] = useState("");
  const [partQuery, setPartQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [days, setDays] = useState<SupplierDay[]>([]);
  const [baselines, setBaselines] = useState<Record<string, string>>({});
  const [inspectors, setInspectors] = useState<InspectorRecord[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Record<string, boolean>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string | null>>({});

  const dirty = days.some((day) => daySignature(day) !== baselines[day.supplierId]);

  useEffect(() => {
    function onLeave(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [dirty]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      fetchBoardInputs(date),
      fetchRecentSupplierIds(profile.id),
      fetchInspectors(true),
    ])
      .then(([inputs, recent, inspectorRows]) => {
        if (cancelled) return;
        const nextDays = assembleBoard(inputs.suppliers, inputs.parts, inputs.entries);
        setDays(nextDays);
        setBaselines(Object.fromEntries(nextDays.map((day) => [day.supplierId, daySignature(day)])));
        setRecentIds(recent);
        setInspectors(inspectorRows);
        setConflicts({});
        setRowErrors({});
        setSavedId(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load stock.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, profile.id]);

  useEffect(() => {
    if (tab !== "all" && tab !== "recent" && !days.some((day) => day.supplierId === tab)) {
      setTab("all");
    }
  }, [days, tab]);

  function requestDate(next: string) {
    if (!isBusinessDate(next) || next === date) return;
    if (dirty) {
      setPendingDate(next);
      return;
    }
    setDate(next);
  }

  function patchDay(supplierId: string, patch: (day: SupplierDay) => SupplierDay) {
    setDays((current) => current.map((day) => (day.supplierId === supplierId ? patch(day) : day)));
    setSavedId((current) => (current === supplierId ? null : current));
  }

  const visibleDays = useMemo(() => {
    if (tab === "all") return days;
    if (tab === "recent") {
      const byId = new Map(days.map((day) => [day.supplierId, day]));
      return recentIds.map((id) => byId.get(id)).filter((day): day is SupplierDay => Boolean(day));
    }
    return days.filter((day) => day.supplierId === tab);
  }, [days, recentIds, tab]);

  async function reloadSupplier(supplierId: string) {
    const inputs = await fetchSupplierInputs(supplierId, date);
    const [next] = assembleBoard(inputs.suppliers, inputs.parts, inputs.entries);
    if (!next) return;
    setDays((current) => current.map((day) => (day.supplierId === supplierId ? next : day)));
    setBaselines((current) => ({ ...current, [supplierId]: daySignature(next) }));
    setConflicts((current) => ({ ...current, [supplierId]: false }));
    setRowErrors((current) => ({ ...current, [supplierId]: null }));
  }

  async function save(supplierId: string) {
    const day = days.find((item) => item.supplierId === supplierId);
    if (!day) return;
    const collected = collectSaveLines(day);
    if (!collected.ok) {
      setRowErrors((current) => ({ ...current, [supplierId]: collected.message }));
      return;
    }
    setSavingId(supplierId);
    setRowErrors((current) => ({ ...current, [supplierId]: null }));
    try {
      const result = await saveStock({
        supplierId,
        date,
        expectedUpdatedAt: day.updatedAt,
        inspectorName: day.inspectorName,
        countTime: day.countTime,
        remark: day.remark,
        lines: collected.lines,
      });
      if (result.conflict) {
        setConflicts((current) => ({ ...current, [supplierId]: true }));
        return;
      }
      await reloadSupplier(supplierId);
      setRecentIds((ids) => [supplierId, ...ids.filter((id) => id !== supplierId)]);
      setSavedId(supplierId);
    } catch (err: unknown) {
      setRowErrors((current) => ({
        ...current,
        [supplierId]: err instanceof Error ? err.message : "Save failed.",
      }));
    } finally {
      setSavingId(null);
    }
  }

  async function addInspector(name: string): Promise<string | null> {
    try {
      const created = await createInspector(name);
      setInspectors((current) =>
        [...current, created].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)),
      );
      return null;
    } catch (err: unknown) {
      if (err instanceof DataError) return err.message;
      return "The inspector could not be added.";
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Dashboard</h1>
          <p className="legend mt-1">{QTY_RULE}</p>
        </div>
        <DateBar
          label="Stock date"
          value={date}
          onChange={requestDate}
          onToday={() => requestDate(bangkokDate())}
        />
      </div>

      <SupplierTabs
        suppliers={days.map((day) => ({ id: day.supplierId, name: day.supplierName }))}
        activeId={tab}
        query={supplierQuery}
        onQuery={setSupplierQuery}
        onSelect={setTab}
      />

      <label className="field max-w-sm">
        <span>Part</span>
        <input
          className="input"
          value={partQuery}
          placeholder="Search part no. or name"
          onChange={(event) => setPartQuery(event.target.value)}
          aria-label="Search part number or name"
        />
      </label>

      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p>Loading stock…</p> : null}

      {!loading && tab === "recent" && visibleDays.length === 0 ? (
        <p className="card">No suppliers saved from this account yet.</p>
      ) : null}
      {!loading && tab === "all" && days.length === 0 ? (
        <p className="card">No suppliers yet. Add one in Supplier & Part Management.</p>
      ) : null}

      {visibleDays.map((day) => (
        <SupplierDayCard
          key={day.supplierId}
          day={day}
          date={date}
          inspectors={inspectors}
          partQuery={partQuery}
          saving={savingId === day.supplierId}
          conflict={Boolean(conflicts[day.supplierId])}
          justSaved={savedId === day.supplierId}
          error={rowErrors[day.supplierId] ?? null}
          onDraft={(key, value) =>
            patchDay(day.supplierId, (current) => ({
              ...current,
              drafts: { ...current.drafts, [key]: value },
            }))
          }
          onInspector={(name) => patchDay(day.supplierId, (current) => ({ ...current, inspectorName: name }))}
          onCountTime={(value) => patchDay(day.supplierId, (current) => ({ ...current, countTime: value }))}
          onRemark={(value) => patchDay(day.supplierId, (current) => ({ ...current, remark: value }))}
          onSave={() => void save(day.supplierId)}
          onReload={() => void reloadSupplier(day.supplierId)}
          onAddInspector={addInspector}
        />
      ))}

      {pendingDate ? (
        <div className="dialog-backdrop" role="presentation">
          <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="leave-date-title">
            <h2 id="leave-date-title" className="text-lg font-semibold">
              Leave this date without saving?
            </h2>
            <p className="mt-2 text-muted">Quantities you have not saved on this date will be discarded.</p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" className="btn" onClick={() => setPendingDate(null)}>
                Stay
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setDate(pendingDate);
                  setPendingDate(null);
                }}
              >
                Discard and continue
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
