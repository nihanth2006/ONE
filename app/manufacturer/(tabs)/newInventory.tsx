import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { useRouter } from 'expo-router';
import { Button } from '@/components/common/Button';
import { Card, Chips, Empty, ErrorBox, Hero, Loading, MfgPage, Pill, Row, SearchBox, Stat, Grid, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { LEDGERS, fetchFinishedStock, fetchLedger, type FinishedStockRow, type LedgerKind } from '@/services/newMfgRedesignService';
import { supabase } from '@/lib/supabase';

type Segment = 'raw' | 'finished' | 'ledger';

interface RawLotRow {
  id: string; lotCode: string; material: string; supplier: string; procurementId: string | null; receiptNo: string | null; unit: string;
  received: number; used: number; reserved: number; remaining: number; receivedAt: string | null; expiry: string | null; status: string;
}

const num = (v: unknown) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };

async function fetchRawLots(): Promise<RawLotRow[]> {
  if (!supabase) throw new Error('Backend is not configured.');
  const { data, error } = await supabase.from('new_raw_material_lots').select('*').order('received_at', { ascending: true });
  if (error) throw new Error(error.message);
  const lots = data ?? [];
  const poIds = Array.from(new Set(lots.map((l: any) => l.purchase_order_id).filter(Boolean)));
  const rcIds = Array.from(new Set(lots.map((l: any) => l.receipt_id).filter(Boolean)));
  const [pos, rcs] = await Promise.all([
    poIds.length ? supabase.from('new_purchase_orders').select('id,po_number').in('id', poIds) : Promise.resolve({ data: [] as any[] }),
    rcIds.length ? supabase.from('new_material_receipts').select('id,receipt_no').in('id', rcIds) : Promise.resolve({ data: [] as any[] }),
  ]);
  const poMap = new Map((pos.data ?? []).map((p: any) => [p.id, p.po_number]));
  const rcMap = new Map((rcs.data ?? []).map((r: any) => [r.id, r.receipt_no]));
  const today = new Date().toISOString().slice(0, 10);
  return lots.map((l: any) => {
    const remaining = num(l.on_hand_quantity);
    const expired = !!l.expiry_date && String(l.expiry_date).slice(0, 10) < today;
    return {
      id: l.id, lotCode: l.lot_code, material: l.material_name, supplier: l.supplier_name || '—', procurementId: poMap.get(l.purchase_order_id) ?? null, receiptNo: rcMap.get(l.receipt_id) ?? null,
      unit: l.unit, received: num(l.received_quantity), used: Math.max(0, num(l.received_quantity) - remaining), reserved: num(l.reserved_quantity), remaining,
      receivedAt: l.received_at, expiry: l.expiry_date, status: expired ? 'EXPIRED' : l.status === 'QUARANTINE' ? 'QUARANTINE' : remaining <= 0 ? 'DEPLETED' : 'ACTIVE',
    };
  });
}

