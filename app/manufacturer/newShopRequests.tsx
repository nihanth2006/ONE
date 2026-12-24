import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Field, Hero, Loading, MfgPage, ReasonDialog, Row, SearchBox, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { advanceShopRequest, fetchOutletListings, fetchShopRequests, reviewShopRequest, type ShopRequest } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';
import { ShopStatusBadge, useRealtimeReload } from '@/components/shopowner/newShopUi';
import { isOpenRequest } from '@/services/newShopOwnerRules';
import { useAppStore } from '@/store/useAppStore';

type F = 'SUBMITTED' | 'REVISION_REQUESTED' | 'APPROVED' | 'PREPARING' | 'DISPATCHED' | 'FULFILLED' | 'closed' | 'all';
type Dlg = { req: ShopRequest; kind: 'REJECT' | 'CANCEL' | 'REVISE' } | null;

/**
 * Pickle Outlet Sales: requests from shop owners.
 * Accept, Request revision (suggest packets per line), Approve (reserves stock), Reject, Prepare, Dispatch (full or partial) and Cancel.
 * Delivery is confirmed by the shop owner, never here. The database enforces every rule and stock check.
 */
export default function NewShopRequestsScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const reqs = useAsyncData(fetchShopRequests);
  const listings = useAsyncData(fetchOutletListings);
  useRealtimeReload(['new_shop_requests', 'new_shop_request_items'], () => { void reqs.reload(false); void listings.reload(false); });
  const [f, setF] = useState<F>('SUBMITTED');
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dlg>(null);
  const [adjust, setAdjust] = useState<Record<string, string>>({});
  const [courier, setCourier] = useState<Record<string, string>>({});
  const [tracking, setTracking] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<Record<string, string>>({});

  const remainingByListing = useMemo(() => new Map((listings.data ?? []).map((l) => [l.id, l.remainingKg])), [listings.data]);
  const list = useMemo(() => (reqs.data ?? []).filter((r) => {
    const okF = f === 'all' ? true : f === 'closed' ? ['REJECTED', 'CANCELLED'].includes(r.status) : f === 'FULFILLED' ? ['FULFILLED', 'DELIVERED'].includes(r.status) : f === 'SUBMITTED' ? ['SUBMITTED', 'ACCEPTED'].includes(r.status) : r.status === f;
    const t = q.trim().toLowerCase();
    return okF && (!t || r.requestNo.toLowerCase().includes(t) || r.shopName.toLowerCase().includes(t) || r.shopNumber.toLowerCase().includes(t) || r.items.some((i) => i.productName.toLowerCase().includes(t) || i.batchCode.toLowerCase().includes(t)));
  }), [reqs.data, f, q]);
  const openCount = (reqs.data ?? []).filter((r) => isOpenRequest(r.status)).length;

  const act = async (id: string, fn: () => Promise<any>, ok: string) => {
    setBusy(id);
    try { await fn(); showToast(ok, 'success'); await Promise.all([reqs.reload(false), listings.reload(false)]); } catch (e: any) { showToast(e?.message ?? 'That did not work.', 'error'); } finally { setBusy(null); }
  };
  const line = (map: Record<string, string>, i: { id: string }, dflt: number) => { const v = map[i.id]; return v === undefined || v === '' ? dflt : Math.max(0, Math.floor(Number(v))); };
  const adjustments = (r: ShopRequest) => { const adj: Record<string, number> = {}; for (const i of r.items) { const v = line(adjust, i, i.packetsRequested); if (v !== i.packetsRequested) adj[i.id] = v; } return adj; };
  const approve = (r: ShopRequest) => { const a = adjustments(r); return act(r.id, () => reviewShopRequest(r.id, 'APPROVE', undefined, Object.keys(a).length ? a : undefined), 'Request approved and stock reserved.'); };
  const dispatch = (r: ShopRequest) => {
    const d: Record<string, number> = {};
    for (const i of r.items.filter((x) => x.packetsApproved > 0)) { const v = line(sent, i, i.packetsApproved); if (v !== i.packetsApproved) d[i.id] = v; }
    return act(r.id, () => advanceShopRequest(r.id, 'DISPATCHED', { courierPartner: courier[r.id], trackingReference: tracking[r.id]?.trim() || undefined, dispatched: Object.keys(d).length ? d : undefined }), 'Dispatched. The shop owner will confirm receipt.');
  };

  return (
    <MfgPage title="Pickle Outlet Sales" state={reqs} testID="shop-requests-screen">
      <Hero kicker="SHOP OWNER REQUESTS" title="Requests from shops" sub={`${openCount} open. A request never changes your stock until you approve it; approving reserves the stock, and rejecting or cancelling releases it.`} />
      <SearchBox value={q} onChange={setQ} placeholder="Search request, shop, pickle or batch" />
      <Chips value={f} onChange={setF} options={[
        { value: 'SUBMITTED', label: 'Pending' }, { value: 'REVISION_REQUESTED', label: 'Revision' }, { value: 'APPROVED', label: 'Approved' }, { value: 'PREPARING', label: 'Preparing' },
        { value: 'DISPATCHED', label: 'Dispatched' }, { value: 'FULFILLED', label: 'Fulfilled' }, { value: 'closed', label: 'Rejected / cancelled' }, { value: 'all', label: 'All' },
      ]} />
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && list.length === 0 ? <Empty icon="storefront-outline" title="No requests here" text="Requests appear when a shop owner submits one." /> : null}
      {list.map((r) => {
        const pending = r.status === 'SUBMITTED' || r.status === 'ACCEPTED';
        return (
          <Card key={r.id} testID={`shopreq-${r.requestNo}`}>
            <View style={st.head}><Text style={st.title}>{r.requestNo} · {r.shopName}</Text><ShopStatusBadge status={r.status} /></View>
            <Text style={st.muted}>Shop No. {r.shopNumber} · {r.shopPhone} · {fmtDate(r.createdAt)}</Text>
            <Text style={st.muted}>Deliver to: {r.deliveryAddress}</Text>
            {r.notes ? <Text style={st.muted}>Note: {r.notes}</Text> : null}
            {r.items.map((i) => {
              const avail = remainingByListing.get(i.listingId);
              return (
                <View key={i.id} style={st.item}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={st.itemTitle}>{i.productName} · {packetLabel(i.packetGrams)} packets</Text>
                    <Text style={st.muted}>Batch {i.batchCode} · requested {i.packetsRequested} packets ({(i.packetsRequested * i.packetGrams) / 1000} kg) · {money(i.lineAmount)}</Text>
                    {avail !== undefined && pending ? <Text style={[st.muted, avail * 1000 < i.packetsRequested * i.packetGrams && { color: '#9A2A12' }]}>Available in listing: {avail} kg</Text> : null}
                    {!pending && i.packetsApproved > 0 ? <Text style={st.muted}>Approved {i.packetsApproved}{i.packetsDispatched != null ? ` · dispatched ${i.packetsDispatched}` : ''}{i.packetsReceived != null ? ` · received ${i.packetsReceived}` : ''}</Text> : null}
                    {i.suggestedPackets != null && r.status === 'REVISION_REQUESTED' ? <Text style={st.muted}>You suggested {i.suggestedPackets} packets</Text> : null}
                    {i.receiptNote ? <Text style={st.bad}>Shop owner note: {i.receiptNote}</Text> : null}
                  </View>
                  {pending ? <View style={{ width: 84 }}><Field label="Approve / suggest" value={adjust[i.id] ?? String(i.packetsRequested)} onChange={(v) => setAdjust((a) => ({ ...a, [i.id]: v.replace(/[^0-9]/g, '') }))} keyboardType="numeric" /></View> : null}
                  {r.status === 'PREPARING' && i.packetsApproved > 0 ? <View style={{ width: 84 }}><Field label="Send now" value={sent[i.id] ?? String(i.packetsApproved)} onChange={(v) => setSent((a) => ({ ...a, [i.id]: v.replace(/[^0-9]/g, '') }))} keyboardType="numeric" /></View> : null}
                </View>
              );
            })}
            <Row label="Total" value={money(r.totalAmount)} bold />
            {r.decisionReason ? <Text style={st.muted}>Reason: {r.decisionReason}</Text> : null}
            {r.courierPartner ? <Text style={st.muted}>Courier: {r.courierPartner}{r.trackingReference ? ` · ${r.trackingReference}` : ''}</Text> : null}
            {r.hasDiscrepancy ? <Text style={st.bad}>Delivery discrepancy reported by the shop owner{r.receiptNote ? `: ${r.receiptNote}` : ''}</Text> : null}
            <View style={st.actions}>
              {pending ? (<>
                {r.status === 'SUBMITTED' ? <Button title="Accept" compact variant="secondary" loading={busy === r.id} disabled={busy === r.id} onPress={() => act(r.id, () => reviewShopRequest(r.id, 'ACCEPT'), 'Request accepted. Approve it to reserve the stock.')} /> : null}
                <Button title="Approve & reserve" compact loading={busy === r.id} disabled={busy === r.id} onPress={() => approve(r)} />
                <Button title="Request revision" compact variant="secondary" onPress={() => setDialog({ req: r, kind: 'REVISE' })} />
                <Button title="Reject" compact variant="danger" onPress={() => setDialog({ req: r, kind: 'REJECT' })} />
              </>) : null}
              {r.status === 'APPROVED' ? (<>
                <Button title="Start preparing" compact loading={busy === r.id} onPress={() => act(r.id, () => advanceShopRequest(r.id, 'PREPARING'), 'Marked as preparing.')} />
                <Button title="Cancel" compact variant="danger" onPress={() => setDialog({ req: r, kind: 'CANCEL' })} />
              </>) : null}
              {r.status === 'PREPARING' ? (
                <View style={{ flex: 1, gap: 8 }}>
                  <Field label="Courier or vehicle (required to dispatch)" value={courier[r.id] ?? ''} onChange={(v) => setCourier((c) => ({ ...c, [r.id]: v }))} />
                  <Field label="Tracking / vehicle number (optional)" value={tracking[r.id] ?? ''} onChange={(v) => setTracking((c) => ({ ...c, [r.id]: v }))} />
                  <Text style={st.muted}>Send fewer packets than approved for a partial dispatch; the remainder returns to your listing.</Text>
                  <View style={st.actions}>
                    <Button title="Dispatch" compact loading={busy === r.id} disabled={busy === r.id || (courier[r.id] ?? '').trim().length < 2} onPress={() => dispatch(r)} />
                    <Button title="Cancel" compact variant="danger" onPress={() => setDialog({ req: r, kind: 'CANCEL' })} />
                  </View>
                </View>
              ) : null}
              {r.status === 'DISPATCHED' ? <Text style={st.muted}>Waiting for the shop owner to confirm what arrived.</Text> : null}
            </View>
          </Card>
        );
      })}
      <ReasonDialog visible={!!dialog} danger={dialog?.kind !== 'REVISE'}
        title={dialog?.kind === 'REJECT' ? 'Reject this request?' : dialog?.kind === 'REVISE' ? 'Request a quantity revision' : 'Cancel this request?'}
        message={dialog?.kind === 'REVISE' ? 'The packets you entered in the boxes are sent as your suggestion. Tell the shop owner why.' : 'The shop owner is told the reason. Reserved stock is released.'}
        confirmLabel={dialog?.kind === 'REJECT' ? 'Reject' : dialog?.kind === 'REVISE' ? 'Send revision' : 'Cancel request'}
        onCancel={() => setDialog(null)}
        onConfirm={(reason) => {
          const d = dialog!; setDialog(null);
          if (d.kind === 'REVISE') { const a: Record<string, number> = {}; for (const i of d.req.items) a[i.id] = line(adjust, i, i.packetsRequested); void act(d.req.id, () => reviewShopRequest(d.req.id, 'REVISE', reason, a), 'Revision sent to the shop owner.'); }
          else void act(d.req.id, () => reviewShopRequest(d.req.id, d.kind as 'REJECT' | 'CANCEL', reason), d.kind === 'REJECT' ? 'Request rejected.' : 'Request cancelled and stock released.');
        }} />
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  bad: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#9A2A12' },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: '#EEF3EA', paddingTop: 8 },
  itemTitle: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: T.deepGreen },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
