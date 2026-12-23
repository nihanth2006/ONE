import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useFocusEffect, useRouter } from 'expo-router';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import NewBatchBanner from '@/components/manufacturer/newBatchBanner';
import { useAppStore } from '@/store/useAppStore';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { loadPackagingBatches, type PackagingBatch } from '@/services/newBatchPackagingService';
import { PACK_SIZES, jarsIfAllPacked, validatePackMix, BATCH_STATUS_LABEL, type PackSizeKey } from '@/services/newSimpleProductionRules';

type Counts = Partial<Record<PackSizeKey, string>>;

/**
 * Packaging Calculator: runs on the ACTUAL finished quantity confirmed in Quality & Quantity Recording.
 * Pack in 250 g, 500 g and 1 kg jars, one size or a mix. The combined weight can never exceed the finished quantity.
 */
export default function NewJarPackagingScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const [batches, setBatches] = useState<PackagingBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, Counts>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try { setBatches(await loadPackagingBatches()); } catch (e: any) { showToast(e?.message ?? 'Could not load batches.', 'error'); } finally { setLoading(false); }
  }, [showToast]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const countsOf = (b: PackagingBatch): Counts => forms[b.id] ?? (b.packing ? Object.fromEntries(Object.entries(b.packing.jars).map(([k, v]) => [k, String(v)])) as Counts : {});
  const setCount = (b: PackagingBatch, key: PackSizeKey, v: string) => setForms((p) => ({ ...p, [b.id]: { ...countsOf(b), [key]: v } }));

  const save = async (b: PackagingBatch) => {
    const plan = validatePackMix(b.finishedCapKg, countsOf(b));
    if (!plan.ok) { setErrors((p) => ({ ...p, [b.id]: plan.errors[0] })); return; }
    setErrors((p) => { const n = { ...p }; delete n[b.id]; return n; });
    setBusy(b.id);
    try {
      const r = await newMfgBackend.packingSave(b.id, String(b.finishedCapKg), plan.jars);
      showToast(`Packaging saved: ${r.packedKg} KG in jars, ${r.remainingKg} KG unallocated.`, 'success');
      setForms((p) => { const n = { ...p }; delete n[b.id]; return n; });
      await load();
    } catch (e: any) { setErrors((p) => ({ ...p, [b.id]: e?.message ?? 'Could not save packaging.' })); } finally { setBusy(null); }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Packaging Calculator" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {!loading && batches.length === 0 ? (
          <EmptyState icon="cube-outline" title="No batches ready for packaging" description="Confirm a batch's production quantity first. It then appears here." />
        ) : null}
        {batches.map((b) => {
          const locked = !!b.publication;
          const counts = countsOf(b);
          const plan = validatePackMix(b.finishedCapKg, counts);
          const all = jarsIfAllPacked(b.finishedCapKg);
          const touched = Object.values(counts).some((v) => (v ?? '') !== '');
          return (
            <View key={b.id} style={{ gap: 10 }}>
              <NewBatchBanner heading="BATCH" batchCode={b.batchCode} pickleName={b.productName} statusLabel={locked ? 'Pushed to customer stock' : BATCH_STATUS_LABEL[b.status] ?? b.status} plannedKg={null}
                extra={[{ label: 'Actual finished quantity', value: `${b.finishedCapKg} KG` }]} />
              <View style={[styles.card, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                {locked ? (
                  <Text style={styles.meta}>Packaging is locked: this batch was pushed to customer stock on {new Date(b.publication!.publishedAt).toLocaleString()}.</Text>
                ) : (
                  <>
                    <Text style={styles.label}>Finished quantity available to pack: {b.finishedCapKg} KG</Text>
                    {PACK_SIZES.map((s) => (
                      <View key={s.key} style={styles.sizeRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.size}>{s.label} jars</Text>
                          <Pressable onPress={() => setForms((p) => ({ ...p, [b.id]: { [s.key]: String(all[s.key]) } }))} accessibilityRole="button">
                            <Text style={styles.link}>All in {s.label}: {all[s.key]} jars</Text>
                          </Pressable>
                        </View>
                        <TextInput style={[styles.input, { width: 90 }]} keyboardType="number-pad" placeholder="0" placeholderTextColor="#4F6A57" value={counts[s.key] ?? ''} onChangeText={(v) => setCount(b, s.key, v)} testID={`jars-${b.id}-${s.key}`} />
                      </View>
                    ))}
                    <View style={styles.sum} testID={`pack-summary-${b.id}`}>
                      <Text style={styles.meta}>Total jars: {plan.totalJars}</Text>
                      <Text style={styles.meta}>Total allocated: {(plan.packedGrams / 1000).toFixed(3)} KG</Text>
                      <Text style={[styles.meta, plan.remainingGrams < 0 && styles.bad]}>Remaining unallocated: {(plan.remainingGrams / 1000).toFixed(3)} KG</Text>
                    </View>
                    {touched && !plan.ok ? <Text style={styles.bad}>{plan.errors[0]}</Text> : null}
                    {errors[b.id] ? <Text style={styles.bad}>{errors[b.id]}</Text> : null}
                    <Button title={busy === b.id ? 'Saving…' : 'CONFIRM PACKAGING'} fullWidth loading={busy === b.id} disabled={busy === b.id || !plan.ok} onPress={() => save(b)} testID={`confirm-pack-${b.id}`} />
                    {b.packing ? (
                      <>
                        <Text style={styles.meta}>Saved {new Date(b.packing.packedAt).toLocaleString()} · {b.packing.packedKg} KG packed · {b.packing.remainingKg} KG unallocated</Text>
                        <Button title="Push to Customer Stock →" variant="secondary" compact onPress={() => router.push('/manufacturer/newMakeAvailable' as any)} />
                      </>
                    ) : null}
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
  bad: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  size: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.cream },
  link: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.goldLight, textDecorationLine: 'underline', marginTop: 2 },
  sizeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 },
  input: { backgroundColor: Burgundy.glassInput, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, paddingHorizontal: 10, paddingVertical: 8, color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 14, textAlign: 'center' },
  sum: { gap: 2, padding: 10, borderRadius: Radii.md, borderWidth: 1, borderColor: Burgundy.glassBorder },
});
