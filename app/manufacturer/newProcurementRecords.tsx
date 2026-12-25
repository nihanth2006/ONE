import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Hero, Loading, MfgPage, Pill, Row, SearchBox, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchProcurementRecords } from '@/services/newMfgRedesignService';

type F = 'all' | 'awaiting' | 'transit' | 'received' | 'closed';

/** Procurement records: one card per procurement ID with quotation, payment, delivery and receipt status kept separate. */
export default function NewProcurementRecordsScreen() {
  const router = useRouter();
  const recs = useAsyncData(fetchProcurementRecords);
  const [f, setF] = useState<F>('all'); const [q, setQ] = useState('');
  const list = useMemo(() => (recs.data ?? []).filter((r) => {
    if (q && !`${r.poNumber} ${r.supplierName} ${r.material}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (f === 'awaiting') return r.status === 'AWAITING_PAYMENT' || r.status === 'CONFIRMED';
    if (f === 'transit') return r.status === 'DISPATCHED';
    if (f === 'received') return r.status === 'PARTIALLY_RECEIVED' || r.status === 'RECEIVED';
    if (f === 'closed') return r.status === 'CLOSED' || r.status === 'CANCELLED';
    return true;
  }), [recs.data, f, q]);
  return (
    <MfgPage title="Procurement Records" state={recs} testID="procurement-records-screen">
      <Hero kicker="SUPPLIER" title="Every procurement, end to end" sub="Payment, dispatch, delivery and receipt are tracked separately for each procurement ID." />
      <SearchBox value={q} onChange={setQ} placeholder="Search procurement ID, supplier or ingredient" />
      <Chips value={f} onChange={setF} options={[{ value: 'all', label: 'All' }, { value: 'awaiting', label: 'Awaiting payment' }, { value: 'transit', label: 'In transit' }, { value: 'received', label: 'Received' }, { value: 'closed', label: 'Closed' }]} />
      {recs.error ? <ErrorBox message={recs.error} onRetry={() => recs.reload(true)} /> : null}
      {recs.loading && !recs.data ? <Loading /> : null}
      {!recs.loading && list.length === 0 ? <Empty icon="folder-open-outline" title="No procurement records" text="Accept a supplier quotation in Business Chat to create one." /> : null}
      {list.map((r) => (
        <Card key={r.id} onPress={() => router.push({ pathname: '/manufacturer/newPurchaseOrderDetails', params: { id: r.id } } as any)} testID={`proc-${r.poNumber}`}>
          <View style={st.head}><Text style={st.title}>{r.poNumber} · {r.material}</Text><Pill label={r.status} /></View>
          <Text style={st.muted}>{r.supplierName} · {fmtQty(r.quantity, r.unit)} @ {money(r.pricePerUnit)}</Text>
          <Row label="Material" value={money(r.materialTotal)} />
          <Row label="Delivery + other charges" value={money(r.deliveryCharge + r.otherCharge)} />
          <Row label="Final payable" value={money(r.totalAmount)} bold />
          <View style={st.pills}>
            <Pill label={r.paymentVerified ? 'Payment verified' : r.paymentStatus === 'PAID' ? 'Payment awaiting verification' : `Payment ${r.paymentStatus.toLowerCase()}`} tone={r.paymentVerified ? 'good' : 'warn'} />
            <Pill label={`Delivered ${fmtQty(r.receivedQty, r.unit)}`} tone="neutral" />
            <Pill label={`Accepted ${fmtQty(r.acceptedQty, r.unit)}`} tone="good" />
            {r.rejectedQty > 0 ? <Pill label={`Rejected / damaged ${fmtQty(r.rejectedQty, r.unit)}`} tone="bad" /> : null}
          </View>
          <Text style={st.muted}>Quotation {r.quotationId ? `${r.quotationId.slice(-8)}${r.quotationVersion ? ` v${r.quotationVersion}` : ''}` : '—'} · Created {fmtDate(r.createdAt)} · Expected {fmtDate(r.expectedDelivery)}</Text>
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
