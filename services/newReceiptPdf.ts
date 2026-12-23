// MA INTI PACHALLU - receipt PDF. Built with pdf-lib (pure JavaScript), so the same bytes are produced on web, iOS and
// Android. 80 mm thermal-roll page, monospace, same rows as the on-screen receipt. Every value comes from ReceiptData.
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import {
  formatReceiptDateTime,
  formatReceiptMoney,
  receiptBarcodeBars,
  receiptItemLabel,
  receiptPaymentMethodLabel,
  receiptSummaryRows,
  type ReceiptData,
} from './newReceiptRules';

const PAGE_W = 226.77; // 80 mm
const MARGIN = 14;
const SIZE = 9;
const CELL = SIZE * 0.6; // Courier advance width
const COLS = Math.floor((PAGE_W - MARGIN * 2) / CELL); // 36 characters per line
const LINE = 12.4;
const INK = rgb(0.07, 0.07, 0.07);
const SOFT = rgb(0.27, 0.27, 0.27);

// The standard PDF fonts cannot encode the rupee sign, so it is drawn as a vector glyph in one character cell.
const RUPEE = '\u20B9';
const RUPEE_PATH = 'M1 1 H9 M1 4.4 H9 M2.4 1 C8.6 1 8.6 8.2 2.4 8.2 H1.4 M1.6 8.2 L7.2 13.6';

/** Keeps only characters the standard fonts can print (keeps the rupee sign for the vector glyph). */
export function pdfSafeText(input: unknown): string {
  return String(input ?? '')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[^\x20-\x7E\u20B9]/g, '?')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Characters this receipt prints (used by tests and to size lines). */
export function pdfColumns(): number {
  return COLS;
}

type Op = (page: PDFPage, fonts: { regular: PDFFont; bold: PDFFont }, top: number, height: number) => void;

