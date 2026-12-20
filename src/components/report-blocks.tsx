import React from "react";
import { StockTable } from "@/components/stock-table";
import { blockHeaders, type ReportBlock } from "@/lib/report";
import { reportImageHeader } from "@/lib/stock-image";

export function ReportBlocks({
  blocks,
  labels,
  dateLabel,
}: {
  blocks: ReportBlock[];
  labels?: { a: string; b: string };
  /** Selected stock date. When set, the report identity is exactly two lines. */
  dateLabel?: string;
}) {
  if (blocks.length === 0) return null;
  return (
    <div className="flex flex-col gap-5">
      {blocks.map((block) => {
        const identity = dateLabel ? reportImageHeader(block.supplierName, dateLabel, block.updatedBy) : null;
        return (
          <section key={block.supplierId} className="card flex flex-col gap-3">
            {identity ? (
              <>
                <h2 className="vendor-heading">{identity[0]}</h2>
                <p className="updated-by">{identity[1]}</p>
              </>
            ) : (
              <>
                <h2 className="vendor-heading">{block.supplierName}</h2>
                <dl className="grid gap-2 sm:grid-cols-2">
                  {block.meta.map((item) => (
                    <div key={`${block.supplierId}-${item.label}`}>
                      <dt className="meta-label">{item.label}</dt>
                      <dd>{item.value}</dd>
                    </div>
                  ))}
                </dl>
              </>
            )}
            {block.lines.length === 0 ? (
              <p className="legend">No parts for this supplier.</p>
            ) : (
              <StockTable
                title={block.supplierName}
                lines={block.lines.map((line) => ({
                  key: line.key,
                  partNo: line.partNo,
                  partName: line.partName,
                  sectionLabel: line.sectionLabel,
                  qty: line.qty,
                  qtyB: line.qtyB,
                }))}
                compareLabels={block.compared ? labels ?? null : null}
              />
            )}
            <p className="sr-only">{blockHeaders(block.compared, labels).join(", ")}</p>
          </section>
        );
      })}
    </div>
  );
}
