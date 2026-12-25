import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { saveRecipeDirect } from '@/services/newRecipeBackendService';

type Row = { name: string; qty: string; unit: string };
const UNITS = ['kg', 'g', 'l', 'ml', 'pcs'];

/** The manufacturer enters their own recipe and can use it for production immediately (no Admin approval). Quantities are per 1 kg of finished pickle. */
export default function NewRecipeFormScreen() {
  const router = useRouter();
  const { productId, returnTo } = useLocalSearchParams<{ productId?: string; returnTo?: string }>();
  const showToast = useAppStore((s) => s.showToast);
  const [productName, setProductName] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [shelfLife, setShelfLife] = useState('');
  const [maturation, setMaturation] = useState('');
  const [evidence, setEvidence] = useState('');
  const [notes, setNotes] = useState('');
  const [rows, setRows] = useState<Row[]>([{ name: '', qty: '', unit: 'kg' }]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !productId) return;
    const [p, r] = await Promise.all([
      supabase.from('customer_products').select('name').eq('id', productId).maybeSingle(),
      supabase.from('new_recipes')
        .select('status, shelf_life_days, maturation_days, process_notes, rejection_reason, revision, evidence_reference, new_recipe_ingredients(material_name, quantity_per_kg, unit)')
        .eq('product_id', productId).neq('status', 'ARCHIVED').order('revision', { ascending: false }).limit(1),
    ]);
    setProductName(p.data?.name ?? '');
    const cur: any = r.data?.[0];
    if (cur) {
      setStatus(cur.status);
      setShelfLife(cur.shelf_life_days == null ? '' : String(cur.shelf_life_days)); setMaturation(cur.maturation_days == null ? '' : String(cur.maturation_days)); setEvidence(cur.evidence_reference ?? ''); setNotes(cur.process_notes ?? '');
      setRows((cur.new_recipe_ingredients ?? []).map((i: any) => ({ name: i.material_name, qty: String(Number(i.quantity_per_kg)), unit: i.unit })));
    }
  }, [productId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const locked = false;
  const setRow = (i: number, patch: Partial<Row>) => setRows((rs) => rs.map((r, k) => (k === i ? { ...r, ...patch } : r)));

  const save = async () => {
    // Blank stays blank: an unknown shelf life is never turned into a number.
    const shelf = shelfLife.trim() === '' ? null : parseInt(shelfLife, 10); const mat = maturation.trim() === '' ? null : parseInt(maturation, 10);
    const ingredients = rows.filter((r) => r.name.trim() || r.qty.trim()).map((r) => ({ materialName: r.name.trim(), quantityPerKg: Number(r.qty), unit: r.unit }));
    if (!productId) { showToast('Choose a product first.'); return; }
    if (shelf !== null && (Number.isNaN(shelf) || shelf < 1 || shelf > 1095)) { showToast('Shelf life must be between 1 and 1095 days.'); return; }
    if (mat !== null && (Number.isNaN(mat) || mat < 0 || mat > 365)) { showToast('Maturation days must be between 0 and 365.'); return; }
    if (ingredients.length === 0 || ingredients.some((i) => !i.materialName || !(i.quantityPerKg > 0))) { showToast('Every ingredient needs a name and a quantity above 0.'); return; }
    setBusy(true);
    try {
      await saveRecipeDirect({ productId, shelfLifeDays: shelf, maturationDays: mat, processNotes: notes.trim(), ingredients, evidenceReference: evidence.trim() });
      showToast(mat === null || mat < 1 ? 'Recipe saved. Add the maturation days before you start production.' : 'Recipe saved. You can use it for production now.', 'success');
      if (returnTo === 'batch' && mat !== null && mat >= 1) router.back(); else await load();
    } catch (e: any) { showToast(e?.message ?? 'Could not save the recipe.', 'error'); }
    finally { setBusy(false); }
  };

  return (
    <BurgundyCanvas>
      <TopBar title="Recipe" showBack avatarText="RC" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.row}><Text style={[styles.title, { flex: 1 }]}>{productName || 'Product'}</Text>
            {status ? <StatusBadge label={status === 'APPROVED' ? 'Earlier approved version' : 'Ready to use'} tone="green" /> : null}</View>
          {status === 'APPROVED' ? <Text style={styles.muted}>Saving changes creates a new version of this recipe; the earlier version and all batches made from it stay on record.</Text> : <Text style={styles.muted}>Your recipe is saved on your account and can be used for production straight away. No administrator approval is needed.</Text>}
          <Text style={styles.muted}>Maturation days are needed to start production. Shelf life is needed before quality approval and before stock goes to customers; leave it blank if you do not have it yet.</Text>
          <Text style={styles.label}>Shelf life (days, optional now)</Text>
          <TextInput editable={!locked} value={shelfLife} onChangeText={setShelfLife} keyboardType="number-pad" placeholder="e.g. 365" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <Text style={styles.label}>Preservation / maturation before QC (days)</Text>
          <TextInput editable={!locked} value={maturation} onChangeText={setMaturation} keyboardType="number-pad" placeholder="e.g. 7" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <Text style={styles.label}>Basis for these values (optional)</Text>
          <TextInput editable={!locked} value={evidence} onChangeText={setEvidence} placeholder="e.g. trial record, lab report no. (10+ characters to save)" placeholderTextColor={Burgundy.creamMuted} style={styles.input} />
          <Text style={styles.label}>Process notes</Text>
          <TextInput editable={!locked} value={notes} onChangeText={setNotes} multiline placeholder="Preparation and preservation steps" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { minHeight: 90, textAlignVertical: 'top', paddingTop: 10 }]} />
        </View>

        <View style={styles.card}>
          <FrostedBackdrop />
          <Text style={styles.title}>Ingredients per 1 kg of finished pickle</Text>
          {rows.map((r, i) => (
            <View key={i} style={{ gap: 6 }}>
              <View style={styles.row}>
                <TextInput editable={!locked} value={r.name} onChangeText={(v) => setRow(i, { name: v })} placeholder="Material name" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { flex: 1 }]} />
                <TextInput editable={!locked} value={r.qty} onChangeText={(v) => setRow(i, { qty: v })} keyboardType="decimal-pad" placeholder="Qty" placeholderTextColor={Burgundy.creamMuted} style={[styles.input, { width: 84 }]} />
              </View>
              <View style={styles.row}>
                {UNITS.map((u) => <Button key={u} title={u} compact variant={r.unit === u ? 'primary' : 'secondary'} disabled={locked} onPress={() => setRow(i, { unit: u })} />)}
                {rows.length > 1 && !locked ? <Button title="Remove" compact variant="ghost" onPress={() => setRows((rs) => rs.filter((_, k) => k !== i))} /> : null}
              </View>
            </View>
          ))}
          {!locked ? <Button title="+ Add ingredient" compact variant="secondary" onPress={() => setRows((rs) => [...rs, { name: '', qty: '', unit: 'kg' }])} /> : null}
          <Text style={styles.muted}>Use the same material names you buy, so stock checks can match them to your raw material lots.</Text>
        </View>

        <Button title={busy ? 'Saving…' : 'Save recipe and use it'} fullWidth disabled={busy} onPress={save} testID="recipe-save-btn" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 16, paddingBottom: 100, gap: 12 },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.lg, padding: 14, gap: 8, overflow: 'hidden', position: 'relative', ...WebGlassStyle.card(18) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  title: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  label: { fontFamily: Fonts.sansSemiBold, fontSize: 12, color: Burgundy.goldLight },
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  warn: { fontFamily: Fonts.sans, fontSize: 12, color: '#075B25' },
  input: { minHeight: 44, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, backgroundColor: Burgundy.glassInput, paddingHorizontal: 12, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream },
});
