import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Hero, Loading, MfgPage, Row, SearchBox, SectionTitle, Field, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { browseShopListings, submitShopRequest, type BrowseListing } from '@/services/newMfgRedesignService';
import { PACKET_GRAMS, lineAmount, packetLabel } from '@/services/newPacketConversion';
import { useAppStore } from '@/store/useAppStore';

interface Line { listing: BrowseListing; grams: number; packets: number }

/** Browse stock a manufacturer has made available to shop owners, choose packet sizes and quantities, and submit one request. */
export default function ShopOwnerRequestPicklesScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const stock = useAsyncData(browseShopListings);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [grams, setGrams] = useState<number>(250); const [packets, setPackets] = useState('');
  const [lines, setLines] = useState<Line[]>([]); const [notes, setNotes] = useState(''); const [busy, setBusy] = useState(false);

  const list = useMemo(() => (stock.data ?? []).filter((l) => !q || `${l.productName} ${l.manufacturerName}`.toLowerCase().includes(q.toLowerCase())), [stock.data, q]);
  const usedKg = (id: string) => lines.filter((l) => l.listing.listingId === id).reduce((s, l) => s + (l.packets * l.grams) / 1000, 0);
  const total = lines.reduce((s, l) => s + lineAmount(l.packets, l.grams, l.listing.pricePerKg), 0);
  const mfgIds = new Set(lines.map((l) => l.listing.manufacturerName));

  const add = (l: BrowseListing) => {
    const p = Math.floor(Number(packets));
    if (!(p > 0)) { showToast('Enter how many packets you need.', 'error'); return; }
    if (usedKg(l.listingId) + (p * grams) / 1000 > l.remainingKg) { showToast(`Only ${fmtQty(l.remainingKg, 'kg')} of ${l.productName} is available.`, 'error'); return; }
    if (lines.length && !mfgIds.has(l.manufacturerName)) { showToast('One request can only contain stock from a single manufacturer.', 'error'); return; }
    setLines((cur) => [...cur, { listing: l, grams, packets: p }]); setPackets(''); setOpen(null);
  };
  const submit = async () => {
    setBusy(true);
    try {
      const r = await submitShopRequest(lines.map((l) => ({ listingId: l.listing.listingId, packetGrams: l.grams, packets: l.packets })), undefined, notes);
      showToast(`Request ${r.requestNo} sent. Total ${money(r.total)}.`, 'success'); setLines([]); setNotes(''); await stock.reload(false); router.push('/shop-owner/(tabs)/newIncomingRequests' as any);
    } catch (e: any) { showToast(e?.message ?? 'Could not send the request.', 'error'); } finally { setBusy(false); }
  };

  return (
    <MfgPage title="Request Pickles" showBack={false} state={stock} testID="shop-request-pickles-screen">
      <Hero kicker="SHOP OWNER" title="Stock available to you" sub="Pick a pickle, choose a packet size and quantity, then send one request to the manufacturer." />
      <SearchBox value={q} onChange={setQ} placeholder="Search pickles or manufacturers" />
      {stock.error ? <ErrorBox message={stock.error} onRetry={() => stock.reload(true)} />  : null}
      {stock.loading && !stock.data ? <Loading /> : null}
      {!stock.loading && !stock.error && list.length === 0 ? <Empty icon="cube-outline" title="No stock available right now" text="Manufacturers list stock here when they have saleable pickles for shops." /> : null}
      {list.map((l) => (
        <Card key={l.listingId} onPress={() => setOpen(open === l.listingId ? null : l.listingId)} testID={`browse-${l.listingNo}`}>
          <View style={st.row}>
            {l.image ? <Image source={{ uri: l.image }} style={st.img} /> : null}
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={st.title}>{l.productName}</Text>
              <Text style={st.muted}>{l.manufacturerName}{l.manufacturerCity ? ` · ${l.manufacturerCity}` : ''}</Text>
              <Text style={st.muted}>{fmtQty(l.remainingKg - usedKg(l.listingId), 'kg')} left · {money(l.pricePerKg)}/kg · best before {fmtDate(l.expiryDate)}</Text>
            </View>
          </View>
          {open === l.listingId ? (
            <View style={{ gap: 8 }}>
              <Chips value={String(grams)} onChange={(v) => setGrams(Number(v))} options={PACKET_GRAMS.map((g) => ({ value: String(g), label: packetLabel(g) }))} />
              <Field label="Number of packets" value={packets} onChange={(v) => setPackets(v.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
              {Number(packets) > 0 ? <Text style={st.muted}>{fmtQty((Number(packets) * grams) / 1000, 'kg')} · {money(lineAmount(Number(packets), grams, l.pricePerKg))}</Text> : null}
              <Button title="Add to request" compact onPress={() => add(l)} />
            </View>
          ) : null}
        </Card>
      ))}

      {lines.length ? (
        <>
          <SectionTitle>Your request</SectionTitle>
          <Card>
            {lines.map((l, i) => (
              <View key={i} style={st.row}>
                <View style={{ flex: 1 }}><Text style={st.title}>{l.listing.productName}</Text><Text style={st.muted}>{l.packets} × {packetLabel(l.grams)} · {money(lineAmount(l.packets, l.grams, l.listing.pricePerKg))}</Text></View>
                <Pressable onPress={() => setLines((cur) => cur.filter((_, j) => j !== i))} hitSlop={8}><Text style={st.remove}>Remove</Text></Pressable>
              </View>
            ))}
            <Row label="Total" value={money(total)} bold />
            <Field label="Note for the manufacturer (optional)" value={notes} onChange={setNotes} />
            <Button title="Send request" loading={busy} disabled={busy} onPress={submit} testID="shop-submit-request-btn" />
          </Card>
        </>
      ) : null}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  img: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#ECEFEA' },
  title: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  remove: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#9A2A12' },
});
