import React, { useMemo, useRef, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Field, Hero, Loading, MfgPage, Pill, Row, SectionTitle, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { browseShopListings, fetchMyShopProfile, submitShopRequest } from '@/services/newMfgRedesignService';
import { calculateSelection, maxPackets, newIdempotencyKey, offeredPacketSizes, pricePerPacket } from '@/services/newShopOwnerRules';
import { packetLabel, usedGrams } from '@/services/newPacketConversion';
import { useRealtimeReload } from '@/components/shopowner/newShopUi';
import { useAppStore } from '@/store/useAppStore';

/** Pickle details + packet calculator + stock request. Prices are the manufacturer's price per kg; nothing is invented. */
export default function ShopPickleDetailsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const data = useAsyncData(async () => ({ listings: await browseShopListings(), profile: await fetchMyShopProfile() }));
  useRealtimeReload(['new_outlet_stock_listings'], () => { void data.reload(false); });
  const l = (data.data?.listings ?? []).find((x) => x.listingId === id) ?? null;
  const profile = data.data?.profile ?? null;
  const [qty, setQty] = useState<Record<number, string>>({});
  const [address, setAddress] = useState<string | null>(null);
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const key = useRef(newIdempotencyKey());

  const sizes = useMemo(() => offeredPacketSizes(l?.allowedPacketGrams), [l]);
  const lines = sizes.map((g) => ({ grams: g, packets: Number(qty[g] || 0) }));
  const calc = l ? calculateSelection(lines, l.remainingKg, l.pricePerKg, l.allowedPacketGrams) : null;
  const deliveryAddress = address ?? (profile ? `${profile.address}, ${profile.city}${profile.pincode ? ' ' + profile.pincode : ''}` : '');
  const canSubmit = !!l && !!calc && calc.ok && calc.totalPackets > 0 && deliveryAddress.trim().length >= 5 && !busy;

  const setPackets = (g: number, v: string) => { key.current = newIdempotencyKey(); setQty((q) => ({ ...q, [g]: v.replace(/[^0-9]/g, '') })); };
  const fillMax = (g: number) => {
    if (!l) return;
    const others = usedGrams(lines.filter((x) => x.grams !== g));
    setPackets(g, String(maxPackets(l.remainingKg, g, others)));
  };
  const submit = async () => {
    if (!l || !calc?.ok) return;
    setBusy(true);
    try {
      const r = await submitShopRequest(calc.lines.map((x) => ({ listingId: l.listingId, packetGrams: x.grams, packets: x.packets })), deliveryAddress.trim(), notes.trim(), key.current);
      showToast(r?.duplicate ? 'This request was already sent.' : `Request ${r?.requestNo ?? ''} sent to ${l.manufacturerName}.`, 'success');
      router.replace({ pathname: '/shop-owner/newShopRequestDetails', params: { id: r.requestId } } as any);
    } catch (e: any) { showToast(e?.message ?? 'Could not send the request.', 'error'); await data.reload(false); } finally { setBusy(false); }
  };

  return (
    <MfgPage title="Pickle details" state={data} testID="shop-pickle-details-screen">
      {data.error ? <ErrorBox message={data.error} onRetry={() => data.reload(true)} /> : null}
      {data.loading && !data.data ? <Loading /> : null}
      {!data.loading && data.data && !l ? <Empty icon="cube-outline" title="This stock is no longer available" text="It may have been fully requested or withdrawn by the manufacturer." /> : null}
      {l ? (
        <>
          <Hero kicker={l.category ?? 'PICKLE'} title={l.productName} sub={`${l.manufacturerName} · ${l.manufacturerCity}${l.manufacturerState ? ', ' + l.manufacturerState : ''}`} />
          {l.image && (/^https?:/.test(l.image) || l.image.startsWith('/')) ? <Image source={{ uri: l.image }} style={st.img} contentFit="cover" /> : null}
          <Card>
            <Row label="Available now" value={fmtQty(l.remainingKg, 'kg')} bold />
            <Row label="Price per kg" value={money(l.pricePerKg)} bold />
            <Row label="Batch" value={l.batchCode} />
            <Row label="Manufactured" value={fmtDate(l.manufacturedOn)} />
            <Row label="Best before" value={fmtDate(l.expiryDate)} />
            <Row label="Listing" value={l.listingNo} />
            {l.description ? <Text style={st.muted}>{l.description}</Text> : null}
          </Card>
          <SectionTitle>Choose packets</SectionTitle>
          <Card>
            <Text style={st.muted}>Enter how many packets of each size you want. You can mix sizes; the total can never exceed the available {fmtQty(l.remainingKg, 'kg')}.</Text>
            {sizes.map((g) => (
              <View key={g} style={st.sizeRow}>
                <View style={{ flex: 1 }}>
                  <Text style={st.size}>{packetLabel(g)} packet</Text>
                  <Text style={st.muted}>{money(pricePerPacket(l.pricePerKg, g))} each · up to {maxPackets(l.remainingKg, g)} packets</Text>
                </View>
                <View style={{ width: 84 }}><Field label="Packets" value={qty[g] ?? ''} onChange={(v) => setPackets(g, v)} keyboardType="numeric" placeholder="0" /></View>
                <Pressable onPress={() => fillMax(g)} accessibilityRole="button" accessibilityLabel={`Fill the maximum ${packetLabel(g)} packets`} hitSlop={6}><Text style={st.max}>Max</Text></Pressable>
              </View>
            ))}
          </Card>
          {calc ? (
            <Card testID="shop-calc-summary">
              <Text style={st.sub}>Your request</Text>
              {calc.lines.length === 0 ? <Text style={st.muted}>Add packets above to see the total.</Text> : null}
              {calc.lines.map((x) => <Row key={x.grams} label={`${x.packets} × ${x.label}`} value={`${fmtQty(x.weightKg, 'kg')} · ${money(x.amount)}`} />)}
              <Row label="Total weight" value={fmtQty(calc.totalKg, 'kg')} bold />
              <Row label="Total packets" value={String(calc.totalPackets)} bold />
              <Row label="Expected amount" value={money(calc.totalAmount)} bold />
              <Row label="Left with the manufacturer" value={fmtQty(Math.max(0, calc.remainingKg), 'kg')} />
              {calc.error ? <Pill label={calc.error} tone="bad" /> : null}
              <Text style={st.muted}>Sending a request does not reserve stock. The manufacturer reviews it, and stock is reserved only when they approve.</Text>
            </Card>
          ) : null}
          <Card>
            <Field label="Delivery address" value={deliveryAddress} onChange={setAddress} multiline />
            <Field label="Notes for the manufacturer (optional)" value={notes} onChange={setNotes} multiline />
            <Button title={busy ? 'Sending…' : 'Send stock request'} loading={busy} disabled={!canSubmit} onPress={submit} testID="shop-send-request-btn" />
          </Card>
        </>
      ) : null}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  img: { width: '100%', height: 170, borderRadius: 16, backgroundColor: '#ECEFEA' },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  sub: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderTopColor: '#EEF3EA', paddingTop: 8 },
  size: { fontFamily: Fonts.sansBold, fontSize: 13, color: T.deepGreen },
  max: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25', paddingTop: 16 },
});
