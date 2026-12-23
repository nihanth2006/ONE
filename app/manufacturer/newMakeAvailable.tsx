import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useFocusEffect, useRouter } from 'expo-router';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import { useAppStore } from '@/store/useAppStore';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { loadPackagingBatches, type PackagingBatch } from '@/services/newBatchPackagingService';
import { JAR_SIZES } from '@/services/newJarPackagingRules';
import NewBatchBanner from '@/components/manufacturer/newBatchBanner';
import { parseBestBeforeDays } from '@/services/newSimpleProductionRules';

type Check = { ready: boolean; alreadyPublished: boolean; needsBestBefore?: boolean; blockers: string[] };

/**
 * Push to Customer Stock: the manufacturer's explicit final action. The server re-runs every check and names each reason it refuses.
 * There is no admin approval step and nothing is published automatically.
 */
export default function NewMakeAvailableScreen() {
  const router = useRouter();
  const showToast = useAppStore((s) => s.showToast);
  const [batches, setBatches] = useState<PackagingBatch[]>([]);
  const [checks, setChecks] = useState<Record<string, Check>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [bestBefore, setBestBefore] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    try {
      const list = await loadPackagingBatches();
      setBatches(list);
      const map: Record<string, Check> = {};
      await Promise.all(list.map(async (b) => {
        try { map[b.id] = await newMfgBackend.publishCheck(b.id); } catch (e: any) { map[b.id] = { ready: false, alreadyPublished: false, blockers: [e?.message ?? 'Could not check this batch.'] }; }
      }));
      setChecks(map);
    } catch (e: any) { showToast(e?.message ?? 'Could not load batches.', 'error'); } finally { setLoading(false); }
  }, [showToast]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const publish = async (b: PackagingBatch) => {
    setBusy(b.id);
    try {
      const needs = checks[b.id]?.needsBestBefore;
      const bb = parseBestBeforeDays(bestBefore[b.id] ?? '');
      if (needs && !bb.valid) { showToast(bb.error ?? 'Enter the best-before period in days for the customer label.', 'error'); setBusy(null); return; }
      const r = await newMfgBackend.publishBatch(b.id, needs ? bb.value : null);
      showToast(`${r.batchCode} pushed to customer stock: ${r.jarsPublished} jars across ${r.sizesPublished} size(s).`, 'success');
      setConfirm(null);
    } catch (e: any) { showToast(e?.message ?? 'Could not make this batch available.', 'error'); } finally { setBusy(null); await load(); }
  };

  const jarLine = (jars: Record<string, number>) => JAR_SIZES.filter((s) => (jars[s.key] ?? 0) > 0).map((s) => `${jars[s.key]} × ${s.label}`).join(' · ');
  const ready = batches.filter((b) => !b.publication);
  const done = batches.filter((b) => !!b.publication);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Finished Stock" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {!loading && batches.length === 0 ? <EmptyState icon="storefront-outline" title="Nothing to push yet" description="Batches with confirmed packaging appear here." /> : null}
        {ready.map((b) => {
          const c = checks[b.id];
          return (
            <View key={b.id} style={{ gap: 10 }}>
              <NewBatchBanner heading="BATCH" batchCode={b.batchCode} pickleName={b.productName} statusLabel={c?.ready ? 'Ready to push' : 'Not ready'} plannedKg={b.plannedKg ?? null} />
              <View style={[styles.card, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                <Text style={styles.meta}>Actual finished quantity: {b.finishedCapKg} KG</Text>
                {b.packing ? <Text style={styles.meta}>Packaged: {b.packing.packedKg} KG · {jarLine(b.packing.jars)}</Text> : <Text style={styles.meta}>Packaging not confirmed yet.</Text>}
                {b.packing ? <Text style={styles.meta}>Remaining unallocated: {b.packing.remainingKg} KG</Text> : null}
                {c && !c.ready ? (
                  <View style={styles.block} testID={`publish-blockers-${b.id}`}>
                    <Text style={styles.blockTitle}>Cannot be pushed to customer stock yet:</Text>
                    {c.blockers.map((m, i) => <Text key={i} style={styles.blockItem}>• {m}</Text>)}
                    {!b.packing ? <Button title="Packaging Calculator →" compact variant="secondary" onPress={() => router.push('/manufacturer/newJarPackaging' as any)} /> : null}
                  </View>
                ) : null}
                {c?.needsBestBefore && c.ready ? (
                  <View style={{ gap: 4 }}>
                    <Text style={styles.meta}>Best-before period for the customer label (days)</Text>
                    <TextInput style={styles.input} value={bestBefore[b.id] ?? ''} onChangeText={(v) => setBestBefore((p) => ({ ...p, [b.id]: v }))} keyboardType="number-pad" placeholder="e.g. 365" placeholderTextColor="#4F6A57" testID={`best-before-${b.id}`} />
                  </View>
                ) : null}
                {confirm === b.id ? (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.meta}>This makes {b.packing ? jarLine(b.packing.jars) : 'the packed jars'} visible and purchasable by customers. It cannot be repeated for this batch.</Text>
                    <View style={styles.row}>
                      <Button title={busy === b.id ? 'Pushing…' : 'Confirm — Push to Customer Stock'} compact disabled={busy === b.id} onPress={() => publish(b)} />
                      <Button title="Cancel" compact variant="secondary" disabled={busy === b.id} onPress={() => setConfirm(null)} />
                    </View>
                  </View>
                ) : (
                  <Button title="PUSH TO CUSTOMER STOCK" fullWidth disabled={!c?.ready || busy === b.id} onPress={() => setConfirm(b.id)} testID={`push-${b.id}`} />
                )}
              </View>
            </View>
          );
        })}
        {done.length > 0 ? <Text style={styles.h}>Already available</Text> : null}
        {done.map((b) => (
          <View key={b.id} style={[styles.card, WebGlassStyle.card(20)]}>
            <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
            <View style={styles.row}><Text style={styles.code}>{b.batchCode}</Text><StatusBadge label="Available" tone="green" /></View>
            <Text style={styles.name}>{b.productName}</Text>
            <Text style={styles.meta}>Published {new Date(b.publication!.publishedAt).toLocaleString()} · {b.publication!.sizes.map((s) => `${s.jars} × ${s.sizeLabel}`).join(' · ')}</Text>
          </View>
        ))}
        <Button title="View customer shop stock →" compact variant="secondary" onPress={() => router.push('/manufacturer/newCustomerExploreStock' as any)} />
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
  h: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream, marginTop: 6 },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorderBright, borderRadius: Radii.xl, padding: 16, gap: 10, overflow: 'hidden', position: 'relative' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  code: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  name: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
  input: { backgroundColor: Burgundy.glassInput, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, paddingHorizontal: 12, paddingVertical: 10, color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 14 },
  block: { gap: 4, padding: 10, borderRadius: Radii.md, borderWidth: 1, borderColor: '#087B2E', backgroundColor: 'rgba(8, 123, 46,0.08)' },
  blockTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  blockItem: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
});
