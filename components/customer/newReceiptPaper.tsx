import React from 'react';
import { Platform, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import { NewNoTheme } from '@/theme/newNoTheme';
import {
  formatReceiptDateTime,
  formatReceiptMoney,
  receiptBarcodeBars,
  receiptItemLabel,
  receiptPaymentMethodLabel,
  receiptSummaryRows,
  type ReceiptData,
} from '@/services/newReceiptRules';

export const RECEIPT_PAPER_COLOR = '#FBFBF6';
const INK = '#161616';
const INK_SOFT = '#4A4A46';

const MONO = Platform.select({
  ios: 'Courier New',
  android: 'monospace',
  default: 'ui-monospace, SFMono-Regular, Menlo, Consolas, "Courier New", monospace',
}) as string;

function Dashes() {
  // Drawn as small bars (not text) so the line is identical on web, iOS and Android and is never ellipsised.
  return (
    <View style={styles.dashes} accessibilityElementsHidden importantForAccessibility="no">
      {Array.from({ length: 64 }).map((_, i) => (
        <View key={i} style={styles.dash} />
      ))}
    </View>
  );
}

function Jar() {
  return (
    <View style={styles.jar} accessibilityElementsHidden importantForAccessibility="no">
      <View style={styles.jarLid} />
      <View style={styles.jarBody}>
        <View style={styles.jarLabel} />
      </View>
    </View>
  );
}

function ZigZagEdge({ width }: { width: number }) {
  const tooth = 12;
  const count = Math.ceil(width / tooth) + 1;
  return (
    <View style={styles.zigzag} accessibilityElementsHidden importantForAccessibility="no">
      {Array.from({ length: count }).map((_, i) => (
        <View key={i} style={styles.tooth} />
      ))}
    </View>
  );
}

/**
 * The printed bill. Everything on it comes from the receipt object; nothing is hardcoded.
 * Wrapped in NewNoTheme: paper stays white in dark mode, like a real receipt.
 */
function NewReceiptPaperImpl({ receipt, width }: { receipt: ReceiptData; width: number }) {
  const bars = receiptBarcodeBars(receipt.orderNumber);
  const when = formatReceiptDateTime(receipt.orderDate);
  const method = receiptPaymentMethodLabel(receipt.paymentMethod);

  return (
    <NewNoTheme>
      <View style={{ width }} testID="receipt-paper">
        <View style={styles.paper}>
          <View style={styles.header}>
            <Jar />
            <View style={styles.headerText}>
              <Text style={styles.brand}>MA INTI PACHALLU</Text>
              <View style={styles.subRow}>
                <Ionicons name="leaf-outline" size={13} color={INK} />
                <Text style={styles.sub}>Homemade Pickles</Text>
                <Ionicons name="leaf-outline" size={13} color={INK} style={styles.leafFlip} />
              </View>
            </View>
          </View>

          <Dashes />
          <View style={styles.metaRow}>
            <Text style={styles.meta}>ORDER ID: {receipt.orderNumber}</Text>
          </View>
          {when ? (
            <View style={styles.metaRow}>
              <Text style={styles.meta}>DATE: {when}</Text>
            </View>
          ) : null}
          <Dashes />

          <View style={styles.tableHead}>
            <Text style={[styles.th, styles.colItem]}>ITEM</Text>
            <Text style={[styles.th, styles.colQty]}>QTY</Text>
            <Text style={[styles.th, styles.colPrice]}>PRICE</Text>
          </View>
          <Dashes />

          {receipt.items.map((item, index) => (
            <View key={`${item.name}-${item.sizeLabel}-${index}`} style={styles.itemRow}>
              <Text style={[styles.td, styles.colItem]}>{receiptItemLabel(item)}</Text>
              <Text style={[styles.td, styles.colQty]}>{item.quantity}</Text>
              <Text style={[styles.td, styles.colPrice]}>{formatReceiptMoney(item.lineTotal)}</Text>
            </View>
          ))}

          <Dashes />
          {receiptSummaryRows(receipt).map((row) => (
            <View key={row.key} style={styles.sumRow}>
              <Text style={styles.sumLabel}>{row.label}</Text>
              <Text style={styles.sumValue}>{row.value}</Text>
            </View>
          ))}
          <Dashes />

          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>TOTAL</Text>
            <Text style={styles.totalValue}>{formatReceiptMoney(receipt.total)}</Text>
          </View>
          <Dashes />

          {method ? (
            <View style={styles.payRow}>
              <Text style={styles.meta}>PAID VIA: {method.toUpperCase()}</Text>
            </View>
          ) : null}
          <View style={styles.payRow}>
            <Text style={styles.meta}>STATUS:</Text>
            <View style={styles.paidBox}>
              <Text style={styles.paidText}>PAID</Text>
            </View>
          </View>
          <Text style={styles.txn} selectable>
            TRANSACTION ID: {receipt.transactionId}
          </Text>

          <View style={styles.barcode} accessibilityElementsHidden importantForAccessibility="no">
            {bars.map((w, i) => (
              <View key={i} style={[styles.bar, { width: w * 1.6, marginRight: i % 2 === 0 ? 1.4 : 1 }]} />
            ))}
          </View>
          <Text style={styles.barcodeNumber}>{receipt.orderNumber}</Text>

          <View style={styles.thanksRow}>
            <Ionicons name="leaf-outline" size={14} color={INK} />
            <Text style={styles.thanks}>Thank You for Ordering!</Text>
            <Ionicons name="leaf-outline" size={14} color={INK} style={styles.leafFlip} />
          </View>
          <Text style={styles.thanksBrand}>MA INTI PACHALLU</Text>
        </View>
        <ZigZagEdge width={width} />
      </View>
    </NewNoTheme>
  );
}

export const NewReceiptPaper = React.memo(NewReceiptPaperImpl);
export default NewReceiptPaper;

const styles = StyleSheet.create({
  paper: {
    backgroundColor: RECEIPT_PAPER_COLOR,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 14,
  },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginBottom: 6 },
  headerText: { alignItems: 'flex-start' },
  brand: { fontFamily: MONO, fontWeight: '800', fontSize: 15, letterSpacing: 0.4, color: INK },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  sub: { fontFamily: MONO, fontSize: 12, color: INK },
  leafFlip: { transform: [{ scaleX: -1 }] },
  jar: { alignItems: 'center', width: 34 },
  jarLid: { width: 24, height: 7, borderWidth: 1.6, borderColor: INK, borderRadius: 2, backgroundColor: RECEIPT_PAPER_COLOR },
  jarBody: {
    width: 32,
    height: 30,
    marginTop: -1,
    borderWidth: 1.6,
    borderColor: INK,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jarLabel: { width: 14, height: 8, borderWidth: 1.2, borderColor: INK, borderRadius: 2 },
  dashes: { flexDirection: 'row', overflow: 'hidden', height: 2, marginVertical: 6 },
  dash: { width: 5, height: 1.4, marginRight: 4, backgroundColor: INK_SOFT },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 1.5 },
  meta: { fontFamily: MONO, fontSize: 11, color: INK, letterSpacing: 0.2 },
  tableHead: { flexDirection: 'row', alignItems: 'center' },
  th: { fontFamily: MONO, fontWeight: '800', fontSize: 11, color: INK },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 3 },
  td: { fontFamily: MONO, fontSize: 11.5, color: INK },
  colItem: { flex: 1, paddingRight: 6 },
  colQty: { width: 34, textAlign: 'center' },
  colPrice: { width: 78, textAlign: 'right' },
  sumRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 2 },
  sumLabel: { fontFamily: MONO, fontSize: 11.5, color: INK },
  sumValue: { fontFamily: MONO, fontSize: 11.5, color: INK },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 3 },
  totalLabel: { fontFamily: MONO, fontWeight: '900', fontSize: 18, color: INK },
  totalValue: { fontFamily: MONO, fontWeight: '900', fontSize: 20, color: INK },
  payRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  paidBox: { borderWidth: 1.4, borderColor: INK, borderRadius: 6, paddingHorizontal: 12, paddingVertical: 2 },
  paidText: { fontFamily: MONO, fontWeight: '800', fontSize: 12, color: INK },
  txn: { fontFamily: MONO, fontSize: 10, color: INK, marginTop: 3 },
  barcode: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', height: 42, marginTop: 12, overflow: 'hidden' },
  bar: { height: 42, backgroundColor: INK },
  barcodeNumber: { fontFamily: MONO, fontSize: 11, color: INK, textAlign: 'center', letterSpacing: 2, marginTop: 4 },
  thanksRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 },
  thanks: { fontFamily: MONO, fontSize: 12.5, color: INK },
  thanksBrand: { fontFamily: MONO, fontSize: 11, color: INK, textAlign: 'center', marginTop: 3, letterSpacing: 1 },
  zigzag: { flexDirection: 'row', overflow: 'hidden', height: 8, backgroundColor: 'transparent' },
  tooth: {
    width: 0,
    height: 0,
    borderLeftWidth: 6,
    borderRightWidth: 6,
    borderTopWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: RECEIPT_PAPER_COLOR,
  },
});
