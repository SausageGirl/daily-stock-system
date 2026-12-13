import type { SheetRow } from "@/lib/report";

function csvCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(rows: SheetRow[]): string {
  const lines = rows.map((row) => {
    if (row.kind === "section") return csvCell(row.text);
    return row.cells.map(csvCell).join(",");
  });
  return `\uFEFF${lines.join("\r\n")}\n`;
}

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function excelCell(value: string, mergeAcross = 0): string {
  const merge = mergeAcross > 0 ? ` ss:MergeAcross="${mergeAcross}"` : "";
  if (value !== "" && /^-?\d+$/.test(value)) {
    return `<Cell${merge}><Data ss:Type="Number">${value}</Data></Cell>`;
  }
  return `<Cell${merge}><Data ss:Type="String">${xmlEscape(value)}</Data></Cell>`;
}

/** SpreadsheetML that Excel and LibreOffice open. */
export function toExcelXml(rows: SheetRow[]): string {
  const width = rows.reduce((max, row) => {
    if (row.kind === "section") return Math.max(max, 1);
    return Math.max(max, row.cells.length);
  }, 1);

  const body = rows
    .map((row) => {
      if (row.kind === "section") {
        return `<Row>${excelCell(row.text, Math.max(width - 1, 0))}</Row>`;
      }
      return `<Row>${row.cells.map((cell) => excelCell(cell)).join("")}</Row>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
<Worksheet ss:Name="Stock">
<Table>${body}</Table>
</Worksheet>
</Workbook>`;
}

export function downloadText(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
