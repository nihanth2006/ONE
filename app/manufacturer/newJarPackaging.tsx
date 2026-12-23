import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useFocusEffect, useRouter } from 'expo-router';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { loadPackagingBatches, type PackagingBatch } from '@/services/newBatchPackagingService';
import { JAR_SIZES, computePackingPlan, formatGramsAsKg, type JarSizeKey } from '@/services/newJarPackagingRules';

type Form = { finishedKg: string; counts: Partial<Record<JarSizeKey, string>> };

/** Jar Packaging: finished kg + jar counts per size (100 g / 250 g / 500 g / 1 kg). The server re-validates with exact decimals. */
export default function NewJarPackagingScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const [batches, setBatches] = useState<PackagingBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, Form>>({});
  const [uid, setUid] = useState<string | null>(null);

  const load = useCallback(async () => {
    try { setBatches(await loadPackagingBatches()); } catch (e: any) { showToast(e?.message ?? 'Could not load batches.', 'error'); } finally { setLoading(false); }
  }, [showToast]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  useEffect(() => { void supabase?.auth.getUser().then(({ data }) => setUid(data.user?.id ?? null)); }, []);
  useEffect(() => {
    if (!supabase || !uid) return;
    const client = supabase;
    const ch = client.channel(`mfg-packing-${uid}-${Date.now()}`)
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'new_batch_packing', filter: `manufacturer_user_id=eq.${uid}` }, () => { void load(); })
      .on('postgres_changes' as any, { event: '*', schema: 'public', table: 'new_batch_publications', filter: `manufacturer_user_id=eq.${uid}` }, () => { void load(); })
      .subscribe();
    return () => { void client.removeChannel(ch); };
  }, [uid, load]);

  const formOf = (b: PackagingBatch): Form => forms[b.id] ?? {
    finishedKg: b.packing ? String(b.packing.finishedKg) : String(b.finishedCapKg),
    counts: b.packing ? Object.fromEntries(Object.entries(b.packing.jars).map(([k, v]) => [k, String(v)])) : {},
  };
  const patch = (b: PackagingBatch, p: Partial<Form>) => setForms((prev) => ({ ...prev, [b.id]: { ...formOf(b), ...p } }));

  const save = async (b: PackagingBatch) => {
    const f = formOf(b);
    const plan = computePackingPlan(f.finishedKg, f.counts, Math.round(b.finishedCapKg * 1000));
    if (!plan.ok) { showToast(plan.errors[0], 'error'); return; }
    setBusy(b.id);
    try {
      const r = await newMfgBackend.packingSave(b.id, f.finishedKg.trim(), plan.jars);
      showToast(`Packaging saved: ${r.packedKg} kg packed, ${r.remainingKg} kg remaining.`, 'success');
      setForms((prev) => { const n = { ...prev }; delete n[b.id]; return n; });
      await load();
    } catch (e: any) { showToast(e?.message ?? 'Could not save packaging.', 'error'); } finally { setBusy(null); }
  };

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="10. Jar Packaging" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.kicker}>QUALITY APPROVED BATCHES</Text>
          <Text style={styles.title}>Pack the finished pickle into jars</Text>
          <Text style={styles.sub}>
            Enter the finished quantity and the number of jars per size. All sizes you fill in are packed together. Packed weight is calculated exactly; it can never exceed the finished quantity.
            Nothing is visible to customers until you choose Push to Customer Stock.
          </Text>
        </View>
        {!loading && batches.length === 0 ? (
          <EmptyState icon="cube-outline" title="No batches ready for packaging" description="A batch appears here after its preservation is verified and quality is approved." />
        ) : null}
        {batches.map((b) => {
          const f = formOf(b);
          const locked = !!b.publication;
          const plan = computePackingPlan(f.finishedKg, f.counts, Math.round(b.finishedCapKg * 1000));
          return (
            <View key={b.id} style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
              <View style={styles.row}>
                <Text style={styles.code}>{b.batchCode}</Text>
                <StatusBadge label={locked ? 'Made available' : b.packing ? 'Packaging saved' : 'Needs packaging'} tone={locked ? 'green' : b.packing ? 'blue' : 'amber'} />
              </View>
              <Text style={styles.name}>{b.productName}</Text>
              <Text style={styles.meta}>Produced {b.producedKg} kg − wasted {b.wastageKg} kg = up to {b.finishedCapKg} kg finished</Text>
              {locked ? (
                <Text style={styles.meta}>Packaging is locked: this batch was made available on {new Date(b.publication!.publishedAt).toLocaleString()}.</Text>
              ) : (
                <>
                  <View style={styles.field}>
                    <Text style={styles.label}>Finished quantity (kg)</Text>
                    <TextInput style={styles.input} keyboardType="decimal-pad" value={f.finishedKg} onChangeText={(v) => patch(b, { finishedKg: v })} />
                  </View>
                  <View style={styles.grid}>
                    {JAR_SIZES.map((s) => (
                      <View key={s.key} style={styles.cell}>
                        <Text style={styles.label}>Jars — {s.label}</Text>
                        <TextInput style={styles.input} keyboardType="number-pad" placeholder="0" placeholderTextColor="#4F6A57" value={f.counts[s.key] ?? ''} onChangeText={(v) => patch(b, { counts: { ...f.counts, [s.key]: v } })} />
                      </View>
                    ))}
                  </View>
                  <View style={styles.summary} testID={`pack-summary-${b.id}`}>
                    <Text style={styles.meta}>Total jars: {plan.totalJars}</Text>
                    <Text style={styles.meta}>Packed: {formatGramsAsKg(plan.packedGrams)} kg</Text>
                    <Text style={[styles.meta, plan.remainingGrams != null && plan.remainingGrams < 0 && styles.bad]}>
                      Remaining: {plan.remainingGrams == null ? '—' : `${formatGramsAsKg(plan.remainingGrams)} kg`}
                    </Text>
                  </View>
                  {!plan.ok && (Object.values(f.counts).some((v) => (v ?? '') !== '') || f.finishedKg.trim() !== '') ? <Text style={styles.bad}>{plan.errors[0]}</Text> : null}
                  <View style={styles.row}>
                    <Button title={busy === b.id ? 'Saving…' : b.packing ? 'Update packaging' : 'Save packaging'} compact disabled={busy === b.id || !plan.ok} onPress={() => save(b)} />
                    {b.packing ? <Button title="Push to Customer Stock →" compact variant="secondary" onPress={() => router.push('/manufacturer/newMakeAvailable' as any)} /> : null}
                  </View>
                  {b.packing ? <Text style={styles.meta}>Saved {new Date(b.packing.packedAt).toLocaleString()} · packed {b.packing.packedKg} kg · remaining {b.packing.remainingKg} kg</Text> : null}
                </>
              )}
            </View>
          );
        })}
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110, gap: 12 },
  hero: { backgroundColor: Burgundy.glassElevated, borderRadius: Radii.xl, padding: 18, gap: 8, borderWidth: 1, borderColor: Burgundy.glassBorderStrong, overflow: 'hidden', position: 'relative' },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  title: { fontFamily: Fonts.serif, fontSize: 21, color: Burgundy.cream },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorderBright, borderRadius: Radii.xl, padding: 16, gap: 10, overflow: 'hidden', position: 'relative' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  code: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  name: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  bad: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  field: { gap: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '48%', gap: 4 },
  label: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  input: { backgroundColor: Burgundy.glassInput, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, paddingHorizontal: 10, paddingVertical: 8, color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 14 },
  summary: { gap: 2, padding: 10, borderRadius: Radii.md, borderWidth: 1, borderColor: Burgundy.glassBorder },
});
