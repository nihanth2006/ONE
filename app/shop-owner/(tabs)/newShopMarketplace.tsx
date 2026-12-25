import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Hero, Loading, MfgPage, Pill, SearchBox, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { browseShopListings, type BrowseListing } from '@/services/newMfgRedesignService';
import { offeredPacketSizes, pricePerPacket } from '@/services/newShopOwnerRules';
import { packetLabel } from '@/services/newPacketConversion';
import { useRealtimeReload } from '@/components/shopowner/newShopUi';

const imgOk = (u: string | null) => !!u && (/^https?:/.test(u) || u.startsWith('/'));

/** Manufacturer leftover-stock marketplace: only quality-approved, unexpired, published finished stock. Raw materials and customer-reserved stock never appear (the database function enforces this). */
export default function ShopMarketplaceScreen() {
  const router = useRouter();
  const data = useAsyncData(browseShopListings);
  useRealtimeReload(['new_outlet_stock_listings'], () => { void data.reload(false); });
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('all');
  const [mfg, setMfg] = useState('all');
  const list = data.data ?? [];
  const cats = useMemo(() => Array.from(new Set(list.map((l) => l.category).filter(Boolean) as string[])).sort(), [list]);
  const mfgs = useMemo(() => Array.from(new Set(list.map((l) => l.manufacturerName))).sort(), [list]);
  const shown = useMemo(() => list.filter((l) => {
    const t = q.trim().toLowerCase();
    return (cat === 'all' || l.category === cat) && (mfg === 'all' || l.manufacturerName === mfg)
      && (!t || [l.productName, l.manufacturerName, l.batchCode, l.manufacturerCity, l.category ?? ''].some((x) => x.toLowerCase().includes(t)));
  }), [list, q, cat, mfg]);
  return (
    <MfgPage title="Marketplace" showBack={false} state={data} testID="shop-marketplace-screen">
      <Hero kicker="SHOP OWNER" title="Manufacturer leftover stock" sub="Quality-approved finished pickles that manufacturers have published for shops. Quantities update live." />
      <SearchBox value={q} onChange={setQ} placeholder="Search pickle, manufacturer, batch or city" />
      {cats.length > 0 ? <Chips value={cat} onChange={setCat} options={[{ value: 'all', label: 'All categories' }, ...cats.map((c) => ({ value: c, label: c }))]} /> : null}
      {mfgs.length > 1 ? <Chips value={mfg} onChange={setMfg} options={[{ value: 'all', label: 'All manufacturers' }, ...mfgs.map((m) => ({ value: m, label: m }))]} /> : null}
      {data.error ? <ErrorBox message={data.error} onRetry={() => data.reload(true)} /> : null}
      {data.loading && !data.data ? <Loading /> : null}
      {!data.loading && !data.error && shown.length === 0 ? <Empty icon="cube-outline" title={list.length ? 'Nothing matches your search' : 'No stock is published right now'} text={list.length ? 'Try clearing the filters.' : 'When a manufacturer lists leftover pickles, they appear here.'} /> : null}
      {shown.map((l) => <ListingCard key={l.listingId} l={l} onPress={() => router.push({ pathname: '/shop-owner/newShopPickleDetails', params: { id: l.listingId } } as any)} />)}
    </MfgPage>
  );
}

function ListingCard({ l, onPress }: { l: BrowseListing; onPress: () => void }) {
  const sizes = offeredPacketSizes(l.allowedPacketGrams);
  return (
    <Card onPress={onPress} testID={`listing-${l.listingNo}`}>
      <View style={st.row}>
        {imgOk(l.image) ? <Image source={{ uri: l.image! }} style={st.img} contentFit="cover" /> : <View style={[st.img, st.imgFallback]}><Text style={st.imgText}>{l.productName.slice(0, 1)}</Text></View>}
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={st.title}>{l.productName}</Text>
          <Text style={st.muted}>{l.manufacturerName} · {l.manufacturerCity}</Text>
          <Text style={st.muted}>Batch {l.batchCode} · best before {fmtDate(l.expiryDate)}</Text>
        </View>
      </View>
      <View style={st.row}>
        <Pill label={`${fmtQty(l.remainingKg, 'kg')} available`} tone="good" />
        <Text style={st.price}>{money(l.pricePerKg)}/kg</Text>
      </View>
      <Text style={st.muted}>Packets: {sizes.map((g) => `${packetLabel(g)} (${money(pricePerPacket(l.pricePerKg, g))})`).join(' · ')}</Text>
    </Card>
  );
}
const st = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  img: { width: 56, height: 56, borderRadius: 12, backgroundColor: '#ECEFEA' },
  imgFallback: { alignItems: 'center', justifyContent: 'center' },
  imgText: { fontFamily: Fonts.sansBold, fontSize: 20, color: T.deepGreen },
  title: { fontFamily: Fonts.sansBold, fontSize: 15, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  price: { fontFamily: Fonts.sansBold, fontSize: 15, color: T.deepGreen },
});