function wrap(text: string, max: number): string[] {
  const words = pdfSafeText(text).split(' ').filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const word of words) {
    let w = word;
    while (w.length > max) {
      if (cur) {
        lines.push(cur);
        cur = '';
      }
      lines.push(w.slice(0, max));
      w = w.slice(max);
    }
    if (!cur) cur = w;
    else if (cur.length + 1 + w.length <= max) cur += ` ${w}`;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Draws a string at (x, baseline). A rupee sign inside the string is drawn as a vector glyph. */
function drawLine(page: PDFPage, font: PDFFont, text: string, x: number, y: number, size = SIZE, bold = false): void {
  const safe = pdfSafeText(text);
  let cursor = x;
  const cell = size * 0.6;
  let run = '';
  const flush = () => {
    if (run) {
      page.drawText(run, { x: cursor, y, size, font, color: INK });
      cursor += run.length * cell;
      run = '';
    }
  };
  for (const ch of safe) {
    if (ch === RUPEE) {
      flush();
      const scale = (size * 0.68) / 14;
      page.drawSvgPath(RUPEE_PATH, {
        x: cursor + cell * 0.1,
        y: y + size * 0.78,
        scale,
        borderWidth: bold ? 1.25 : 0.85,
        borderColor: INK,
      });
      cursor += cell;
    } else {
      run += ch;
    }
  }
  flush();
}

function textWidth(text: string, size = SIZE): number {
  return pdfSafeText(text).length * size * 0.6;
}

export async function buildReceiptPdf(receipt: ReceiptData): Promise<Uint8Array> {
  const ops: Op[] = [];
  let y = 16; // distance from the top of the page
  const lead = (h: number) => {
    y += h;
  };
  const left = (text: string, opts: { bold?: boolean; size?: number } = {}) => {
    const at = y;
    const size = opts.size ?? SIZE;
    ops.push((page, f, _t, H) => drawLine(page, opts.bold ? f.bold : f.regular, text, MARGIN, H - at - size, size, !!opts.bold));
  };
  const center = (text: string, opts: { bold?: boolean; size?: number } = {}) => {
    const at = y;
    const size = opts.size ?? SIZE;
    const w = textWidth(text, size);
    ops.push((page, f, _t, H) =>
      drawLine(page, opts.bold ? f.bold : f.regular, text, (PAGE_W - w) / 2, H - at - size, size, !!opts.bold)
    );
  };
  const pair = (leftText: string, rightText: string, opts: { bold?: boolean; size?: number } = {}) => {
    const at = y;
    const size = opts.size ?? SIZE;
    const w = textWidth(rightText, size);
    ops.push((page, f, _t, H) => {
      const font = opts.bold ? f.bold : f.regular;
      drawLine(page, font, leftText, MARGIN, H - at - size, size, !!opts.bold);
      drawLine(page, font, rightText, PAGE_W - MARGIN - w, H - at - size, size, !!opts.bold);
    });
  };
  const rule = () => {
    const at = y + 3;
    ops.push((page, _f, _t, H) =>
      page.drawLine({
        start: { x: MARGIN, y: H - at },
        end: { x: PAGE_W - MARGIN, y: H - at },
        thickness: 0.7,
        color: SOFT,
        dashArray: [2.6, 2.2],
      })
    );
    lead(9);
  };

  // Brand and small jar mark.
  {
    const at = y;
    ops.push((page, _f, _t, H) => {
      const cx = PAGE_W / 2;
      const top = H - at;
      page.drawRectangle({ x: cx - 8, y: top - 6, width: 16, height: 6, borderWidth: 1, borderColor: INK });
      page.drawRectangle({ x: cx - 11, y: top - 24, width: 22, height: 19, borderWidth: 1, borderColor: INK });
      page.drawRectangle({ x: cx - 5, y: top - 19, width: 10, height: 8, borderWidth: 0.8, borderColor: INK });
    });
    lead(30);
  }
  center('MA INTI PACHALLU', { bold: true, size: 11.5 });
  lead(15);
  center('Homemade Pickles');
  lead(LINE);
  rule();

  for (const row of wrap(`ORDER ID: ${receipt.orderNumber}`, COLS)) {
    left(row);
    lead(LINE);
  }
  const when = formatReceiptDateTime(receipt.orderDate);
  if (when) {
    left(`DATE: ${when}`);
    lead(LINE);
  }
  rule();

  // Items: name wraps, QTY and PRICE columns stay right.
  pair('ITEM', `${'QTY'.padStart(3)} ${'PRICE'.padStart(9)}`, { bold: true });
  lead(LINE);
  rule();
  for (const item of receipt.items) {
    const price = formatReceiptMoney(item.lineTotal);
    const right = `${String(item.quantity).padStart(3)} ${price.padStart(9)}`;
    const room = COLS - right.length - 1;
    const rows = wrap(receiptItemLabel(item), room);
    rows.forEach((row, i) => {
      if (i === 0) pair(row, right);
      else left(row);
      lead(LINE);
    });
    lead(1.5);
  }
  rule();
  for (const row of receiptSummaryRows(receipt)) {
    pair(row.label, row.value);
    lead(LINE);
  }
  rule();
  pair('TOTAL', formatReceiptMoney(receipt.total), { bold: true, size: 12 });
  lead(17);
  rule();

  const method = receiptPaymentMethodLabel(receipt.paymentMethod);
  if (method) {
    left(`PAID VIA: ${method.toUpperCase()}`);
    lead(LINE);
  }
  {
    const at = y;
    ops.push((page, f, _t, H) => {
      const baseline = H - at - SIZE;
      drawLine(page, f.regular, 'STATUS:', MARGIN, baseline);
      const bw = textWidth('PAID', 9.5) + 14;
      const bx = PAGE_W - MARGIN - bw;
      page.drawRectangle({ x: bx, y: baseline - 3.2, width: bw, height: 14, borderWidth: 1, borderColor: INK });
      drawLine(page, f.bold, 'PAID', bx + 7, baseline, 9.5, true);
    });
    lead(19);
  }
  for (const row of wrap(`TRANSACTION ID: ${receipt.transactionId}`, COLS)) {
    left(row, { size: 8 });
    lead(10.5);
  }

  // Barcode (decorative bars derived from the order number; the real number is printed under it).
  lead(8);
  {
    const at = y;
    const bars = receiptBarcodeBars(receipt.orderNumber);
    const unit = 1.05;
    const total = bars.reduce((s, w, i) => s + w * unit + (i % 2 === 0 ? 0.9 : 0.6), 0);
    ops.push((page, _f, _t, H) => {
      let x = (PAGE_W - total) / 2;
      const base = H - at - 34;
      bars.forEach((w, i) => {
        page.drawRectangle({ x, y: base, width: w * unit, height: 34, color: INK });
        x += w * unit + (i % 2 === 0 ? 0.9 : 0.6);
      });
    });
    lead(40);
  }
  center(receipt.orderNumber, { size: 8.5 });
  lead(LINE + 6);
  center('Thank You for Ordering!');
  lead(LINE);
  center('MA INTI PACHALLU', { size: 8.5 });
  lead(LINE + 6);

  // Torn paper edge.
  {
    const at = y;
    ops.push((page, _f, _t, H) => {
      const tooth = 7;
      const top = H - at;
      for (let x = 0; x < PAGE_W; x += tooth * 2) {
        page.drawLine({ start: { x, y: top }, end: { x: x + tooth, y: top - 5 }, thickness: 0.7, color: SOFT });
        page.drawLine({ start: { x: x + tooth, y: top - 5 }, end: { x: x + tooth * 2, y: top }, thickness: 0.7, color: SOFT });
      }
    });
    lead(12);
  }

  const height = Math.max(240, Math.ceil(y));
  const doc = await PDFDocument.create();
  doc.setTitle(`Receipt ${pdfSafeText(receipt.orderNumber)}`);
  doc.setAuthor('MA INTI PACHALLU');
  doc.setSubject(`Receipt for order ${pdfSafeText(receipt.orderNumber)}`);
  doc.setProducer('MA INTI PACHALLU');
  doc.setCreator('MA INTI PACHALLU');
  const page = doc.addPage([PAGE_W, height]);
  const fonts = {
    regular: await doc.embedFont(StandardFonts.Courier),
    bold: await doc.embedFont(StandardFonts.CourierBold),
  };
  ops.forEach((op) => op(page, fonts, 0, height));
  return doc.save();
}
