import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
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
import NewBatchRecipeLinkCard from '@/components/manufacturer/newBatchRecipeLinkCard';

type Check = { ready: boolean; alreadyPublished: boolean; blockers: string[] };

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
      const r = await newMfgBackend.publishBatch(b.id);
      showToast(`${r.batchCode} pushed to customer stock: ${r.jarsPublished} jars across ${r.sizesPublished} size(s).`, 'success');
      setConfirm(null);
    } catch (e: any) { showToast(e?.message ?? 'Could not make this batch available.', 'error'); } finally { setBusy(null); await load(); }
  };

  const jarLine = (jars: Record<string, number>) => JAR_SIZES.filter((s) => (jars[s.key] ?? 0) > 0).map((s) => `${jars[s.key]} × ${s.label}`).join(' · ');
  const ready = batches.filter((b) => !b.publication);
  const done = batches.filter((b) => !!b.publication);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="12. Finished Goods Availability" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[styles.hero, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.kicker}>FINAL MANUFACTURER ACTION</Text>
          <Text style={styles.title}>Publish a finished batch to customers</Text>
          <Text style={styles.sub}>You decide when a batch goes on sale. It is released only when the approved recipe and validated shelf life, manually verified preservation, approved quality, valid packaging and your licence details are all in place. No other approval is needed.</Text>
        </View>
        {!loading && batches.length === 0 ? <EmptyState icon="storefront-outline" title="Nothing to publish yet" description="Quality-approved batches with recorded packaging appear here." /> : null}
        {ready.map((b) => {
          const c = checks[b.id];
          return (
            <View key={b.id} style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
              <View style={styles.row}><Text style={styles.code}>{b.batchCode}</Text><StatusBadge label={c?.ready ? 'Ready' : 'Blocked'} tone={c?.ready ? 'green' : 'amber'} /></View>
              <Text style={styles.name}>{b.productName}</Text>
              {b.packing ? <Text style={styles.meta}>Packed {b.packing.packedKg} kg of {b.packing.finishedKg} kg · {jarLine(b.packing.jars)}</Text> : null}
              <Text style={styles.meta}>Validated shelf life: {b.shelfLifeDays != null ? `${b.shelfLifeDays} days` : 'not set'}</Text>
              {c && !c.ready ? (
                <View style={styles.block} testID={`publish-blockers-${b.id}`}>
                  <Text style={styles.blockTitle}>Cannot be pushed to customer stock yet:</Text>
                  {c.blockers.map((m, i) => <Text key={i} style={styles.blockItem}>• {m}</Text>)}
                  {!b.recipeId ? <NewBatchRecipeLinkCard batchId={b.id} onLinked={() => { void load(); }} /> : null}
                  {!b.packing ? <Button title="Record jar packaging →" compact variant="secondary" onPress={() => router.push('/manufacturer/newJarPackaging' as any)} /> : null}
                </View>
              ) : null}
              {confirm === b.id ? (
                <View style={{ gap: 8 }}>
                  <Text style={styles.meta}>This makes {b.packing ? jarLine(b.packing.jars) : 'the packed jars'} visible and purchasable by customers and records you as the publisher. It cannot be repeated for this batch.</Text>
                  <View style={styles.row}>
                    <Button title={busy === b.id ? 'Publishing…' : 'Confirm — Push to Customer Stock'} compact disabled={busy === b.id} onPress={() => publish(b)} />
                    <Button title="Cancel" compact variant="secondary" disabled={busy === b.id} onPress={() => setConfirm(null)} />
                  </View>
                </View>
              ) : (
                <Button title="Push to Customer Stock" compact disabled={!c?.ready || busy === b.id} onPress={() => setConfirm(b.id)} />
              )}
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
  block: { gap: 4, padding: 10, borderRadius: Radii.md, borderWidth: 1, borderColor: '#087B2E', backgroundColor: 'rgba(8, 123, 46,0.08)' },
  blockTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  blockItem: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.cream },
});
