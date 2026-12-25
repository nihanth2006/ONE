import React, { useMemo, useState } from 'react';
import { useRouter } from 'expo-router';
import { Image, Pressable, StyleSheet, Switch, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Chips, Empty, ErrorBox, Field, Hero, Loading, MfgPage, Pill, ReasonDialog, SearchBox, SectionTitle, money, useAsyncData } from '@/components/manufacturer/newMfgUi';
import { fetchListingProducts, fetchMyCombos, saveCombo, setComboActive, setProductListing, uploadProductImage, type ListingProduct } from '@/services/newMfgRedesignService';
import { useAppStore } from '@/store/useAppStore';

type Filter = 'all' | 'published' | 'hidden' | 'featured';

/** Customer Home management: publish / hide, feature, order, description, promo line, image and combo offers. Changes reach the customer app immediately. */
export default function NewCustomerHomeManagementScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const products = useAsyncData(fetchListingProducts);
  const combos = useAsyncData(fetchMyCombos);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [busy, setBusy] = useState<string | null>(null);
  const [edit, setEdit] = useState<ListingProduct | null>(null);
  const [desc, setDesc] = useState(''); const [promo, setPromo] = useState('');
  const [confirmHide, setConfirmHide] = useState<ListingProduct | null>(null);

  const list = useMemo(() => (products.data ?? []).filter((p) => {
    if (q && !`${p.name} ${p.category}`.toLowerCase().includes(q.toLowerCase())) return false;
    return filter === 'all' || (filter === 'published' && p.isActive) || (filter === 'hidden' && !p.isActive) || (filter === 'featured' && p.isFeatured);
  }), [products.data, q, filter]);

  const run = async (id: string, fn: () => Promise<any>, ok: string) => {
    setBusy(id);
    try { await fn(); showToast(ok, 'success'); await products.reload(false); } catch (e: any) { showToast(e?.message ?? 'Could not save.', 'error'); } finally { setBusy(null); }
  };
  const move = (p: ListingProduct, dir: -1 | 1) => run(p.id, () => setProductListing(p.id, { displayOrder: Math.max(0, p.displayOrder + dir) }), 'Order updated.');
  const upload = async (p: ListingProduct) => {
    setBusy(p.id);
    try {
      const r = await uploadProductImage();
      if (r.cancelled) return;
      if (!r.url) { showToast(r.error ?? 'Could not upload the image.', 'error'); return; }
      await setProductListing(p.id, { image: r.url }); showToast('Image updated.', 'success'); await products.reload(false);
    } catch (e: any) { showToast(e?.message ?? 'Could not save the image.', 'error'); } finally { setBusy(null); }
  };
  const openEdit = (p: ListingProduct) => { setEdit(p); setDesc(p.description ?? ''); setPromo(p.promoText ?? ''); };

  return (
    <MfgPage title="Customer Home" state={products} testID="customer-home-management">
      <Hero kicker="CUSTOMER HOME SCREEN" title="What customers see" sub="Publish or hide a pickle, feature it, change its order, description, image and promo line. Prices are set from the cost simulator so history is kept." />
      {products.error ? <ErrorBox message={products.error} onRetry={() => products.reload(true)} /> : null}
      <SearchBox value={q} onChange={setQ} placeholder="Search pickles or categories" />
      <Chips value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'published', label: 'Published' }, { value: 'hidden', label: 'Hidden' }, { value: 'featured', label: 'Featured' }]} />
      {products.loading && !products.data ? <Loading /> : null}
      {!products.loading && list.length === 0 ? <Empty title="No pickles match" text="Change the search or filter." /> : null}

      {list.map((p) => (
        <Card key={p.id} testID={`listing-${p.id}`}>
          <View style={st.row}>
            {p.image ? <Image source={{ uri: p.image }} style={st.img} /> : <View style={[st.img, st.noImg]}><Text style={st.muted}>No image</Text></View>}
            <View style={{ flex: 1, gap: 3 }}>
              <Text style={st.name} numberOfLines={2}>{p.name}</Text>
              <Text style={st.muted}>{p.category || 'Uncategorised'} · {money(p.price)} · {p.availableJars} jars</Text>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Pill label={p.isActive ? 'Published' : 'Hidden'} tone={p.isActive ? 'good' : 'neutral'} />
                {p.isFeatured ? <Pill label="Featured" tone="info" /> : null}
                {!p.isAvailable ? <Pill label="Out of stock" tone="warn" /> : null}
              </View>
              {p.promoText ? <Text style={st.promo} numberOfLines={2}>“{p.promoText}”</Text> : null}
            </View>
          </View>
          <View style={st.switchRow}>
            <Text style={st.label}>Visible to customers</Text>
            <Switch value={p.isActive} disabled={busy === p.id} onValueChange={(v) => (v ? run(p.id, () => setProductListing(p.id, { isActive: true }), `${p.name} is now published.`) : setConfirmHide(p))} />
          </View>
          <View style={st.switchRow}>
            <Text style={st.label}>Featured on Home</Text>
            <Switch value={p.isFeatured} disabled={busy === p.id} onValueChange={(v) => run(p.id, () => setProductListing(p.id, { isFeatured: v, featuredOrder: v ? 1 : undefined }), v ? 'Featured.' : 'Removed from featured.')} />
          </View>
          <View style={st.actions}>
            <Button title="Move up" compact variant="secondary" disabled={busy === p.id || p.displayOrder <= 0} onPress={() => move(p, -1)} />
            <Button title="Move down" compact variant="secondary" disabled={busy === p.id} onPress={() => move(p, 1)} />
            <Button title="Edit text" compact variant="secondary" onPress={() => openEdit(p)} />
            <Button title="Change image" compact variant="secondary" disabled={busy === p.id} onPress={() => upload(p)} />
          </View>
        </Card>
      ))}

      <Button title="Out-of-stock controls & restock alerts" variant="secondary" onPress={() => router.push('/manufacturer/newOutStockManagement' as any)} />

      <SectionTitle>Combo offers</SectionTitle>
      <ComboManager products={products.data ?? []} combos={combos} />

      <ReasonDialog visible={!!confirmHide} title={`Hide ${confirmHide?.name ?? 'this pickle'}?`} message="Customers will no longer see it on Home or Explore. Existing orders are not affected." confirmLabel="Hide" danger requireReason={false}
        onCancel={() => setConfirmHide(null)} onConfirm={() => { const p = confirmHide!; setConfirmHide(null); void run(p.id, () => setProductListing(p.id, { isActive: false }), `${p.name} is hidden.`); }} />

      {edit ? (
        <Card style={{ borderColor: T.forestGreen, borderWidth: 1.5 }}>
          <Text style={st.name}>Edit “{edit.name}”</Text>
          <Field label="Description (at least 10 characters)" value={desc} onChange={setDesc} multiline />
          <Field label="Promo line (optional, 160 characters)" value={promo} onChange={setPromo} placeholder="e.g. Fresh batch, limited stock" />
          <View style={st.actions}>
            <Button title="Save" compact loading={busy === edit.id} onPress={() => run(edit.id, async () => { await setProductListing(edit.id, { description: desc.trim() ? desc : undefined, promoText: promo.trim() ? promo : undefined, clearPromo: !promo.trim() && !!edit.promoText }); setEdit(null); }, 'Saved.')} />
            <Button title="Close" compact variant="secondary" onPress={() => setEdit(null)} />
          </View>
        </Card>
      ) : null}
    </MfgPage>
  );
}

