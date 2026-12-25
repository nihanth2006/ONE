import React, { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Field, Hero, Loading, MfgPage, Row, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { confirmShopReceipt, fetchShopRequest } from '@/services/newMfgRedesignService';
import { canConfirmReceipt, validateReceipt } from '@/services/newShopOwnerRules';
import { packetLabel } from '@/services/newPacketConversion';
import { useAppStore } from '@/store/useAppStore';

/** Receiving: the shop owner states how many packets physically arrived. Dispatched and received are stored separately; a shortage needs a note and the manufacturer is told. */
export default function ShopReceiveStockScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const data = useAsyncData(async () => (id ? fetchShopRequest(id) : null), [id]);
  const r = data.data ?? null;
  const [got, setGot] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [overall, setOverall] = useState('');
  const [busy, setBusy] = useState(false);
  const lines = (r?.items ?? []).filter((i) => (i.packetsDispatched ?? 0) > 0);
  useEffect(() => { if (r) setGot((g) => { const n = { ...g }; for (const i of r.items) if (n[i.id] === undefined && (i.packetsDispatched ?? 0) > 0) n[i.id] = String(i.packetsDispatched); return n; }); }, [r?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = validateReceipt(lines.map((i) => ({ itemId: i.id, dispatched: i.packetsDispatched ?? 0, received: got[i.id] === '' || got[i.id] === undefined ? Number.NaN : Number(got[i.id]), note: notes[i.id] })));
  const submit = async () => {
    if (!r || !check.ok) return;
    setBusy(true);
    try {
      const res = await confirmShopReceipt(r.id, lines.map((i) => ({ itemId: i.id, packetsReceived: Number(got[i.id]), note: notes[i.id]?.trim() || undefined })), overall.trim() || undefined);
      showToast(res?.discrepancy ? 'Receipt saved. The manufacturer was told about the shortage.' : 'Receipt confirmed. The stock is now in My Shop Stock.', 'success');
      router.replace('/shop-owner/newShopStock' as any);
    } catch (e: any) { showToast(e?.message ?? 'Could not confirm the receipt.', 'error'); await data.reload(false); } finally { setBusy(false); }
  };
  return (
    <MfgPage title="Receive stock" state={data} testID="shop-receive-screen">
      {data.error ? <ErrorBox message={data.error} onRetry={() => data.reload(true)} /> : null}
      {data.loading && !data.data ? <Loading /> : null}
      {!data.loading && !r ? <Empty icon="cube-outline" title="Request not found" /> : null}
      {r && !canConfirmReceipt(r.status) ? <Empty icon="checkmark-done-outline" title="Nothing to receive" text={r.status === 'FULFILLED' ? 'This delivery is already confirmed.' : 'You can confirm receipt after the manufacturer dispatches the stock.'} /> : null}
      {r && canConfirmReceipt(r.status) ? (
        <>
          <Hero kicker={r.requestNo} title="Count what arrived" sub={`${r.manufacturerName ?? 'Manufacturer'}${r.courierPartner ? ` · ${r.courierPartner}` : ''}. Enter the packets you physically received.`} />
          {lines.map((i) => {
            const dispatched = i.packetsDispatched ?? 0; const rec = Number(got[i.id] ?? dispatched);
            const short = Number.isFinite(rec) && rec < dispatched;
            return (
              <Card key={i.id}>
                <Text style={st.title}>{i.productName}</Text>
                <Text style={st.muted}>Batch {i.batchCode} · {packetLabel(i.packetGrams)} packets · {money(i.pricePerKg)}/kg</Text>
                <Row label="Dispatched by manufacturer" value={`${dispatched} packets`} bold />
                <Field label="Packets received" value={got[i.id] ?? ''} onChange={(v) => setGot((g) => ({ ...g, [i.id]: v.replace(/[^0-9]/g, '') }))} keyboardType="numeric" />
                {short ? <Field label="What went wrong? (required)" value={notes[i.id] ?? ''} onChange={(v) => setNotes((n) => ({ ...n, [i.id]: v }))} multiline placeholder="e.g. 1 packet leaked in transit" /> : null}
              </Card>
            );
          })}
          <Card><Field label="Overall note (optional)" value={overall} onChange={setOverall} multiline /></Card>
          {!check.ok ? <Text style={st.bad}>{check.error}</Text> : null}
          {check.ok && check.discrepancy ? <Text style={st.bad}>Some lines arrived short. The manufacturer will be told.</Text> : null}
          <Button title="Confirm received" loading={busy} disabled={busy || !check.ok} onPress={submit} testID="shop-confirm-received-btn" />
        </>
      ) : null}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText },
  bad: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#9A2A12' },
});
