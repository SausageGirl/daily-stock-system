"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { DateBar } from "@/components/date-bar";
import { ReportBlocks } from "@/components/report-blocks";
import { StockTable } from "@/components/stock-table";
import { fetchBoardInputs, fetchRevisions, type RevisionRecord } from "@/lib/api";
import { bangkokDate, formatBangkokDateTime, formatBusinessDate, isBusinessDate } from "@/lib/dates";
import { QTY_RULE, assembleBoard, filterPartLines, normalizeCountTime, type SupplierDay } from "@/lib/stock";
import { applyPartQuery, buildReportBlocks } from "@/lib/report-view";

export function HistoryScreen({
  initialDate,
  initialSupplier,
  openRevisions,
}: {
  initialDate: string;
  initialSupplier: string;
  openRevisions: boolean;
}) {
  const [date, setDate] = useState(isBusinessDate(initialDate) ? initialDate : bangkokDate());
  const [compareDate, setCompareDate] = useState("");
  const [supplierId, setSupplierId] = useState(initialSupplier);
  const [partQuery, setPartQuery] = useState("");
  const [days, setDays] = useState<SupplierDay[]>([]);
  const [compareDays, setCompareDays] = useState<SupplierDay[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<RevisionRecord[] | null>(null);
  const [revisionError, setRevisionError] = useState<string | null>(null);
  const [openRevision, setOpenRevision] = useState<string | null>(null);
  const [showRevisions, setShowRevisions] = useState(openRevisions);
  const revisionToken = useRef(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setRevisions(null);
    revisionToken.current += 1;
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
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load history.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [date, compareDate]);

  const compareOn = isBusinessDate(compareDate) && compareDate !== date;
  const selected = days.find((day) => day.supplierId === supplierId) ?? null;
  const scopedDays = supplierId ? days.filter((day) => day.supplierId === supplierId) : days;
  const scopedCompare = compareDays
    ? supplierId
      ? compareDays.filter((day) => day.supplierId === supplierId)
      : compareDays
    : null;

  const blocks = useMemo(() => {
    if (compareOn && !supplierId) return [];
    return buildReportBlocks({
      days: scopedDays,
      compareDays: compareOn ? scopedCompare : null,
      dateLabel: formatBusinessDate(date),
      compareDateLabel: compareOn ? formatBusinessDate(compareDate) : null,
    });
  }, [compareOn, compareDate, date, scopedCompare, scopedDays, supplierId]);

  const visible = applyPartQuery(blocks, partQuery, "partNo");
  const labels = compareOn
    ? { a: formatBusinessDate(date), b: formatBusinessDate(compareDate) }
    : undefined;

  async function loadRevisions(entryId: string | null) {
    const token = ++revisionToken.current;
    if (!entryId) {
      setRevisions([]);
      setShowRevisions(true);
      return;
    }
    setRevisionError(null);
    try {
      const rows = await fetchRevisions(entryId);
      if (token !== revisionToken.current) return;
      setRevisions(rows);
      setShowRevisions(true);
    } catch (err: unknown) {
      if (token !== revisionToken.current) return;
      setRevisionError(err instanceof Error ? err.message : "Could not load saves.");
    }
  }

  useEffect(() => {
    if (!openRevisions || !selected?.entryId) return;
    const token = ++revisionToken.current;
    const entryId = selected.entryId;
    void fetchRevisions(entryId)
      .then((rows) => {
        if (token !== revisionToken.current) return;
        setRevisions(rows);
        setShowRevisions(true);
      })
      .catch((err: unknown) => {
        if (token !== revisionToken.current) return;
        setRevisionError(err instanceof Error ? err.message : "Could not load saves.");
      });
  }, [openRevisions, selected?.entryId]);

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h1 className="section-title">Stock History</h1>
        <p className="legend mt-1">{QTY_RULE}</p>
      </div>
      <div className="no-print flex flex-wrap gap-4">
        <DateBar label="Date" value={date} onChange={(value) => isBusinessDate(value) && setDate(value)} />
        <DateBar
          label="Compare with"
          value={compareDate}
          onChange={(value) => setCompareDate(value)}
        />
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
      {compareOn && !supplierId ? (
        <p className="notice">Choose one supplier to compare two dates. Part numbers repeat inside Ducksung, so lines are matched by the saved part row.</p>
      ) : null}
      {error ? (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      ) : null}
      {loading ? <p>Loading history…</p> : null}
      {!loading && !(compareOn && !supplierId) && visible.length === 0 ? (
        <p className="card">{partQuery.trim() ? "No parts match." : "Nothing to show for this date."}</p>
      ) : null}
      {!loading && !(compareOn && !supplierId) && visible.length > 0 ? (
        <ReportBlocks blocks={visible} labels={labels} />
      ) : null}

      {supplierId ? (
        <section className="card no-print flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-semibold">Saves</h2>
            <button type="button" className="btn" onClick={() => void loadRevisions(selected?.entryId ?? null)}>
              View saves
            </button>
          </div>
          <p className="legend">Each save keeps who saved it, when, and the quantities at that save.</p>
          {revisionError ? (
            <p className="notice notice-error" role="alert">
              {revisionError}
            </p>
          ) : null}
          {showRevisions && revisions && revisions.length === 0 ? <p>No saves for this supplier on this date.</p> : null}
          {showRevisions && revisions && revisions.length > 0 ? (
            <ol className="flex flex-col gap-3">
              {revisions.map((revision) => (
                <li key={revision.id} className="rounded-lg border border-line p-3">
                  <p className="font-semibold">{formatBangkokDateTime(revision.savedAt)}</p>
                  <p>Saved by {revision.actorUsername || "Unknown account"}</p>
                  <p>Updated by {revision.inspectorName || "Not set"}</p>
                  <p>Update time {normalizeCountTime(revision.countTime) || "Not set"}</p>
                  <p>Remark {revision.remark || "None"}</p>
                  <button
                    type="button"
                    className="btn btn-small mt-2"
                    onClick={() => setOpenRevision((current) => (current === revision.id ? null : revision.id))}
                  >
                    {openRevision === revision.id ? "Hide quantities" : "Show quantities"}
                  </button>
                  {openRevision === revision.id ? (
                    <div className="mt-3">
                      <StockTable
                        lines={filterPartLines(
                          revision.lines.map((line) => ({
                            key: line.partId ?? `${line.sortOrder}-${line.partNo}`,
                            partNo: line.partNo,
                            partName: line.partName,
                            sectionLabel: line.sectionLabel,
                            qty: line.qty,
                          })),
                          partQuery,
                          "partNo",
                        )}
                      />
                    </div>
                  ) : null}
                </li>
              ))}
            </ol>
          ) : null}
        </section>
      ) : (
        <p className="legend no-print">Select one supplier to open the save history.</p>
      )}
    </div>
  );
}
