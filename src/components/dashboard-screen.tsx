"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { DateBar } from "@/components/date-bar";
import { ClipboardCheckIcon } from "@/components/icons";
import { SupplierDayCard } from "@/components/supplier-day-card";
import { SupplierTabs } from "@/components/supplier-tabs";
import { fetchBoardInputs, fetchInspectors, fetchSupplierInputs, saveStock } from "@/lib/api";
import { bangkokDate, isBusinessDate } from "@/lib/dates";
import {
  assembleBoard,
  collectSaveLines,
  dashboardPartLines,
  daySignature,
  omitUnsavedInactiveParts,
  resolveCountTime,
  type SupplierDay,
} from "@/lib/stock";
import type { InspectorRecord, MasterPart } from "@/lib/types";

export function DashboardScreen() {
  const [date, setDate] = useState(bangkokDate);
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const [partQuery, setPartQuery] = useState("");
  const [tab, setTab] = useState("all");
  const [days, setDays] = useState<SupplierDay[]>([]);
  const [parts, setParts] = useState<MasterPart[]>([]);
  const [baselines, setBaselines] = useState<Record<string, string>>({});
  const [inspectors, setInspectors] = useState<InspectorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<Record<string, boolean>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string | null>>({});

  const dirty = days.some((day) => daySignature(day) !== baselines[day.supplierId]);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const boardEpoch = useRef(0);
  dirtyRef.current = dirty;
  savingRef.current = savingId !== null;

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
    let request = 0;

    function load(background: boolean) {
      if (background && (dirtyRef.current || savingRef.current)) return;
      const token = ++request;
      const epoch = boardEpoch.current;
      if (!background) {
        setLoading(true);
        setError(null);
      }
      Promise.all([fetchBoardInputs(date), fetchInspectors(true)])
        .then(([inputs, inspectorRows]) => {
          if (cancelled || token !== request || boardEpoch.current !== epoch) return;
          if (background && (dirtyRef.current || savingRef.current)) return;
          const nextDays = assembleBoard(inputs.suppliers, inputs.parts, inputs.entries);
          setParts(inputs.parts);
          setDays(nextDays);
          setBaselines(Object.fromEntries(nextDays.map((day) => [day.supplierId, daySignature(day)])));
          setInspectors(inspectorRows.filter((inspector) => inspector.isActive));
          if (!background) {
            setConflicts({});
            setRowErrors({});
            setSavedId(null);
          }
        })
        .catch((err: unknown) => {
          if (!cancelled && token === request && !background) {
            setError(err instanceof Error ? err.message : "Could not load stock.");
          }
        })
        .finally(() => {
          if (!cancelled && token === request && !background) setLoading(false);
        });
    }

    load(false);

    function onVisible() {
      if (document.visibilityState === "hidden") return;
      load(true);
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [date]);

  useEffect(() => {
    if (tab !== "all" && !days.some((day) => day.supplierId === tab)) {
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
    return days.filter((day) => day.supplierId === tab);
  }, [days, tab]);

  async function reloadSupplier(supplierId: string) {
    boardEpoch.current += 1;
    const inputs = await fetchSupplierInputs(supplierId, date);
    setParts((current) => [
      ...current.filter((part) => part.supplierId !== supplierId),
      ...inputs.parts,
    ]);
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
    const inspectorName = day.inspectorName.trim();
    const inspectorSelected = inspectorName !== "" && inspectors.some((inspector) => inspector.name === inspectorName);
    if (!inspectorSelected) return;
    const collected = collectSaveLines(day);
    if (!collected.ok) {
      setRowErrors((current) => ({ ...current, [supplierId]: collected.message }));
      return;
    }
    boardEpoch.current += 1;
    const countTime = resolveCountTime(day.countTime);
    if (countTime !== day.countTime) {
      setDays((current) => current.map((item) => (item.supplierId === supplierId ? { ...item, countTime } : item)));
    }
    setSavingId(supplierId);
    setRowErrors((current) => ({ ...current, [supplierId]: null }));
    try {
      const fresh = await fetchSupplierInputs(supplierId, date);
      const inactiveIds = new Set(fresh.parts.filter((part) => !part.isActive).map((part) => part.id));
      const lines = omitUnsavedInactiveParts(collected.lines, day.lines, inactiveIds);
      const result = await saveStock({
        supplierId,
        date,
        expectedUpdatedAt: day.updatedAt,
        inspectorName,
        countTime,
        remark: day.remark,
        lines,
      });
      if (result.conflict) {
        setConflicts((current) => ({ ...current, [supplierId]: true }));
        return;
      }
      await reloadSupplier(supplierId);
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

  return (
    <div className="relative flex flex-col">
      <div className="sticky top-0 z-20 -mx-3 flex flex-col gap-3 bg-paper px-3 py-2 print:static md:-mx-4 md:px-4 lg:flex-row lg:items-end lg:justify-between">
        <h1 className="page-title">
          <ClipboardCheckIcon />
          DAILY STOCK MONITORING
        </h1>
        <div className="w-full lg:w-auto lg:min-w-72">
          <DateBar
            label="Stock Date"
            value={date}
            onChange={requestDate}
            onToday={() => requestDate(bangkokDate())}
          />
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-5">
        <SupplierTabs
          suppliers={days.map((day) => ({ id: day.supplierId, name: day.supplierName }))}
          activeId={tab}
          onSelect={setTab}
        />

        <label className="field search-full">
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

        {!loading && tab === "all" && days.length === 0 ? (
          <p className="card">No suppliers yet. Add one in Supplier & Part Management.</p>
        ) : null}

        {visibleDays.map((day) => {
          // The grid drops inactive masters. day.lines stays complete so Save still sends a snapshotted row.
          const lines = dashboardPartLines(day.lines, parts);
          const entryDay = {
            ...day,
            lines,
            drafts: Object.fromEntries(lines.map((line) => [line.key, day.drafts[line.key] ?? ""])),
          };
          return (
            <SupplierDayCard
              key={day.supplierId}
              day={entryDay}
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
              onInspector={(name) => {
                patchDay(day.supplierId, (current) => ({ ...current, inspectorName: name }));
                setRowErrors((current) => ({ ...current, [day.supplierId]: null }));
              }}
              onCountTime={(value) => patchDay(day.supplierId, (current) => ({ ...current, countTime: value }))}
              onRemark={(value) => patchDay(day.supplierId, (current) => ({ ...current, remark: value }))}
              onSave={() => void save(day.supplierId)}
              onReload={() => void reloadSupplier(day.supplierId)}
            />
          );
        })}
      </div>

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
