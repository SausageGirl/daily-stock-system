import { filterPartLines } from "@/lib/stock";
import type { ReportBlock } from "@/lib/report";

export { buildReportBlocks, blockHeaders, sheetRows } from "@/lib/report";

export function applyPartQuery(
  blocks: ReportBlock[],
  query: string,
  fields: "both" | "partNo",
): ReportBlock[] {
  return blocks.flatMap((block) => {
    const lines = filterPartLines(block.lines, query, fields);
    if (query.trim() && lines.length === 0) return [];
    return [{ ...block, lines }];
  });
}
