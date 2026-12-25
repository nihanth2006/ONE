import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Grid, Hero, Loading, MfgPage, Pill, Row, Stat, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchLedger } from '@/services/newMfgRedesignService';

/** Outlet sales history: every shop-owner line with the batch it came from (the same data as the Outlet Sales ledger). */
export default function NewOutletSalesHistoryScreen() {
  const router = useRouter();
  const rows = useAsyncData(() => fetchLedger('outlet', 500));
  const delivered = (rows.data ?? []).filter((r) => r.status === 'DELIVERED');
  const revenue = delivered.reduce((s, r) => s + (r.amount ?? 0), 0);
  const kg = delivered.filter((r) => r.unit === 'kg').reduce((s, r) => s + (r.qty ?? 0), 0);
  return (
    <MfgPage title="Outlet Sales History" state={rows} testID="outlet-sales-history-screen">
      <Hero kicker="SHOP OWNER" title="What shops have bought" sub="Each line shows the shop, the packets and the batch, so any sale can be traced." />
      <Grid><Stat icon="cash-outline" label="Delivered value" value={money(revenue)} tone="good" /><Stat icon="scale-outline" label="Delivered kg" value={fmtQty(kg)} /><Stat icon="receipt-outline" label="Delivered lines" value={delivered.length} /></Grid>
      <Button title="Outlet performance reports" variant="secondary" onPress={() => router.push('/manufacturer/newOutletAnalytics' as any)} />
      {rows.error ? <ErrorBox message={rows.error} onRetry={() => rows.reload(true)} /> : null}
      {rows.loading && !rows.data ? <Loading /> : null}
      {!rows.loading && (rows.data ?? []).length === 0 ? <Empty icon="receipt-outline" title="No outlet sales yet" text="Approved shop-owner requests appear here." /> : null}
      {(rows.data ?? []).map((r, i) => (
        <Card key={`${r.ref}-${i}`}>
          <View style={st.head}><Text style={st.title}>{r.title}</Text>{r.status ? <Pill label={r.status} /> : null}</View>
          {r.subtitle ? <Text style={st.muted}>{r.subtitle}</Text> : null}
          <Row label={`${fmtDate(r.at)} · ${r.ref ?? ''}`} value={`${fmtQty(r.qty, r.unit)}${r.amount != null ? ` · ${money(r.amount)}` : ''}`} bold />
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
});