/** Inventory has exactly three sections: Raw Stock, Finished Stock and Ledgers. Every figure is read from Supabase. */
export default function ManufacturerInventoryTabScreen() {
  const router = useRouter();
  const [segment, setSegment] = useState<Segment>('raw');
  const raw = useAsyncData(fetchRawLots);
  const fin = useAsyncData(fetchFinishedStock);
  const [kind, setKind] = useState<LedgerKind>('raw');
  const ledger = useAsyncData(() => fetchLedger(kind), [kind]);
  const [q, setQ] = useState('');
  const [rawFilter, setRawFilter] = useState<'all' | 'active' | 'expiring' | 'expired' | 'depleted'>('all');
  const [finFilter, setFinFilter] = useState<'all' | 'available' | 'expiring' | 'damaged' | 'unpublished'>('all');
  const [openLot, setOpenLot] = useState<string | null>(null);

  // Stock changes elsewhere (receipt, batch consumed, publish) show up here without a manual refresh.
  useEffect(() => {
    if (!supabase) return;
    const client = supabase; let t: ReturnType<typeof setTimeout> | null = null;
    const bump = () => { if (t) clearTimeout(t); t = setTimeout(() => { void raw.reload(false); void fin.reload(false); }, 600); };
    const ch = client.channel(`mfg-inventory-${Date.now()}`).on('postgres_changes' as any, { event: '*', schema: 'public', table: 'new_finished_batch_stock' }, bump).on('postgres_changes' as any, { event: '*', schema: 'public', table: 'new_batch_publications' }, bump).subscribe();
    return () => { if (t) clearTimeout(t); void client.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const soon = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const rawList = useMemo(() => (raw.data ?? []).filter((r) => {
    if (q && !`${r.material} ${r.supplier} ${r.lotCode} ${r.procurementId ?? ''} ${r.receiptNo ?? ''}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (rawFilter === 'active') return r.status === 'ACTIVE';
    if (rawFilter === 'expired') return r.status === 'EXPIRED';
    if (rawFilter === 'depleted') return r.status === 'DEPLETED';
    if (rawFilter === 'expiring') return r.status === 'ACTIVE' && !!r.expiry && String(r.expiry).slice(0, 10) <= soon;
    return true;
  }), [raw.data, q, rawFilter, soon]);
  const finList = useMemo(() => (fin.data ?? []).filter((r) => {
    if (q && !`${r.productName} ${r.batchCode} ${r.category}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (finFilter === 'available') return r.availableJars > 0;
    if (finFilter === 'damaged') return r.damagedJars > 0;
    if (finFilter === 'unpublished') return !r.isPublished;
    if (finFilter === 'expiring') return r.availableJars > 0 && !!r.expiryDate && String(r.expiryDate).slice(0, 10) <= soon;
    return true;
  }), [fin.data, q, finFilter, soon]);

  const state = segment === 'raw' ? raw : segment === 'finished' ? fin : ledger;
  const totals = useMemo(() => (fin.data ?? []).reduce((a, r) => ({ avail: a.avail + r.availableJars, res: a.res + r.reservedJars, out: a.out + r.outletJars, sold: a.sold + r.soldJars, dmg: a.dmg + r.damagedJars }), { avail: 0, res: 0, out: 0, sold: 0, dmg: 0 }), [fin.data]);

  return (
    <MfgPage title="Inventory" showBack={false} state={state} testID="manufacturer-inventory-screen">
      <Hero kicker="INVENTORY" title="Stock you can trust" sub="Raw stock, finished stock and the six ledgers. Every change has an auditable record." />
      <Chips value={segment} onChange={(v) => { setSegment(v); setQ(''); }} options={[{ value: 'raw', label: 'Raw Stock' }, { value: 'finished', label: 'Finished Stock' }, { value: 'ledger', label: 'Ledgers' }]} />

      {segment !== 'ledger' ? <SearchBox value={q} onChange={setQ} placeholder={segment === 'raw' ? 'Search ingredient, supplier, lot, procurement or receipt ID' : 'Search pickle or batch'} /> : null}
      {state.error ? <ErrorBox message={state.error} onRetry={() => state.reload(true)} /> : null}

      {segment === 'raw' ? (
        <>
          <Button title="Record opening stock" variant="secondary" compact onPress={() => router.push('/manufacturer/newOpeningStock' as any)} />
          <Chips value={rawFilter} onChange={setRawFilter} options={[{ value: 'all', label: 'All' }, { value: 'active', label: 'In stock' }, { value: 'expiring', label: 'Expiring ≤30d' }, { value: 'expired', label: 'Expired' }, { value: 'depleted', label: 'Used up' }]} />
          {raw.loading && !raw.data ? <Loading /> : null}
          {!raw.loading && rawList.length === 0 ? <Empty icon="layers-outline" title="No raw stock lots" text="Stock appears here after you record a goods receipt for a delivery." /> : null}
          {rawList.map((r) => (
            <Card key={r.id} onPress={() => setOpenLot(openLot === r.id ? null : r.id)} testID={`raw-lot-${r.lotCode}`}>
              <View style={st.head}><Text style={st.title}>{r.material}</Text><Pill label={r.status} /></View>
              <Text style={st.muted}>{r.supplier} · Lot {r.lotCode}</Text>
              <View style={st.cols}>
                <Col label="Received" value={fmtQty(r.received, r.unit)} /><Col label="Used" value={fmtQty(r.used, r.unit)} /><Col label="Remaining" value={fmtQty(r.remaining, r.unit)} bold /><Col label="Reserved" value={fmtQty(r.reserved, r.unit)} />
              </View>
              <Text style={st.muted}>Procurement {r.procurementId ?? '—'} · Receipt {r.receiptNo ?? '—'} · Received {fmtDate(r.receivedAt)} · Expiry {fmtDate(r.expiry)}</Text>
              {openLot === r.id ? <LotHistory lotId={r.id} unit={r.unit} /> : <Text style={st.hint}>Tap for this lot’s history</Text>}
            </Card>
          ))}
        </>
      ) : null}

      {segment === 'finished' ? (
        <>
          <Grid>
            <Stat icon="checkmark-circle-outline" label="Available" value={totals.avail} tone="good" />
            <Stat icon="lock-closed-outline" label="Reserved" value={totals.res} />
            <Stat icon="storefront-outline" label="Outlet" value={totals.out} />
            <Stat icon="bag-check-outline" label="Sold" value={totals.sold} />
            <Stat icon="warning-outline" label="Damaged / expired" value={totals.dmg} tone={totals.dmg > 0 ? 'alert' : 'neutral'} />
          </Grid>
          <Chips value={finFilter} onChange={setFinFilter} options={[{ value: 'all', label: 'All' }, { value: 'available', label: 'Available' }, { value: 'expiring', label: 'Expiring ≤30d' }, { value: 'damaged', label: 'Damaged' }, { value: 'unpublished', label: 'Not published' }]} />
          {fin.loading && !fin.data ? <Loading /> : null}
          {!fin.loading && finList.length === 0 ? <Empty icon="ribbon-outline" title="No finished stock" text="Packed, quality-approved jars appear here once you push a batch to customer stock." /> : null}
          {finList.map((r) => <FinishedCard key={r.finishedStockId} r={r} />)}
        </>
      ) : null}

      {segment === 'ledger' ? (
        <>
          <Chips value={kind} onChange={setKind} options={LEDGERS.map((l) => ({ value: l.kind, label: l.title }))} />
          <Text style={st.muted}>{LEDGERS.find((l) => l.kind === kind)?.hint}</Text>
          {ledger.loading && !ledger.data ? <Loading /> : null}
          {!ledger.loading && (ledger.data ?? []).length === 0 ? <Empty icon="document-text-outline" title="No entries yet" text="Entries are written automatically when stock moves." /> : null}
          {(ledger.data ?? []).map((l, i) => (
            <Card key={`${l.ref}-${l.at}-${i}`}>
              <View style={st.head}><Text style={st.title} numberOfLines={2}>{l.title}</Text>{l.status ? <Pill label={l.status} /> : null}</View>
              {l.subtitle ? <Text style={st.muted}>{l.subtitle}</Text> : null}
              <Row label={`${fmtDate(l.at)}${l.ref ? ` · ${l.ref}` : ''}`} value={`${l.qty != null ? fmtQty(l.qty, l.unit) : ''}${l.amount != null ? `  ${money(l.amount)}` : ''}`} bold />
              {l.balance != null ? <Row label="Balance after" value={fmtQty(l.balance, l.unit)} /> : null}
            </Card>
          ))}
        </>
      ) : null}
    </MfgPage>
  );
}

const Col = ({ label, value, bold }: { label: string; value: string; bold?: boolean }) => (
  <View style={{ flex: 1, minWidth: 70 }}><Text style={st.colLabel}>{label}</Text><Text style={[st.colValue, bold && { fontFamily: Fonts.sansBold }]}>{value}</Text></View>
);

function FinishedCard({ r }: { r: FinishedStockRow }) {
  return (
    <Card testID={`finished-${r.batchCode}-${r.sizeLabel}`}>
      <View style={st.head}><Text style={st.title}>{r.productName} · {r.sizeLabel}</Text><Pill label={r.qualityStatus} /></View>
      <Text style={st.muted}>Batch {r.batchCode}{r.recipeRevision != null ? ` · recipe v${r.recipeRevision}` : ''} · {r.isPublished ? 'Published' : 'Not published'} · {money(r.customerPrice)}</Text>
      <View style={st.cols}>
        <Col label="Packed" value={String(r.packagedJars)} /><Col label="Available" value={String(r.availableJars)} bold /><Col label="Reserved" value={String(r.reservedJars)} /><Col label="Outlet" value={String(r.outletJars)} /><Col label="Sold" value={String(r.soldJars)} /><Col label="Damaged" value={String(r.damagedJars)} />
      </View>
      <Text style={st.muted}>Made {fmtDate(r.manufacturedOn)} · Best before {fmtDate(r.expiryDate)}</Text>
    </Card>
  );
}

function LotHistory({ lotId, unit }: { lotId: string; unit: string }) {
  const h = useAsyncData(async () => {
    if (!supabase) throw new Error('Backend is not configured.');
    const { data, error } = await supabase.from('new_raw_material_ledger').select('id,entry_type,quantity,on_hand_after,ref_type,ref_id,note,created_at').eq('lot_id', lotId).order('created_at', { ascending: false }).limit(50);
    if (error) throw new Error(error.message);
    return data ?? [];
  }, [lotId]);
  if (h.loading) return <Loading text="Loading history…" />;
  if (h.error) return <ErrorBox message={h.error} onRetry={() => h.reload(true)} />;
  if (!(h.data ?? []).length) return <Text style={st.muted}>No history yet.</Text>;
  return (
    <View style={{ gap: 6, borderTopWidth: 1, borderTopColor: '#E7E1D2', paddingTop: 8 }}>
      {(h.data ?? []).map((e: any) => (
        <Row key={e.id} label={`${fmtDate(e.created_at)} · ${e.entry_type}${e.ref_type ? ` · ${e.ref_type}` : ''}${e.note ? ` · ${e.note}` : ''}`} value={`${fmtQty(num(e.quantity), unit)} → ${fmtQty(num(e.on_hand_after), unit)}`} />
      ))}
    </View>
  );
}

const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  hint: { fontFamily: Fonts.sansMedium, fontSize: 11, color: '#075B25' },
  cols: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  colLabel: { fontFamily: Fonts.sans, fontSize: 10.5, color: T.mutedText },
  colValue: { fontFamily: Fonts.sansMedium, fontSize: 13, color: T.deepGreen },
});
