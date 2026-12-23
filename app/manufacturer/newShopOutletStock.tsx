import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Empty, ErrorBox, Field, Hero, Loading, MfgPage, Pill, ReasonDialog, Row, SectionTitle, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { closeOutletListing, fetchFinishedStock, fetchOutletListings, listOutletStock, type FinishedStockRow, type OutletListing } from '@/services/newMfgRedesignService';
import { convertStock } from '@/services/newPacketConversion';
import { useAppStore } from '@/store/useAppStore';

/** Outlet Stock Management. Only quality-approved, unexpired, non-damaged, non-reserved jars can be moved to the outlet pool. */
export default function NewShopOutletStockScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const stock = useAsyncData(fetchFinishedStock);
  const lists = useAsyncData(fetchOutletListings);
  const [pick, setPick] = useState<FinishedStockRow | null>(null);
  const [jars, setJars] = useState(''); const [price, setPrice] = useState(''); const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState<OutletListing | null>(null);

  const eligible = useMemo(() => (stock.data ?? []).filter((r) => r.qualityStatus === 'ELIGIBLE' && r.availableJars > 0), [stock.data]);
  const jarsN = Math.floor(Number(jars));
  const kg = pick && jarsN > 0 ? (jarsN * pick.grams) / 1000 : 0;
  const err = pick ? (!(jarsN > 0) ? 'Enter a whole number of jars.' : jarsN > pick.availableJars ? `Only ${pick.availableJars} unreserved jar(s) are available.` : !(Number(price) > 0) ? 'Enter the price per kg.' : null) : null;

  const submit = async () => {
    if (!pick || err) return;
    setBusy(true);
    try { await listOutletStock(pick.finishedStockId, jarsN, Number(price)); showToast(`${kg} kg listed for shop owners.`, 'success'); setPick(null); setJars(''); setPrice(''); await Promise.all([stock.reload(false), lists.reload(false)]); }
    catch (e: any) { showToast(e?.message ?? 'Could not list this stock.', 'error'); } finally { setBusy(false); }
  };
  const close = async () => {
    if (!closing) return; const l = closing; setClosing(null);
    try { const r = await closeOutletListing(l.id); showToast(`Listing closed. ${r?.returnedJars ?? 0} whole jar(s) returned to customer stock.`, 'success'); await Promise.all([stock.reload(false), lists.reload(false)]); }
    catch (e: any) { showToast(e?.message ?? 'Could not close this listing.', 'error'); }
  };
  const active = (lists.data ?? []).filter((l) => l.status === 'ACTIVE');
  const closed = (lists.data ?? []).filter((l) => l.status !== 'ACTIVE');

  return (
    <MfgPage title="Outlet Stock" state={stock} testID="outlet-stock-screen">
      <Hero kicker="SHOP OWNER" title="Stock for shop owners" sub="Move whole jars from customer stock into a kilogram pool that shop owners can request in small packets." />
      {stock.error ? <ErrorBox message={stock.error} onRetry={() => stock.reload(true)} /> : null}
      <Button title="Packet conversion calculator" variant="secondary" onPress={() => router.push('/manufacturer/newPacketCalculator' as any)} />

      <SectionTitle>Active outlet listings</SectionTitle>
      {lists.loading && !lists.data ? <Loading /> : null}
      {!lists.loading && active.length === 0 ? <Empty icon="storefront-outline" title="Nothing listed" text="List stock below so shop owners can request it." /> : null}
      {active.map((l) => (
        <Card key={l.id} testID={`listing-${l.listingNo}`}>
          <Text style={st.title}>{l.productName}</Text>
          <Text style={st.muted}>{l.listingNo} · Batch {l.batchCode} · Best before {fmtDate(l.expiryDate)}</Text>
          <Row label="Remaining / listed" value={`${fmtQty(l.remainingKg, 'kg')} / ${fmtQty(l.initialKg, 'kg')}`} bold />
          <Row label="Price per kg" value={money(l.pricePerKg)} />
          <Text style={st.muted}>Packets possible: {convertStock(l.remainingKg).filter((r) => [50, 250, 500, 1000].includes(r.grams)).map((r) => `${r.packets}×${r.label}`).join(' · ')}</Text>
          <Button title="Close listing" variant="secondary" compact onPress={() => setClosing(l)} />
        </Card>
      ))}

      <SectionTitle>List more stock</SectionTitle>
      {stock.loading && !stock.data ? <Loading /> : null}
      {!stock.loading && eligible.length === 0 ? <Empty icon="ribbon-outline" title="No saleable stock" text="Only quality-approved, unexpired, unreserved jars can be listed." /> : null}
      {eligible.map((r) => (
        <Card key={r.finishedStockId} onPress={() => { setPick(r); setJars(''); setPrice(''); }} style={pick?.finishedStockId === r.finishedStockId ? { borderColor: '#075B25', borderWidth: 1.5 } : undefined}>
          <View style={st.head}><Text style={st.title}>{r.productName} · {r.sizeLabel}</Text><Pill label={`${r.availableJars} jars`} tone="good" /></View>
          <Text style={st.muted}>Batch {r.batchCode} · Best before {fmtDate(r.expiryDate)} · Reserved {r.reservedJars}</Text>
        </Card>
      ))}
      {pick ? (
        <Card style={{ borderColor: '#075B25', borderWidth: 1.5 }}>
          <Text style={st.title}>List {pick.productName} · {pick.sizeLabel}</Text>
          <Field label={`Jars to move (max ${pick.availableJars})`} value={jars} onChange={setJars} keyboardType="numeric" />
          <Field label="Price per kg for shop owners (₹)" value={price} onChange={setPrice} keyboardType="numeric" />
          {kg > 0 ? <Text style={st.muted}>This moves {kg} kg out of customer stock.</Text> : null}
          {err && (jars || price) ? <Text style={st.err}>{err}</Text> : null}
          <Button title="List for shop owners" loading={busy} disabled={busy || !!err} onPress={submit} />
        </Card>
      ) : null}

      {closed.length ? <SectionTitle>Closed listings</SectionTitle> : null}
      {closed.map((l) => (<Card key={l.id}><Text style={st.title}>{l.productName}</Text><Text style={st.muted}>{l.listingNo} · {fmtQty(l.initialKg, 'kg')} listed · {l.returnedJars} jar(s) returned</Text></Card>))}

      <ReasonDialog visible={!!closing} title="Close this listing?" message="Whole jars worth of the remaining kilograms go back to customer stock. Approved shop requests keep their allocation." confirmLabel="Close listing" requireReason={false} onCancel={() => setClosing(null)} onConfirm={close} />
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  err: { fontFamily: Fonts.sans, fontSize: 11.5, color: '#9A2A12' },
});
