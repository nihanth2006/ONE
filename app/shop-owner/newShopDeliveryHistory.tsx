import React from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Grid, Hero, Loading, MfgPage, Row, Stat, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchShopRequests } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';
import { ShopStatusBadge, useRealtimeReload } from '@/components/shopowner/newShopUi';

/** Delivery history: one entry per confirmed delivery with dispatched vs received packets and batch references (also serves as the purchase bill list). */
export default function ShopDeliveryHistoryScreen() {
  const router = useRouter();
  const reqs = useAsyncData(fetchShopRequests);
  useRealtimeReload(['new_shop_requests'], () => { void reqs.reload(false); });
  const done = (reqs.data ?? []).filter((r) => ['FULFILLED', 'DELIVERED'].includes(r.status));
  const total = done.reduce((t, r) => t + r.items.reduce((s, i) => s + (i.packetsReceived ?? i.packetsApproved) * i.packetGrams / 1000 * i.pricePerKg, 0), 0);
  const kg = done.reduce((t, r) => t + r.items.reduce((s, i) => s + ((i.packetsReceived ?? i.packetsApproved) * i.packetGrams) / 1000, 0), 0);
  return (
    <MfgPage title="Delivery History" state={reqs} testID="shop-delivery-history-screen">
      <Hero kicker="SHOP OWNER" title="Stock delivered to my shop" sub="Bills are based on what you confirmed as received." />
      <Grid><Stat icon="bus-outline" label="Deliveries" value={done.length} /><Stat icon="cube-outline" label="Received" value={fmtQty(kg, 'kg')} tone="good" /><Stat icon="cash-outline" label="Purchased" value={money(Math.round(total * 100) / 100)} /></Grid>
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && done.length === 0 ? <Empty icon="receipt-outline" title="No deliveries yet" text="A delivery appears here after you confirm that you received it." /> : null}
      {done.map((r) => (
        <Card key={r.id} onPress={() => router.push({ pathname: '/shop-owner/newShopRequestDetails', params: { id: r.id } } as any)}>
          <Text style={st.title}>{r.requestNo} · {r.manufacturerName ?? 'Manufacturer'}</Text>
          <Text style={st.muted}>Received {fmtDate(r.receivedAt ?? r.deliveredAt)}{r.courierPartner ? ` · ${r.courierPartner}` : ''}</Text>
          {r.items.filter((i) => (i.packetsDispatched ?? i.packetsApproved) > 0).map((i) => (
            <Row key={i.id} label={`${i.productName} · ${packetLabel(i.packetGrams)} · batch ${i.batchCode} · sent ${i.packetsDispatched ?? i.packetsApproved}, received ${i.packetsReceived ?? i.packetsApproved}`} value={money(Math.round(((i.packetsReceived ?? i.packetsApproved) * i.packetGrams) / 1000 * i.pricePerKg * 100) / 100)} />
          ))}
          <ShopStatusBadge status={r.status} />
          {r.hasDiscrepancy ? <Text style={st.bad}>Discrepancy recorded{r.receiptNote ? `: ${r.receiptNote}` : ''}</Text> : null}
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
  bad: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#9A2A12' },
});
