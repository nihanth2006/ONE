import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Field, Grid, Hero, Loading, MfgPage, Pill, Row, SearchBox, Stat, fmtDate, fmtQty, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchShopInventory, fetchShopStockLedger, recordShopStockMovement, type ShopStockLine } from '@/services/newMfgRedesignService';
import { packetLabel } from '@/services/newPacketConversion';
import { useRealtimeReload } from '@/components/shopowner/newShopUi';
import { useAppStore } from '@/store/useAppStore';

const pk = (n: number) => `${n} packet${n === 1 ? '' : 's'}`;

/** My Shop Stock: what has been confirmed received, by batch, plus the append-only ledger. Stock appears only after the shop owner confirms receipt. */
export default function ShopStockScreen() {
  const showToast = useAppStore((s) => s.showToast);
  const data = useAsyncData(async () => ({ stock: await fetchShopInventory(), ledger: await fetchShopStockLedger() }));
  useRealtimeReload(['new_shop_inventory'], () => { void data.reload(false); });
  const [tab, setTab] = useState<'stock' | 'ledger'>('stock');
  const [q, setQ] = useState('');
  const [mv, setMv] = useState<{ line: ShopStockLine; type: 'SOLD' | 'WRITTEN_OFF' } | null>(null);
  const [qty, setQty] = useState('1');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const stock = data.data?.stock ?? [];
  const ledger = data.data?.ledger ?? [];
  const byId = useMemo(() => new Map(stock.map((s) => [s.id, s])), [stock]);
  const shown = stock.filter((s) => { const t = q.trim().toLowerCase(); return !t || s.productName.toLowerCase().includes(t) || s.batchCode.toLowerCase().includes(t) || s.manufacturerName.toLowerCase().includes(t); });
  const availKg = stock.reduce((t, s) => t + (s.availablePackets * s.packetGrams) / 1000, 0);
  const availPk = stock.reduce((t, s) => t + s.availablePackets, 0);

  const qtyNum = Number(qty);
  const qtyOk = !!mv && Number.isInteger(qtyNum) && qtyNum >= 1 && qtyNum <= mv.line.availablePackets && (mv.type === 'SOLD' || note.trim().length >= 3);
  const open = (line: ShopStockLine, type: 'SOLD' | 'WRITTEN_OFF') => { setMv({ line, type }); setQty('1'); setNote(''); };
  const save = async () => {
    if (!mv || !qtyOk) return; const m = mv; setBusy(true);
    try { await recordShopStockMovement(m.line.id, m.type, qtyNum, note.trim() || undefined); showToast(m.type === 'SOLD' ? 'Sale recorded.' : 'Write-off recorded.', 'success'); setMv(null); setQty('1'); setNote(''); await data.reload(false); }
    catch (e: any) { showToast(e?.message ?? 'Could not record that.', 'error'); } finally { setBusy(false); }
  };
  return (
    <MfgPage title="My Shop Stock" showBack={false} state={data} testID="shop-stock-screen">
      <Hero kicker="SHOP OWNER" title="Pickles in my shop" sub="Added when you confirm a delivery. Every batch stays traceable to its manufacturer." />
      <Grid><Stat icon="cube-outline" label="Available" value={fmtQty(availKg, 'kg')} sub={`${availPk} packets`} tone="good" /><Stat icon="layers-outline" label="Batch lines" value={stock.length} /></Grid>
      <Chips value={tab} onChange={setTab} options={[{ value: 'stock', label: 'Stock' }, { value: 'ledger', label: 'Stock ledger' }]} />
      {data.error ? <ErrorBox message={data.error} onRetry={() => data.reload(true)} /> : null}
      {data.loading && !data.data ? <Loading /> : null}
      {mv ? (
        <Card testID="shop-stock-movement-form">
          <Text style={st.title}>{mv.type === 'SOLD' ? 'Record a sale' : 'Write off packets'}</Text>
          <Text style={st.muted}>{mv.line.productName} · {packetLabel(mv.line.packetGrams)} · batch {mv.line.batchCode} · {mv.line.availablePackets} available</Text>
          <Field label="Packets" value={qty} onChange={(v) => setQty(v.replace(/[^0-9]/g, ''))} keyboardType="numeric" />
          <Field label={mv.type === 'WRITTEN_OFF' ? 'Reason (required)' : 'Note (optional)'} value={note} onChange={setNote} />
          <View style={st.actions}><Button title="Save" compact loading={busy} disabled={!qtyOk || busy} onPress={save} /><Button title="Cancel" compact variant="secondary" onPress={() => setMv(null)} /></View>
        </Card>
      ) : null}
      {tab === 'stock' ? (
        <>
          <SearchBox value={q} onChange={setQ} placeholder="Search pickle, batch or manufacturer" />
          {!data.loading && shown.length === 0 ? <Empty icon="cube-outline" title="No stock yet" text="Confirm a delivery to see it here." /> : null}
          {shown.map((s) => (
            <Card key={s.id} testID={`shop-stock-${s.batchCode}`}>
              <View style={st.head}><Text style={st.title}>{s.productName}</Text><Pill label={`${s.availablePackets} × ${packetLabel(s.packetGrams)}`} tone={s.availablePackets > 0 ? 'good' : 'neutral'} /></View>
              <Text style={st.muted}>{s.manufacturerName} · batch {s.batchCode}{s.expiryDate ? ` · best before ${fmtDate(s.expiryDate)}` : ''}</Text>
              <Row label="Received" value={pk(s.receivedPackets)} />
              <Row label="Sold" value={pk(s.soldPackets)} />
              {s.writtenOffPackets > 0 ? <Row label="Written off" value={pk(s.writtenOffPackets)} /> : null}
              <Row label="Available weight" value={fmtQty((s.availablePackets * s.packetGrams) / 1000, 'kg')} bold />
              <Text style={st.muted}>Cost {money(s.pricePerKg)}/kg · received {fmtDate(s.receivedAt)}</Text>
              {s.availablePackets > 0 ? <View style={st.actions}><Button title="Record sale" compact onPress={() => open(s, 'SOLD')} /><Button title="Write off" compact variant="secondary" onPress={() => open(s, 'WRITTEN_OFF')} /></View> : null}
            </Card>
          ))}
        </>
      ) : (
        <>
          {!data.loading && ledger.length === 0 ? <Empty icon="receipt-outline" title="No ledger entries yet" /> : null}
          {ledger.map((e) => { const s = byId.get(e.inventoryId); return (
            <Card key={e.id}>
              <View style={st.head}><Text style={st.title}>{e.entryType.replace('_', ' ')}</Text><Text style={st.muted}>{fmtDate(e.createdAt)}</Text></View>
              <Text style={st.muted}>{s ? `${s.productName} · ${packetLabel(s.packetGrams)} · batch ${s.batchCode}` : 'Stock line'}</Text>
              <Row label={`${e.packets} packets`} value={fmtQty(e.kg, 'kg')} />
              {e.note ? <Text style={st.muted}>{e.note}</Text> : null}
            </Card>
          ); })}
        </>
      )}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  actions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});
