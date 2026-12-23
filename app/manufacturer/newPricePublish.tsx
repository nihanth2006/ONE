import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Field, Hero, Loading, MfgPage, Pill, ReasonDialog, Row, SearchBox, SectionTitle, fmtDate, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchListingProducts, fetchPriceHistory, publishPrice, type ListingProduct } from '@/services/newMfgRedesignService';
import { MARGIN_PRESETS, marginOf, pricesForSizes, totalCost } from '@/services/newPricingMath';
import { supabase } from '@/lib/supabase';
import { useAppStore } from '@/store/useAppStore';

interface Statement { id: string; batch_id: string | null; batch_code: string | null; product_name: string | null; cogs_per_kg: number | null; produced_kg: number | null }
const n = (v: string) => { const x = Number(String(v).replace(',', '.')); return Number.isFinite(x) ? x : 0; };

/** Pricing & price history. Selling Price = Total Cost / (1 − Gross Margin). You edit and approve the prices; existing orders keep the price they were placed at. */
export default function NewPricePublishScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const products = useAsyncData(fetchListingProducts);
  const statements = useAsyncData<Statement[]>(async () => {
    if (!supabase) return [];
    const { data } = await supabase.from('new_batch_cost_statements').select('id,batch_id,batch_code,product_name,cogs_per_kg,produced_kg').order('created_at', { ascending: false }).limit(100);
    return (data ?? []) as Statement[];
  });
  const [q, setQ] = useState('');
  const [prod, setProd] = useState<ListingProduct | null>(null);
  const [basis, setBasis] = useState<'saved' | 'manual'>('manual');
  const [stmt, setStmt] = useState<Statement | null>(null);
  const [lines, setLines] = useState({ ingredients: '', oil: '', packaging: '', labour: '', gas: '', overheads: '', additional: '' });
  const [yieldKg, setYieldKg] = useState('');
  const [margin, setMargin] = useState<string>('30'); const [custom, setCustom] = useState('');
  const [edited, setEdited] = useState<Record<string, string>>({});
  const [reason, setReason] = useState(''); const [confirm, setConfirm] = useState(false); const [busy, setBusy] = useState(false);
  const history = useAsyncData(() => fetchPriceHistory(prod?.id), [prod?.id]);

  const marginPct = margin === 'custom' ? n(custom) : Number(margin);
  const costPerKg = basis === 'saved' ? (stmt?.cogs_per_kg ?? 0) : (n(yieldKg) > 0 ? totalCost({ ingredients: n(lines.ingredients), oil: n(lines.oil), packaging: n(lines.packaging), labour: n(lines.labour), gas: n(lines.gas), overheads: n(lines.overheads), additional: n(lines.additional) }) / n(yieldKg) : 0);
  const suggested = useMemo(() => (costPerKg > 0 && marginPct > 0 ? pricesForSizes(costPerKg, marginPct) : []), [costPerKg, marginPct]);
  useEffect(() => { setEdited({}); }, [costPerKg, marginPct, prod?.id]);
  const price = (label: string, sug: number | null) => (edited[label] !== undefined ? n(edited[label]) : sug ?? 0);

  const savedForProd = (statements.data ?? []).filter((s) => prod && (s.product_name ?? '').toLowerCase() === prod.name.toLowerCase());
  const list = (products.data ?? []).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
  const changes = prod ? prod.sizes.map((s) => { const sug = suggested.find((x) => x.label === s.label); const np = price(s.label, sug?.price ?? null); return { label: s.label, current: s.price, next: np, cost: sug?.cost ?? 0 }; }).filter((c) => c.next > 0 && c.next !== c.current) : [];
  const canPublish = !!prod && changes.length > 0 && reason.trim().length >= 3 && suggested.length > 0;

  const publish = async () => {
    if (!prod) return; setConfirm(false); setBusy(true);
    try {
      const r = await publishPrice(prod.id, changes.map((c) => ({ label: c.label, price: Math.round(c.next) })), reason.trim(), basis === 'saved' ? stmt?.batch_id ?? null : null);
      showToast(`${r.changed} price(s) published to Customer Explore.`, 'success'); setReason(''); setEdited({}); await Promise.all([products.reload(false), history.reload(false)]);
      setProd((cur) => cur);
    } catch (e: any) { showToast(e?.message ?? 'Could not publish the prices.', 'error'); } finally { setBusy(false); }
  };

  return (
    <MfgPage title="Pricing & History" state={products} testID="price-publish-screen">
      <Hero kicker="CUSTOMER" title="Set and publish prices" sub="Selling Price = Total Cost ÷ (1 − Gross Margin). Review, edit and approve before anything reaches customers." />
      {products.error ? <ErrorBox message={products.error} onRetry={() => products.reload(true)} /> : null}
      <Button title="Open batch cost simulator" variant="secondary" onPress={() => router.push('/manufacturer/tools/cost-simulator' as any)} />
      <Button title="Packaging & labour costs" variant="secondary" onPress={() => router.push('/manufacturer/newProductCostInputs' as any)} />

      <SectionTitle>1. Choose a pickle</SectionTitle>
      <SearchBox value={q} onChange={setQ} placeholder="Search pickles" />
      {products.loading && !products.data ? <Loading /> : null}
      {!prod ? list.slice(0, 20).map((p) => (
        <Card key={p.id} onPress={() => { setProd(p); setStmt(null); }}>
          <Text style={st.title}>{p.name}</Text><Text style={st.muted}>{p.sizes.map((s) => `${s.label} ${money(s.price)}`).join(' · ') || 'No sizes'}</Text>
        </Card>
      )) : (
        <Card style={{ borderColor: '#075B25', borderWidth: 1.5 }}>
          <View style={st.head}><Text style={st.title}>{prod.name}</Text><Button title="Change" compact variant="secondary" onPress={() => setProd(null)} /></View>
          <Text style={st.muted}>Current: {prod.sizes.map((s) => `${s.label} ${money(s.price)}`).join(' · ')}</Text>
        </Card>
      )}

      {prod ? (
        <>
          <SectionTitle>2. Cost</SectionTitle>
          <Chips value={basis} onChange={setBasis} options={[{ value: 'manual', label: 'Enter costs' }, { value: 'saved', label: `Saved batch cost (${savedForProd.length})` }]} />
          {basis === 'saved' ? (
            savedForProd.length === 0 ? <Empty icon="calculator-outline" title="No saved cost statement" text="Save one in the batch cost simulator, or enter costs manually." /> :
            savedForProd.map((s) => (
              <Card key={s.id} onPress={() => setStmt(s)} style={stmt?.id === s.id ? { borderColor: '#075B25', borderWidth: 1.5 } : undefined}>
                <Text style={st.title}>Batch {s.batch_code ?? '—'}</Text><Text style={st.muted}>{s.produced_kg ?? '—'} kg produced · cost {money(s.cogs_per_kg)} per kg</Text>
              </Card>
            ))
          ) : (
            <Card>
              {(['ingredients', 'oil', 'packaging', 'labour', 'gas', 'overheads', 'additional'] as const).map((k) => (
                <Field key={k} label={`${k[0].toUpperCase()}${k.slice(1)} cost for the batch (₹)`} value={lines[k]} onChange={(v) => setLines((l) => ({ ...l, [k]: v }))} keyboardType="decimal-pad" />
              ))}
              <Field label="Finished quantity of the batch (kg)" value={yieldKg} onChange={setYieldKg} keyboardType="decimal-pad" />
            </Card>
          )}
          <Row label="Cost per kg" value={costPerKg > 0 ? money(costPerKg) : '—'} bold />

          <SectionTitle>3. Margin</SectionTitle>
          <Chips value={margin} onChange={setMargin} options={[...MARGIN_PRESETS.map((m) => ({ value: String(m), label: `${m}%` })), { value: 'custom', label: 'Custom' }]} />
          {margin === 'custom' ? <Field label="Custom gross margin (%)" value={custom} onChange={setCustom} keyboardType="decimal-pad" error={custom && !(n(custom) > 0 && n(custom) < 95) ? 'Use a value between 1 and 94.' : null} /> : null}

          <SectionTitle>4. Review prices</SectionTitle>
          {suggested.length === 0 ? <Text style={st.muted}>Enter the cost and a margin to see suggested prices.</Text> : prod.sizes.map((s) => {
            const sug = suggested.find((x) => x.label === s.label);
            if (!sug) return <Text key={s.label} style={st.muted}>{s.label}: no suggestion available for this size.</Text>;
            const val = edited[s.label] ?? String(sug.price ?? '');
            const real = marginOf(sug.cost, n(val));
            return (
              <Card key={s.label}>
                <View style={st.head}><Text style={st.title}>{s.label}</Text><Text style={st.muted}>Now {money(s.price)} · cost {money(sug.cost)}</Text></View>
                <Field label="New price (₹, whole rupees)" value={val} onChange={(v) => setEdited((e) => ({ ...e, [s.label]: v.replace(/[^0-9]/g, '') }))} keyboardType="numeric" />
                {real != null ? <Pill label={`Margin ${real.toFixed(1)}%`} tone={real < 0 ? 'bad' : real < 15 ? 'warn' : 'good'} /> : null}
              </Card>
            );
          })}
          <Field label="Reason for this price change" value={reason} onChange={setReason} placeholder="e.g. Oil price increase in this batch" />
          <Button title="Approve & publish to Customer Explore" loading={busy} disabled={!canPublish || busy} onPress={() => setConfirm(true)} testID="publish-price-btn" />
          <Text style={st.muted}>Orders already placed keep the price they were placed at.</Text>
          <ReasonDialog visible={confirm} title="Publish these prices?" message={changes.map((c) => `${c.label}: ${money(c.current)} → ${money(c.next)}`).join('\n')} confirmLabel="Publish" requireReason={false} onCancel={() => setConfirm(false)} onConfirm={publish} />
        </>
      ) : null}

      <SectionTitle>Price history</SectionTitle>
      {history.loading && !history.data ? <Loading /> : null}
      {!history.loading && (history.data ?? []).length === 0 ? <Empty icon="time-outline" title="No price changes yet" /> : null}
      {(history.data ?? []).slice(0, 60).map((h) => (
        <Card key={h.id}>
          <Row label={`${h.sizeLabel} · ${fmtDate(h.effectiveAt)}`} value={`${money(h.previousPrice)} → ${money(h.newPrice)}`} bold />
          <Text style={st.muted}>{h.reason}{h.batchCode ? ` · batch ${h.batchCode}` : ''}</Text>
        </Card>
      ))}
    </MfgPage>
  );
}
const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
});
