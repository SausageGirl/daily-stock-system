import React, { Fragment, type KeyboardEvent } from "react";
import { filterPartLines, groupBySection, qtyText, STOCK_COLUMNS } from "@/lib/stock";

export type TableLine = {
  key: string;
  partNo: string;
  partName: string;
  sectionLabel: string | null;
  qty: number | null;
  qtyB?: number | null;
};

export function StockTable({
  lines,
  title,
  editable = false,
  disabled = false,
  drafts,
  onDraft,
  compareLabels = null,
  filterQuery = "",
  searchFields = "both",
}: {
  lines: TableLine[];
  title?: string;
  editable?: boolean;
  disabled?: boolean;
  drafts?: Record<string, string>;
  onDraft?: (key: string, value: string) => void;
  compareLabels?: { a: string; b: string } | null;
  filterQuery?: string;
  searchFields?: "both" | "partNo";
}) {
  const visible = filterPartLines(lines, filterQuery, searchFields);
  const headers = compareLabels
    ? [
        STOCK_COLUMNS[0],
        STOCK_COLUMNS[1],
        STOCK_COLUMNS[2],
        `Stock Qty (${compareLabels.a})`,
        `Stock Qty (${compareLabels.b})`,
      ]
    : [...STOCK_COLUMNS];
  const groups = groupBySection(visible);
  let number = 0;

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const root = event.currentTarget.closest("table");
    const inputs = root
      ? Array.from(root.querySelectorAll<HTMLInputElement>("input[data-qty='1']"))
      : [];
    const index = inputs.indexOf(event.currentTarget);
    const next = inputs[index + 1];
    if (!next) return;
    next.focus();
    next.select();
  }

  return (
    <div className="stock-wrap">
      <table className="stock-table" data-testid="stock-table">
        {title ? <caption className="sr-only">{title}</caption> : null}
        <thead>
          <tr>
            {headers.map((header) => (
              <th key={header} className={header.startsWith("Stock Qty") ? "qty" : header === "No." ? "col-no" : undefined} scope="col">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.length === 0 ? (
            <tr>
              <td colSpan={headers.length} className="text-muted">
                No parts match.
              </td>
            </tr>
          ) : (
            groups.map((group) => (
              <Fragment key={`${group.section ?? "none"}-${group.lines[0]?.key ?? "empty"}`}>
                {group.section ? (
                  <tr className="section-row">
                    <th colSpan={headers.length} scope="colgroup">
                      {group.section}
                    </th>
                  </tr>
                ) : null}
                {group.lines.map((line) => {
                  number += 1;
                  const draft = drafts?.[line.key] ?? qtyText(line.qty);
                  const rowNumber = number;
                  return (
                    <tr key={line.key}>
                      <td className="col-no" data-col="no">
                        {rowNumber}
                      </td>
                      <td className="part-no">{line.partNo}</td>
                      <td className="part-name">{line.partName}</td>
                      <td className={line.qty === null && !editable ? "qty qty-missing" : "qty"}>
                        {editable ? (
                          <input
                            id={`qty-${line.key}`}
                            className={draft === "" ? "qty-input is-empty" : "qty-input"}
                            data-qty="1"
                            inputMode="numeric"
                            aria-label={`Stock quantity for ${line.partNo}`}
                            disabled={disabled}
                            value={draft}
                            onChange={(event) => onDraft?.(line.key, event.target.value)}
                            onFocus={(event) => event.currentTarget.select()}
                            onKeyDown={onKeyDown}
                          />
                        ) : (
                          qtyText(line.qty)
                        )}
                      </td>
                      {compareLabels ? (
                        <td className={line.qtyB == null ? "qty qty-missing" : "qty"}>{qtyText(line.qtyB ?? null)}</td>
                      ) : null}
                    </tr>
                  );
                })}
              </Fragment>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