function ComboManager({ products, combos }: { products: ListingProduct[]; combos: ReturnType<typeof useAsyncData<Awaited<ReturnType<typeof fetchMyCombos>>>> }) {
  const showToast = useAppStore((s) => s.showToast);
  const [title, setTitle] = useState(''); const [desc, setDesc] = useState(''); const [size, setSize] = useState('500 g'); const [price, setPrice] = useState('');
  const [picked, setPicked] = useState<string[]>([]); const [busy, setBusy] = useState(false);
  const sellable = products.filter((p) => p.sizes.some((s) => s.label === size));
  const sepTotal = picked.reduce((t, id) => t + (products.find((p) => p.id === id)?.sizes.find((s) => s.label === size)?.price ?? 0), 0);
  const create = async () => {
    setBusy(true);
    try {
      await saveCombo({ title, description: desc, sizeLabel: size, offerPrice: Math.round(Number(price)), items: picked.map((productId) => ({ productId, quantity: 1 })), isActive: true });
      showToast('Combo published.', 'success'); setTitle(''); setDesc(''); setPrice(''); setPicked([]); await combos.reload(false);
    } catch (e: any) { showToast(e?.message ?? 'Could not save the combo.', 'error'); } finally { setBusy(false); }
  };
  return (
    <View style={{ gap: 10 }}>
      {combos.error ? <ErrorBox message={combos.error} onRetry={() => combos.reload(true)} /> : null}
      {(combos.data ?? []).length === 0 && !combos.loading ? <Empty icon="gift-outline" title="No combos yet" text="Create one below to show a bundle price on the customer Home." /> : null}
      {(combos.data ?? []).map((c) => (
        <Card key={c.id}>
          <View style={st.switchRow}><Text style={st.name}>{c.title}</Text><Switch value={c.isActive} onValueChange={async (v) => { try { await setComboActive(c.id, v); await combos.reload(false); } catch (e: any) { showToast(e?.message ?? 'Could not change the combo.', 'error'); } }} /></View>
          <Text style={st.muted}>{c.items.length} pickles · {c.sizeLabel} · {money(c.offerPrice)} (separately {money(c.originalPrice)})</Text>
        </Card>
      ))}
      <Card>
        <Text style={st.name}>New combo</Text>
        <Field label="Title" value={title} onChange={setTitle} />
        <Field label="Description" value={desc} onChange={setDesc} />
        <Chips value={size} onChange={(v) => { setSize(v); setPicked([]); }} options={[{ value: '250 g', label: '250 g' }, { value: '500 g', label: '500 g' }, { value: '1 kg', label: '1 kg' }]} />
        <Text style={st.label}>Choose at least two pickles (one jar each)</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {sellable.map((p) => (
            <Pressable key={p.id} onPress={() => setPicked((cur) => (cur.includes(p.id) ? cur.filter((x) => x !== p.id) : [...cur, p.id]))} style={[st.tag, picked.includes(p.id) && st.tagOn]}>
              <Text style={[st.tagText, picked.includes(p.id) && { color: '#FFFFFF' }]}>{p.name}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={st.muted}>Bought separately: {money(sepTotal)} — the combo price must be lower.</Text>
        <Field label="Combo price (₹)" value={price} onChange={setPrice} keyboardType="numeric" />
        <Button title="Publish combo" loading={busy} disabled={busy || picked.length < 2 || !title.trim() || !(Number(price) > 0)} onPress={create} />
      </Card>
    </View>
  );
}

const st = StyleSheet.create({
  row: { flexDirection: 'row', gap: 12 },
  img: { width: 76, height: 76, borderRadius: 14, backgroundColor: '#ECEFEA' },
  noImg: { alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: Fonts.sansBold, fontSize: 14.5, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  promo: { fontFamily: Fonts.sans, fontSize: 11.5, color: '#075B25', fontStyle: 'italic' },
  label: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: T.deepGreen },
  switchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: '#BFE3B2', backgroundColor: '#FFFFFF' },
  tagOn: { backgroundColor: '#075B25', borderColor: '#075B25' },
  tagText: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: T.deepGreen },
});
