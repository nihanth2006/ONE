import React from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Grid, Hero, Loading, MfgPage, Row, Stat, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchShopRequests } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';

/** Purchase bills: one bill per delivered request, with batch references for traceability. */
export default function ShopOwnerBillsScreen() {
  const reqs = useAsyncData(fetchShopRequests);
  const bills = (reqs.data ?? []).filter((r) => r.status === 'DELIVERED');
  const total = bills.reduce((s, r) => s + r.totalAmount, 0);
  return (
    <MfgPage title="Purchase Bills" showBack={false} state={reqs} testID="shop-bills-screen">
      <Hero kicker="SHOP OWNER" title="Your purchases" sub="Bills for stock that has been delivered to your shop." />
      <Grid><Stat icon="receipt-outline" label="Bills" value={bills.length} /><Stat icon="cash-outline" label="Total purchased" value={money(total)} tone="good" /></Grid>
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && bills.length === 0 ? <Empty icon="receipt-outline" title="No bills yet" text="A bill appears once a delivery is confirmed." /> : null}
      {bills.map((r) => (
        <Card key={r.id}>
          <Text style={st.title}>Bill · {r.requestNo}</Text>
          <Text style={st.muted}>Delivered {fmtDate(r.deliveredAt)}</Text>
          {r.items.filter((i) => i.packetsApproved > 0).map((i) => (
            <Row key={i.id} label={`${i.productName} · ${i.packetsApproved} × ${packetLabel(i.packetGrams)} · batch ${i.batchCode}`} value={money(i.lineAmount)} />
          ))}
          <Row label="Total" value={money(r.totalAmount)} bold />
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
});
