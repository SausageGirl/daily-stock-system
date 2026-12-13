import { STOCK_IMAGE_COLUMNS, type StockImageCard, type StockImageRow } from "@/lib/stock-image";

const FONT_STACK_FALLBACK = '"IBM Plex Sans", "IBM Plex Sans Thai", "Noto Sans Thai", Tahoma, sans-serif';

const WIDTH = 720;
const OUTER = 16;
const PAD = 24;
function headerHeight(lineCount: number): number {
  return lineCount <= 2 ? 96 : 118;
}
const TABLE_HEAD = 40;
const SECTION_H = 34;
const PART_MIN = 40;
const LINE_H = 18;
const BOTTOM = 22;
const MAX_CANVAS = 16384;

type MeasuredRow = {
  row: StockImageRow;
  height: number;
  nameLines: string[];
};

function fontFamily(): string {
  if (typeof document === "undefined") return FONT_STACK_FALLBACK;
  const computed = getComputedStyle(document.body).fontFamily;
  return computed || FONT_STACK_FALLBACK;
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  if (!text) return [""];
  const lines: string[] = [];
  let current = "";
  for (const char of text) {
    const next = current + char;
    if (current && ctx.measureText(next).width > maxWidth) {
      lines.push(current);
      current = char;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, 3);
}

function fitLine(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let next = text;
  while (next.length > 1 && ctx.measureText(`${next}…`).width > maxWidth) {
    next = next.slice(0, -1);
  }
  return `${next}…`;
}

function columnWidths(innerW: number) {
  const no = 52;
  const part = 168;
  const qty = 96;
  return { no, part, qty, name: Math.max(80, innerW - no - part - qty) };
}

function measureRows(ctx: CanvasRenderingContext2D, rows: StockImageRow[], font: string, nameWidth: number): MeasuredRow[] {
  ctx.font = `500 14px ${font}`;
  return rows.map((row) => {
    if (row.kind === "section") return { row, height: SECTION_H, nameLines: [] };
    const nameLines = wrapText(ctx, row.partName, nameWidth - 16);
    const height = Math.max(PART_MIN, nameLines.length * LINE_H + 16);
    return { row, height, nameLines };
  });
}

/** Paint one supplier stock card onto a canvas at 2x, ready to save or share. */
export async function renderStockImage(canvas: HTMLCanvasElement, card: StockImageCard): Promise<void> {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const font = fontFamily();
  const innerW = WIDTH - PAD * 2;
  const cols = columnWidths(innerW);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  canvas.width = 16;
  canvas.height = 16;
  const measured = measureRows(ctx, card.rows, font, cols.name);
  const rowsH = measured.reduce((sum, item) => sum + item.height, 0);
  const headingH = headerHeight(card.headerLines.length);
  const logicalHeight = OUTER * 2 + headingH + TABLE_HEAD + rowsH + BOTTOM;
  let scale = 2;
  if (logicalHeight * scale > MAX_CANVAS) scale = Math.max(1, Math.floor(MAX_CANVAS / logicalHeight));
  if (WIDTH * scale > MAX_CANVAS) scale = Math.min(scale, Math.max(1, Math.floor(MAX_CANVAS / WIDTH)));

  canvas.width = WIDTH * scale;
  canvas.height = logicalHeight * scale;
  canvas.style.width = "100%";
  canvas.style.maxWidth = `${WIDTH}px`;
  canvas.style.height = "auto";

  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.fillStyle = "#f3f3f3";
  ctx.fillRect(0, 0, WIDTH, logicalHeight);

  const cardW = WIDTH - OUTER * 2;
  const cardH = logicalHeight - OUTER * 2;
  roundRect(ctx, OUTER, OUTER, cardW, cardH, 18);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e4e4e4";
  ctx.lineWidth = 1;
  ctx.stroke();

  ctx.save();
  roundRect(ctx, OUTER, OUTER, cardW, cardH, 18);
  ctx.clip();
  ctx.fillStyle = "#a50034";
  ctx.fillRect(OUTER, OUTER, cardW, 6);
  ctx.restore();

  const textX = PAD;
  const textMax = WIDTH - PAD * 2;
  const headingStyle =
    card.headerLines.length <= 2
      ? [
          { size: 26, weight: 700, color: "#1c1c1c", y: OUTER + 22 },
          { size: 16, weight: 600, color: "#5e5e5e", y: OUTER + 58 },
        ]
      : [
          { size: 26, weight: 700, color: "#1c1c1c", y: OUTER + 22 },
          { size: 15, weight: 600, color: "#5e5e5e", y: OUTER + 56 },
          { size: 14, weight: 500, color: "#5e5e5e", y: OUTER + 80 },
        ];
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  card.headerLines.forEach((line, index) => {
    const style = headingStyle[index];
    if (!style) return;
    ctx.fillStyle = style.color;
    ctx.font = `${style.weight} ${style.size}px ${font}`;
    ctx.fillText(fitLine(ctx, line, textMax), textX, style.y);
  });

  const tableX = PAD;
  const tableY = OUTER + headingH;
  const tableW = innerW;
  const tableH = TABLE_HEAD + rowsH;

  roundRect(ctx, tableX, tableY, tableW, Math.max(tableH, TABLE_HEAD), 12);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.strokeStyle = "#e4e4e4";
  ctx.stroke();

  ctx.save();
  roundRect(ctx, tableX, tableY, tableW, Math.max(tableH, TABLE_HEAD), 12);
  ctx.clip();
  ctx.fillStyle = "#f6f6f6";
  ctx.fillRect(tableX, tableY, tableW, TABLE_HEAD);
  ctx.restore();

  const noX = tableX + 12;
  const partX = tableX + cols.no;
  const nameX = partX + cols.part;
  const qtyRight = tableX + tableW - 12;
  const headY = tableY + 13;

  ctx.fillStyle = "#5e5e5e";
  ctx.font = `700 12px ${font}`;
  ctx.textBaseline = "top";
  ctx.textAlign = "left";
  ctx.fillText(STOCK_IMAGE_COLUMNS[0], noX, headY);
  ctx.fillText(STOCK_IMAGE_COLUMNS[1], partX, headY);
  ctx.fillText(STOCK_IMAGE_COLUMNS[2], nameX, headY);
  ctx.textAlign = "right";
  ctx.fillText(STOCK_IMAGE_COLUMNS[3], qtyRight, headY);

  let y = tableY + TABLE_HEAD;
  measured.forEach((item, index) => {
    const last = index === measured.length - 1;
    if (item.row.kind === "section") {
      ctx.fillStyle = "#f8eef1";
      ctx.fillRect(tableX + 1, y, tableW - 2, item.height);
      ctx.fillStyle = "#a50034";
      ctx.font = `700 14px ${font}`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(fitLine(ctx, item.row.label, tableW - 24), tableX + 12, y + item.height / 2);
    } else {
      if (!last) {
        ctx.strokeStyle = "#e4e4e4";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tableX, y + item.height);
        ctx.lineTo(tableX + tableW, y + item.height);
        ctx.stroke();
      }

      const mid = y + item.height / 2;
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      ctx.fillStyle = "#5e5e5e";
      ctx.font = `500 14px ${font}`;
      ctx.fillText(String(item.row.no), noX, mid);

      ctx.fillStyle = "#1c1c1c";
      ctx.font = `500 14px ${font}`;
      ctx.fillText(fitLine(ctx, item.row.partNo, cols.part - 12), partX, mid);

      ctx.font = `500 14px ${font}`;
      ctx.textBaseline = "top";
      const nameBlock = item.nameLines.length * LINE_H;
      const nameTop = y + (item.height - nameBlock) / 2;
      item.nameLines.forEach((line, index) => {
        ctx.fillText(line, nameX, nameTop + index * LINE_H);
      });

      ctx.textBaseline = "middle";
      ctx.textAlign = "right";
      ctx.font = `700 15px ${font}`;
      ctx.fillText(item.row.qty, qtyRight, mid);
    }
    y += item.height;
  });
}
