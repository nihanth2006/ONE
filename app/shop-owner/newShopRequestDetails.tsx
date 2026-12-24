import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Hero, Loading, MfgPage, ReasonDialog, Row, SectionTitle, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { cancelShopRequest, fetchShopRequest, fetchShopRequestEvents, respondShopRevision } from '@/services/newMfgRedesignService';
import { canConfirmReceipt, canRespondRevision, canShopCancel, shopStatusLabel } from '@/services/newShopOwnerRules';
import { packetLabel } from '@/services/newPacketConversion';
import { ProgressStrip, ShopStatusBadge, useRealtimeReload } from '@/components/shopowner/newShopUi';
import { useAppStore } from '@/store/useAppStore';

/** One request: items, manufacturer decision, full status history, and the actions the shop owner is allowed at this stage. */
export default function ShopRequestDetailsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const data = useAsyncData(async () => (id ? { req: await fetchShopRequest(id), events: await fetchShopRequestEvents(id) } : { req: null, events: [] }), [id]);
  useRealtimeReload(['new_shop_requests', 'new_shop_request_events'], () => { void data.reload(false); });
  const [busy, setBusy] = useState(false);
  const [dlg, setDlg] = useState<'cancel' | 'decline' | null>(null);
  const r = data.data?.req ?? null;
  const events = data.data?.events ?? [];

  const run = async (fn: () => Promise<any>, ok: string) => {
    setBusy(true);
    try { await fn(); showToast(ok, 'success'); await data.reload(false); } catch (e: any) { showToast(e?.message ?? 'That did not work.', 'error'); } finally { setBusy(false); }
  };
  return (
    <MfgPage title={r?.requestNo ?? 'Request'} state={data} testID="shop-request-details-screen">
      {data.error ? <ErrorBox message={data.error} onRetry={() => data.reload(true)} /> : null}
      {data.loading && !data.data ? <Loading /> : null}
      {!data.loading && !r ? <Empty icon="document-text-outline" title="Request not found" /> : null}
      {r ? (
        <>
          <Hero kicker="STOCK REQUEST" title={shopStatusLabel(r.status)} sub={`${r.manufacturerName ?? 'Manufacturer'} · sent ${fmtDate(r.createdAt)}`} />
          <ProgressStrip status={r.status} />
          {r.decisionReason || r.statusNote ? <Card><Text style={st.note}>{r.decisionReason ?? r.statusNote}</Text></Card> : null}
          <Card>
            {r.items.map((i) => (
              <View key={i.id} style={st.item}>
                <Text style={st.title}>{i.productName}</Text>
                <Text style={st.muted}>Batch {i.batchCode} · {packetLabel(i.packetGrams)} packets · {money(i.pricePerKg)}/kg</Text>
                <Row label="Requested" value={`${i.packetsRequested} packets`} />
                {i.suggestedPackets != null && r.status === 'REVISION_REQUESTED' ? <Row label="Manufacturer suggests" value={`${i.suggestedPackets} packets`} bold /> : null}
                {i.packetsApproved > 0 && !['SUBMITTED', 'REVISION_REQUESTED'].includes(r.status) ? <Row label="Approved" value={`${i.packetsApproved} packets`} /> : null}
                {i.packetsDispatched != null ? <Row label="Dispatched" value={`${i.packetsDispatched} packets`} /> : null}
                {i.packetsReceived != null ? <Row label="Received" value={`${i.packetsReceived} packets`} bold /> : null}
                {i.receiptNote ? <Text style={st.bad}>Your note: {i.receiptNote}</Text> : null}
                <Row label="Line amount" value={money(i.lineAmount)} />
              </View>
            ))}
            <Row label="Total" value={money(r.totalAmount)} bold />
            <Text style={st.muted}>Deliver to: {r.deliveryAddress}</Text>
            {r.notes ? <Text style={st.muted}>Your note: {r.notes}</Text> : null}
            {r.courierPartner ? <Text style={st.muted}>Courier: {r.courierPartner}{r.trackingReference ? ` · ${r.trackingReference}` : ''}</Text> : null}
          </Card>
          {canRespondRevision(r.status) ? (
            <Card>
              <Text style={st.title}>The manufacturer suggested a different quantity</Text>
              <Text style={st.muted}>Accepting updates your request to the suggested quantity and sends it back for approval.</Text>
              <View style={st.actions}>
                <Button title="Accept revision" loading={busy} disabled={busy} onPress={() => run(() => respondShopRevision(r.id, true), 'Revision accepted. The request is pending again.')} />
                <Button title="Decline" variant="secondary" disabled={busy} onPress={() => setDlg('decline')} />
              </View>
            </Card>
          ) : null}
          {canConfirmReceipt(r.status) ? <Button title="Confirm stock received" onPress={() => router.push({ pathname: '/shop-owner/newShopReceiveStock', params: { id: r.id } } as any)} testID="shop-confirm-receipt-btn" /> : null}
          {['FULFILLED', 'DELIVERED'].includes(r.status) ? <Button title="View in My Shop Stock" variant="secondary" onPress={() => router.push('/shop-owner/newShopStock' as any)} /> : null}
          {canShopCancel(r.status) ? <Button title="Cancel request" variant="danger" disabled={busy} onPress={() => setDlg('cancel')} testID="shop-cancel-request-btn" /> : null}
          <SectionTitle>History</SectionTitle>
          <Card>
            {events.length === 0 ? <Text style={st.muted}>No history yet.</Text> : null}
            {events.map((e) => (
              <View key={e.id} style={st.event}>
                <View style={st.head}><ShopStatusBadge status={e.toStatus} /><Text style={st.muted}>{fmtDate(e.createdAt)}</Text></View>
                {e.note ? <Text style={st.muted}>{e.note}</Text> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <ReasonDialog visible={dlg === 'cancel'} danger title="Cancel this request?" message="If stock was reserved for you it goes back to the manufacturer." confirmLabel="Cancel request" requireReason={false} onCancel={() => setDlg(null)}
        onConfirm={(reason) => { setDlg(null); void run(() => cancelShopRequest(r!.id, reason || undefined), 'Request cancelled.'); }} />
      <ReasonDialog visible={dlg === 'decline'} danger title="Decline the revision?" message="The request will be cancelled." confirmLabel="Decline and cancel" requireReason={false} onCancel={() => setDlg(null)}
        onConfirm={(reason) => { setDlg(null); void run(() => respondShopRevision(r!.id, false, reason || undefined), 'Revision declined. The request is cancelled.'); }} />
    </MfgPage>
  );
}
const st = StyleSheet.create({
  item: { gap: 4, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#EEF3EA' },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  note: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: T.deepGreen },
  bad: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#9A2A12' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  event: { gap: 3, borderTopWidth: 1, borderTopColor: '#EEF3EA', paddingTop: 8 },
});
