import React, { useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Hero, Loading, MfgPage, Pill, ReasonDialog, Row, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { cancelShopRequest, fetchShopRequests } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';
import { useAppStore } from '@/store/useAppStore';

/** My requests that are still waiting for the manufacturer, plus rejected / cancelled ones with the reason. */
export default function ShopOwnerRequestsScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const reqs = useAsyncData(fetchShopRequests);
  const [cancel, setCancel] = useState<string | null>(null);
  const list = (reqs.data ?? []).filter((r) => ['SUBMITTED', 'REJECTED', 'CANCELLED'].includes(r.status));
  const doCancel = async () => { const id = cancel!; setCancel(null); try { await cancelShopRequest(id); showToast('Request cancelled.', 'success'); await reqs.reload(false); } catch (e: any) { showToast(e?.message ?? 'Could not cancel.', 'error'); } };
  return (
    <MfgPage title="My Requests" showBack={false} state={reqs} testID="shop-requests-screen">
      <Hero kicker="SHOP OWNER" title="Waiting for the manufacturer" sub="You can cancel a request until the manufacturer reviews it." />
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && list.length === 0 ? <Empty icon="document-text-outline" title="No open requests" text="Requests you send appear here." /> : null}
      {list.map((r) => (
        <Card key={r.id}>
          <View style={st.head}><Text style={st.title}>{r.requestNo}</Text><Pill label={r.status} /></View>
          <Text style={st.muted}>{fmtDate(r.createdAt)}</Text>
          {r.items.map((i) => <Text key={i.id} style={st.muted}>{i.productName} · {i.packetsRequested} × {packetLabel(i.packetGrams)}</Text>)}
          <Row label="Total" value={money(r.totalAmount)} bold />
          {r.decisionReason ? <Text style={st.reason}>Manufacturer’s reason: {r.decisionReason}</Text> : null}
          {r.status === 'SUBMITTED' ? <Button title="Cancel request" variant="secondary" compact onPress={() => setCancel(r.id)} /> : null}
        </Card>
      ))}
      <ReasonDialog visible={!!cancel} title="Cancel this request?" confirmLabel="Cancel request" danger requireReason={false} onCancel={() => setCancel(null)} onConfirm={doCancel} />
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
  reason: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#9A2A12' },
});
