import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import type { ReceiptData } from './newReceiptRules';
import {
  escapeHtml,
  feedDurationMs,
  receiptPageHeightMm,
  receiptPdfFileName,
  receiptToHtml,
  shouldPlayPrintAnimation,
  thermalFeedSchedule,
} from './newReceiptPrintRules';
import { buildReceiptPdf, pdfSafeText } from './newReceiptPdf';

// TEST FIXTURE ONLY (never shown in the app): a receipt-shaped object so the builders can be exercised under Node.
const fixture: ReceiptData = {
  orderId: 'test-order-id',
  orderNumber: 'TEST-ORDER-0001',
  invoiceNumber: 'TEST-INV-1',
  orderDate: '2026-12-23T04:42:00.000Z',
  paidAt: '2026-12-23T04:43:00.000Z',
  items: [
    { name: 'Test Pickle <b>One</b>', sizeLabel: '1 kg', quantity: 2, unitPrice: 345, lineTotal: 690 },
    { name: 'Test Pickle With A Fairly Long Name For Wrapping', sizeLabel: '250 g', quantity: 1, unitPrice: 99, lineTotal: 99 },
  ],
  subtotal: 789,
  deliveryCharge: 40,
  discount: 50,
  tax: 67.07,
  total: 846.07,
  promoCode: 'TESTCODE',
  paymentMethod: 'upi',
  paymentStatus: 'PAID',
  transactionId: 'test_txn_123456789',
  saved: false,
  savedAt: null,
};

test('replay rule: plays the first time, not on a return visit, replays on request, never under reduced motion', () => {
  assert.equal(shouldPlayPrintAnimation({ alreadyPlayed: false, reduceMotion: false }), true);
  assert.equal(shouldPlayPrintAnimation({ alreadyPlayed: true, reduceMotion: false }), false);
  assert.equal(shouldPlayPrintAnimation({ alreadyPlayed: true, reduceMotion: false, replayRequested: true }), true);
  assert.equal(shouldPlayPrintAnimation({ alreadyPlayed: false, reduceMotion: true }), false);
  assert.equal(shouldPlayPrintAnimation({ alreadyPlayed: true, reduceMotion: true, replayRequested: true }), false);
});

test('feed schedule advances line by line, ends exactly at the paper length, and takes a few seconds', () => {
  assert.deepEqual(thermalFeedSchedule(0), []);
  const steps = thermalFeedSchedule(520);
  assert.equal(steps[steps.length - 1].to, 520);
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i].to > steps[i - 1].to, 'monotonic');
  const maxStep = Math.max(...steps.map((s, i) => s.to - (i ? steps[i - 1].to : 0)));
  assert.ok(maxStep <= 17, `no jump larger than a line (${maxStep})`);
  const ms = feedDurationMs(steps);
  assert.ok(ms > 3000 && ms < 8000, `slow, cinematic but not tedious (${ms} ms)`);
  assert.equal(steps[steps.length - 1].pause, 0);
});

test('print HTML escapes every database value and contains every required field', () => {
  assert.equal(escapeHtml(`<script>"x"&'y'</script>`), '&lt;script&gt;&quot;x&quot;&amp;&#39;y&#39;&lt;/script&gt;');
  const html = receiptToHtml(fixture);
  assert.doesNotMatch(html, /<b>One<\/b>/, 'product name is escaped, not injected');
  assert.match(html, /Test Pickle &lt;b&gt;One&lt;\/b&gt; \(1 kg\)/);
  for (const needle of [
    'MA INTI PACHALLU',
    'ORDER ID: TEST-ORDER-0001',
    'DATE: 23 DEC 2026 10:12 AM',
    'SUBTOTAL',
    'DELIVERY',
    'DISCOUNT (TESTCODE)',
    'TAX',
    'TOTAL',
    '\u20B9846.07',
    'PAID VIA: UPI',
    'PAID',
    'TRANSACTION ID: test_txn_123456789',
    'Thank You for Ordering!',
    '@page { size: 80mm',
  ]) {
    assert.ok(html.includes(needle), `missing ${needle}`);
  }
  assert.ok((html.match(/<i style=/g) || []).length >= 40, 'barcode bars');
  assert.ok(receiptPageHeightMm(2) > receiptPageHeightMm(1));
});

test('PDF is a valid single 80 mm page that carries the order data and a barcode', async () => {
  const bytes = await buildReceiptPdf(fixture);
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString('latin1'), '%PDF-');
  const doc = await PDFDocument.load(bytes);
  assert.equal(doc.getPageCount(), 1);
  const { width, height } = doc.getPage(0).getSize();
  assert.ok(Math.abs(width - 226.77) < 0.01, 'thermal roll width');
  assert.ok(height >= 240 && height < 900, `page height ${height}`);
  assert.equal(doc.getTitle(), 'Receipt TEST-ORDER-0001');
  assert.ok(bytes.length > 1500);
  if (process.env.WRITE_RECEIPT_PDF) fs.writeFileSync(process.env.WRITE_RECEIPT_PDF, bytes);
});

test('PDF generation survives characters the standard fonts cannot print and a missing optional field', async () => {
  assert.equal(pdfSafeText('Gongura \u2013 Mango \u0C2E\u0C3E'), 'Gongura - Mango ??');
  const bytes = await buildReceiptPdf({ ...fixture, paymentMethod: '', promoCode: null, discount: 0, tax: 0, orderDate: '' });
  assert.equal(Buffer.from(bytes.slice(0, 5)).toString('latin1'), '%PDF-');
  assert.equal(receiptPdfFileName(fixture), 'MA-INTI-PACHALLU-receipt-TEST-ORDER-0001.pdf');
});

const ROOT = path.resolve(__dirname, '..');
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('receipt viewer wiring (static): small black printer, progressive print, buttons only after printing, real actions', () => {
  const screen = read('app/customer/newOrderReceipt.tsx');
  const printer = read('components/customer/newThermalPrinter.tsx');
  const actions = read('services/newReceiptActions.ts');

  // printer + progressive reveal, not a slide of a finished receipt
  assert.match(printer, /thermalFeedSchedule/);
  assert.match(printer, /testID="receipt-thermal-printer"/);
  assert.doesNotMatch(printer, /translateY: paperTranslate/);
  assert.match(printer, /useNativeDriver: false/);

  // three actions, shown only when printing finished
  assert.match(screen, /PRINT RECEIPT/);
  assert.match(screen, /DOWNLOAD RECEIPT/);
  assert.match(screen, /SAVE TO MY ORDERS/);
  assert.match(screen, /const ready = status === 'done'/);
  assert.match(screen, /\{ready && receipt \? \(\s*<Animated\.View[\s\S]{0,400}testID="receipt-actions"/);
  assert.match(screen, /shouldPlayPrintAnimation/);
  assert.match(screen, /REPLAY/);
  assert.match(screen, /isReduceMotionEnabled/);
  assert.match(screen, /saveReceipt\(orderId\)/);
  assert.match(screen, /\/customer\/order\//);

  // real print dialog and real PDF
  assert.match(actions, /buildReceiptPdf/);
  assert.match(actions, /receiptToHtml/);
  assert.match(actions, /application\/pdf/);
  assert.match(actions, /expo-print/);
  assert.match(actions, /expo-sharing/);
  assert.match(actions, /iframe/);

  // data comes from the backend only; no new backend, no hardcoded order data
  assert.match(screen, /fetchReceipt\(orderId\)/);
  for (const src of [screen, printer, actions]) {
    assert.doesNotMatch(src, /express|firebase/i);
    assert.doesNotMatch(src, /razorpay_(secret|key_secret)/i);
  }
});
