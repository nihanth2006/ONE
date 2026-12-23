import React from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Hero, Loading, MfgPage, Pill, Row, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchShopRequests } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';

const STEPS = ['APPROVED', 'PREPARING', 'DISPATCHED', 'DELIVERED'];

/** Approved requests and where they are: approved → preparing → dispatched → delivered. */
export default function ShopOwnerOrdersScreen() {
  const reqs = useAsyncData(fetchShopRequests);
  const list = (reqs.data ?? []).filter((r) => STEPS.includes(r.status));
  return (
    <MfgPage title="My Orders" showBack={false} state={reqs} testID="shop-orders-screen">
      <Hero kicker="SHOP OWNER" title="Orders in progress" sub="Updates appear here as the manufacturer prepares and dispatches your stock." />
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && list.length === 0 ? <Empty icon="bag-handle-outline" title="No approved orders yet" /> : null}
      {list.map((r) => {
        const at = STEPS.indexOf(r.status);
        return (
          <Card key={r.id}>
            <View style={st.head}><Text style={st.title}>{r.requestNo}</Text><Pill label={r.status} /></View>
            <View style={st.steps}>{STEPS.map((s, i) => (<View key={s} style={[st.step, i <= at && st.stepOn]}><Text style={[st.stepText, i <= at && { color: '#FFFFFF' }]}>{s[0] + s.slice(1).toLowerCase()}</Text></View>))}</View>
            {r.items.filter((i) => i.packetsApproved > 0).map((i) => <Text key={i.id} style={st.muted}>{i.productName} · {i.packetsApproved} × {packetLabel(i.packetGrams)} (batch {i.batchCode})</Text>)}
            <Row label="Approved total" value={money(r.totalAmount)} bold />
            {r.courierPartner ? <Text style={st.muted}>Courier: {r.courierPartner}{r.trackingReference ? ` · ${r.trackingReference}` : ''}</Text> : null}
            <Text style={st.muted}>Requested {fmtDate(r.createdAt)}{r.deliveredAt ? ` · delivered ${fmtDate(r.deliveredAt)}` : ''}</Text>
          </Card>
        );
      })}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
  steps: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, paddingVertical: 5, borderRadius: 8, backgroundColor: '#ECEFEA', alignItems: 'center' },
  stepOn: { backgroundColor: '#075B25' },
  stepText: { fontFamily: Fonts.sansBold, fontSize: 10, color: '#3F4D43' },
});
