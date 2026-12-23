import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Field, Hero, Loading, MfgPage, Pill, ReasonDialog, Row, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { advanceShopRequest, fetchShopRequests, reviewShopRequest, type ShopRequest } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';

type F = 'all' | 'SUBMITTED' | 'APPROVED' | 'PREPARING' | 'DISPATCHED' | 'DELIVERED' | 'closed';

/** Shop Owner Requests: approve (optionally lowering a line), reject with reason, prepare, dispatch, deliver. The database enforces every rule. */
export default function NewShopRequestsScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const reqs = useAsyncData(fetchShopRequests);
  const [f, setF] = useState<F>('SUBMITTED');
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ req: ShopRequest; kind: 'REJECT' | 'CANCEL' } | null>(null);
  const [adjust, setAdjust] = useState<Record<string, string>>({});
  const [courier, setCourier] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!supabase) return; const client = supabase;
    const ch = client.channel(`mfg-shopreq-${Date.now()}`).on('postgres_changes' as any, { event: '*', schema: 'public', table: 'new_shop_requests' }, () => { void reqs.reload(false); }).subscribe();
    return () => { void client.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const list = useMemo(() => (reqs.data ?? []).filter((r) => (f === 'all' ? true : f === 'closed' ? ['REJECTED', 'CANCELLED'].includes(r.status) : r.status === f)), [reqs.data, f]);

  const act = async (id: string, fn: () => Promise<any>, ok: string) => {
    setBusy(id);
    try { await fn(); showToast(ok, 'success'); await reqs.reload(false); } catch (e: any) { showToast(e?.message ?? 'That did not work.', 'error'); } finally { setBusy(null); }
  };
  const approve = (r: ShopRequest) => {
    const adj: Record<string, number> = {};
    for (const i of r.items) { const v = adjust[i.id]; if (v !== undefined && v !== '' && Number(v) !== i.packetsRequested) adj[i.id] = Math.max(0, Math.floor(Number(v))); }
    return act(r.id, () => reviewShopRequest(r.id, 'APPROVE', undefined, Object.keys(adj).length ? adj : undefined), 'Request approved and stock reserved.');
  };

  return (
    <MfgPage title="Shop Owner Requests" state={reqs} testID="shop-requests-screen">
      <Hero kicker="SHOP OWNER" title="Requests from shops" sub="Each shop owner only sees their own requests. Approving reserves the stock; nothing can be allocated beyond what is saleable." />
      <Chips value={f} onChange={setF} options={[{ value: 'SUBMITTED', label: 'New' }, { value: 'APPROVED', label: 'Approved' }, { value: 'PREPARING', label: 'Preparing' }, { value: 'DISPATCHED', label: 'Dispatched' }, { value: 'DELIVERED', label: 'Delivered' }, { value: 'closed', label: 'Rejected / cancelled' }, { value: 'all', label: 'All' }]} />
      {reqs.error ? <ErrorBox message={reqs.error} onRetry={() => reqs.reload(true)} /> : null}
      {reqs.loading && !reqs.data ? <Loading /> : null}
      {!reqs.loading && list.length === 0 ? <Empty icon="storefront-outline" title="No requests here" text="Requests appear when a shop owner submits one." /> : null}
      {list.map((r) => (
        <Card key={r.id} testID={`shopreq-${r.requestNo}`}>
          <View style={st.head}><Text style={st.title}>{r.requestNo} · {r.shopName}</Text><Pill label={r.status} /></View>
          <Text style={st.muted}>Shop {r.shopNumber} · {r.shopPhone} · {fmtDate(r.createdAt)}</Text>
          <Text style={st.muted}>{r.deliveryAddress}</Text>
          {r.notes ? <Text style={st.muted}>Note: {r.notes}</Text> : null}
          {r.items.map((i) => (
            <View key={i.id} style={st.item}>
              <View style={{ flex: 1 }}>
                <Text style={st.itemTitle}>{i.productName} · {packetLabel(i.packetGrams)} packets</Text>
                <Text style={st.muted}>Batch {i.batchCode} · requested {i.packetsRequested}{r.status !== 'SUBMITTED' ? ` · approved ${i.packetsApproved}` : ''} · {money(i.lineAmount)}</Text>
              </View>
              {r.status === 'SUBMITTED' ? <View style={{ width: 76 }}><Field label="Approve" value={adjust[i.id] ?? String(i.packetsRequested)} onChange={(v) => setAdjust((a) => ({ ...a, [i.id]: v.replace(/[^0-9]/g, '') }))} keyboardType="numeric" /></View> : <Pill label={i.itemStatus} />}
            </View>
          ))}
          <Row label="Total" value={money(r.totalAmount)} bold />
          {r.decisionReason ? <Text style={st.muted}>Reason: {r.decisionReason}</Text> : null}
          {r.courierPartner ? <Text style={st.muted}>Courier: {r.courierPartner}{r.trackingReference ? ` · ${r.trackingReference}` : ''}</Text> : null}
          <View style={st.actions}>
            {r.status === 'SUBMITTED' ? (<><Button title="Approve" compact loading={busy === r.id} disabled={busy === r.id} onPress={() => approve(r)} /><Button title="Reject" compact variant="danger" onPress={() => setDialog({ req: r, kind: 'REJECT' })} /></>) : null}
            {r.status === 'APPROVED' ? (<><Button title="Start preparing" compact loading={busy === r.id} onPress={() => act(r.id, () => advanceShopRequest(r.id, 'PREPARING'), 'Marked as preparing.')} /><Button title="Cancel" compact variant="danger" onPress={() => setDialog({ req: r, kind: 'CANCEL' })} /></>) : null}
            {r.status === 'PREPARING' ? (
              <View style={{ flex: 1, gap: 8 }}>
                <Field label="Courier or vehicle (required to dispatch)" value={courier[r.id] ?? ''} onChange={(v) => setCourier((c) => ({ ...c, [r.id]: v }))} />
                <View style={st.actions}>
                  <Button title="Dispatch" compact loading={busy === r.id} disabled={busy === r.id || (courier[r.id] ?? '').trim().length < 2} onPress={() => act(r.id, () => advanceShopRequest(r.id, 'DISPATCHED', { courierPartner: courier[r.id] }), 'Dispatched.')} />
                  <Button title="Cancel" compact variant="danger" onPress={() => setDialog({ req: r, kind: 'CANCEL' })} />
                </View>
              </View>
            ) : null}
            {r.status === 'DISPATCHED' ? <Button title="Mark delivered" compact loading={busy === r.id} onPress={() => act(r.id, () => advanceShopRequest(r.id, 'DELIVERED'), 'Marked as delivered.')} /> : null}
          </View>
        </Card>
      ))}
      <ReasonDialog visible={!!dialog} danger title={dialog?.kind === 'REJECT' ? 'Reject this request?' : 'Cancel this request?'} message="The shop owner is told the reason." confirmLabel={dialog?.kind === 'REJECT' ? 'Reject' : 'Cancel request'}
        onCancel={() => setDialog(null)} onConfirm={(reason) => { const d = dialog!; setDialog(null); void act(d.req.id, () => reviewShopRequest(d.req.id, d.kind, reason), d.kind === 'REJECT' ? 'Request rejected.' : 'Request cancelled and stock released.'); }} />
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: '#EEF3EA', paddingTop: 8 },
  itemTitle: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: T.deepGreen },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
});
