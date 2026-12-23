import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Grid, Hero, Loading, MfgPage, Pill, Row, SearchBox, Stat, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchSupplierPayments, paymentLabel } from '@/services/newMfgRedesignService';

type F = 'all' | 'paid' | 'pending' | 'failed';

/** Supplier payments. A payment counts as successful only when the server has verified Razorpay's signature; the app never trusts a client callback. */
export default function NewSupplierPaymentsScreen() {
  const pays = useAsyncData(fetchSupplierPayments);
  const [f, setF] = useState<F>('all'); const [q, setQ] = useState('');
  const list = useMemo(() => (pays.data ?? []).filter((p) => {
    if (q && !`${p.supplierName} ${p.productName} ${p.quotationId ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (f === 'paid') return p.status === 'PAID' && p.verified;
    if (f === 'pending') return ['CREATED', 'PENDING', 'AUTHORIZED'].includes(p.status) || (p.status === 'PAID' && !p.verified);
    if (f === 'failed') return ['FAILED', 'CANCELLED', 'EXPIRED', 'REFUNDED'].includes(p.status);
    return true;
  }), [pays.data, f, q]);
  const verifiedTotal = (pays.data ?? []).filter((p) => p.status === 'PAID' && p.verified).reduce((s, p) => s + p.amountInr, 0);
  const pendingCount = (pays.data ?? []).filter((p) => ['CREATED', 'PENDING', 'AUTHORIZED'].includes(p.status)).length;
  return (
    <MfgPage title="Supplier Payments" state={pays} testID="supplier-payments-screen">
      <Hero kicker="SUPPLIER" title="Payments to suppliers" sub="Razorpay Test Mode. Success is shown only after the server verifies the payment." />
      <Grid><Stat icon="shield-checkmark-outline" label="Verified paid" value={money(verifiedTotal)} tone="good" /><Stat icon="time-outline" label="In progress" value={pendingCount} /></Grid>
      <SearchBox value={q} onChange={setQ} placeholder="Search supplier, product or quotation" />
      <Chips value={f} onChange={setF} options={[{ value: 'all', label: 'All' }, { value: 'paid', label: 'Verified paid' }, { value: 'pending', label: 'Pending' }, { value: 'failed', label: 'Failed / cancelled' }]} />
      {pays.error ? <ErrorBox message={pays.error} onRetry={() => pays.reload(true)} /> : null}
      {pays.loading && !pays.data ? <Loading /> : null}
      {!pays.loading && list.length === 0 ? <Empty icon="card-outline" title="No payments" text="Payments appear here after you accept a quotation and pay from the Business Chat." /> : null}
      {list.map((p) => (
        <Card key={p.id}>
          <View style={st.head}><Text style={st.title}>{p.productName}</Text><Pill label={paymentLabel(p)} tone={p.status === 'PAID' && p.verified ? 'good' : undefined} /></View>
          <Text style={st.muted}>{p.supplierName}</Text>
          <Row label="Amount" value={money(p.amountInr)} bold />
          <Row label="Quotation" value={p.quotationId ? `${p.quotationId.slice(-8)}${p.quotationVersion ? ` · v${p.quotationVersion}` : ''}` : '—'} />
          <Row label="Method / mode" value={`${p.method ?? '—'} · ${p.mode ?? '—'}`} />
          <Row label={p.paidAt ? 'Paid on' : 'Created'} value={fmtDate(p.paidAt ?? p.createdAt)} />
          {p.failureReason ? <Text style={st.err}>{p.failureReason}</Text> : null}
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
  err: { fontFamily: Fonts.sans, fontSize: 11.5, color: '#9A2A12' },
});
