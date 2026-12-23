import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import NewBatchBanner from '@/components/manufacturer/newBatchBanner';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { BATCH_STATUS_LABEL, summariseQuantity, validateFinishedQuantity } from '@/services/newSimpleProductionRules';

type Row = {
  id: string; batch_code: string; product_name: string; planned_output_kg: number; produced_kg: number | null; wastage_kg: number | null; status: string;
  new_batch_preservation: { status: string } | { status: string }[] | null;
  new_batch_publications: { id: string }[] | null;
};
type Form = { finished: string; wastage: string };

/**
 * Quality & Quantity Recording. One question per batch: how much finished pickle did you actually produce?
 * Nothing else is asked on this screen. The confirmed finished weight is what packaging uses.
 */
export default function NewQualityFinishedStockScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ batchId?: string }>();
  const showToast = useAppStore((s) => s.showToast);
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!supabase) { setLoading(false); return; }
    const { data, error } = await supabase
      .from('new_production_batches')
      .select('id, batch_code, product_name, planned_output_kg, produced_kg, wastage_kg, status, new_batch_preservation(status), new_batch_publications(id)')
      .in('status', ['IN_PRODUCTION', 'MATURING', 'QC_PENDING', 'NEEDS_REVIEW', 'QC_APPROVED'])
      .order('created_at', { ascending: false }).limit(100);
    if (error) showToast(error.message, 'error'); else setRows((data ?? []) as any);
    setLoading(false);
  }, [showToast]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const visible = useMemo(() => rows.filter((r) => (r.new_batch_publications ?? []).length === 0 && (!params.batchId || r.id === params.batchId)), [rows, params.batchId]);
  const presDone = (r: Row) => { const p: any = Array.isArray(r.new_batch_preservation) ? r.new_batch_preservation[0] : r.new_batch_preservation; return p?.status === 'COMPLETED'; };
  const formOf = (r: Row): Form => forms[r.id] ?? {
    finished: r.status === 'QC_APPROVED' && r.produced_kg != null ? String(Number(r.produced_kg) - Number(r.wastage_kg ?? 0)) : '',
    wastage: r.status === 'QC_APPROVED' && r.wastage_kg ? String(Number(r.wastage_kg)) : '',
  };
  const patch = (r: Row, p: Partial<Form>) => setForms((prev) => ({ ...prev, [r.id]: { ...formOf(r), ...p } }));

  const confirm = async (r: Row) => {
    const f = formOf(r);
    const v = validateFinishedQuantity(Number(r.planned_output_kg), f.finished, f.wastage);
    if (!v.ok) { setErrors((p) => ({ ...p, [r.id]: v.errors[0] })); return; }
    setErrors((p) => { const n = { ...p }; delete n[r.id]; return n; });
    setBusy(r.id);
    try {
      const res = await newMfgBackend.confirmQuantity(r.id, v.finishedKg, v.wastageKg);
      showToast(`${res.batchCode}: ${res.finishedKg} KG finished confirmed. Continue to packaging.`, 'success');
      setForms((p) => { const n = { ...p }; delete n[r.id]; return n; });
      await load();
    } catch (e: any) { setErrors((p) => ({ ...p, [r.id]: e?.message ?? 'Could not confirm the quantity.' })); } finally { setBusy(null); }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Quality & Quantity Recording" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {!loading && visible.length === 0 ? (
          <EmptyState icon="scale-outline" title="No batches to record" description="Start a production batch and confirm its preservation. It will then appear here." />
        ) : null}
        {visible.map((r) => {
          const f = formOf(r);
          const done = presDone(r);
          const confirmedQty = r.status === 'QC_APPROVED';
          const v = validateFinishedQuantity(Number(r.planned_output_kg), f.finished, f.wastage);
          const sum = v.finishedKg > 0 ? summariseQuantity(Number(r.planned_output_kg), v.finishedKg, v.wastageKg) : null;
          return (
            <View key={r.id} style={{ gap: 10 }}>
              <NewBatchBanner heading="BATCH" batchCode={r.batch_code} pickleName={r.product_name} statusLabel={BATCH_STATUS_LABEL[r.status] ?? r.status} plannedKg={Number(r.planned_output_kg)}
                extra={[{ label: 'Preservation', value: done ? 'Completed' : 'Not completed yet' }]} />
              <View style={[styles.card, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                {!done ? (
                  <>
                    <Text style={styles.meta}>Preservation and maturation must be confirmed before the finished quantity is recorded.</Text>
                    <Button title="Open Preservation & Maturation →" compact onPress={() => router.push('/manufacturer/newPreservationManagement' as any)} />
                  </>
                ) : (
                  <>
                    <Text style={styles.label}>How much finished pickle did you actually produce?</Text>
                    <View style={styles.qtyRow}>
                      <TextInput style={[styles.input, { flex: 1 }]} value={f.finished} onChangeText={(t) => patch(r, { finished: t })} keyboardType="decimal-pad" placeholder="e.g. 43" placeholderTextColor="#4F6A57" testID={`finished-${r.id}`} />
                      <Text style={styles.unit}>KG</Text>
                    </View>
                    <Text style={styles.label}>Production wastage (KG) — optional</Text>
                    <View style={styles.qtyRow}>
                      <TextInput style={[styles.input, { flex: 1 }]} value={f.wastage} onChangeText={(t) => patch(r, { wastage: t })} keyboardType="decimal-pad" placeholder="0" placeholderTextColor="#4F6A57" />
                      <Text style={styles.unit}>KG</Text>
                    </View>
                    {sum ? (
                      <View style={styles.sum} testID={`qty-summary-${r.id}`}>
                        <Text style={styles.meta}>Planned / processed: {sum.plannedKg} KG</Text>
                        <Text style={styles.meta}>Actual finished: {sum.finishedKg} KG</Text>
                        <Text style={styles.meta}>Difference: {sum.differenceKg} KG</Text>
                        <Text style={styles.value}>Finished Quantity: {sum.finishedKg} KG</Text>
                      </View>
                    ) : null}
                    {errors[r.id] ? <Text style={styles.bad}>{errors[r.id]}</Text> : null}
                    <Button title={busy === r.id ? 'Confirming…' : confirmedQty ? 'UPDATE PRODUCTION QUANTITY' : 'CONFIRM PRODUCTION QUANTITY'} fullWidth loading={busy === r.id} disabled={busy === r.id || !v.ok} onPress={() => confirm(r)} testID={`confirm-qty-${r.id}`} />
                    {confirmedQty ? <Button title="Packaging Calculator →" variant="secondary" compact onPress={() => router.push('/manufacturer/newJarPackaging' as any)} /> : null}
                  </>
                )}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 16 },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorderBright, borderRadius: Radii.xl, padding: 16, gap: 10, overflow: 'hidden', position: 'relative' },
  label: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, lineHeight: 17 },
  value: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  bad: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  unit: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  input: { backgroundColor: Burgundy.glassInput, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, paddingHorizontal: 12, paddingVertical: 10, color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 15 },
  sum: { gap: 3, padding: 10, borderRadius: Radii.md, borderWidth: 1, borderColor: Burgundy.glassBorder },
});
