import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { Button } from '@/components/common/Button';
import { EmptyState } from '@/components/common/EmptyState';
import {
  NewWorkflowStepFooter,
  NewWorkflowStepTopBanner,
} from '@/components/manufacturer/newWorkflowStepChrome';
import { useAppStore } from '@/store/useAppStore';
import { formatWeight } from '@/utils/format';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from '@/services/newMfgBackendService';
import NewBatchRecipeLinkCard from '@/components/manufacturer/newBatchRecipeLinkCard';

interface QcForm {
  taste: string;
  aroma: string;
  texture: string;
  color: string;
  ph: string;
  notes: string;
  jars: Record<string, string>;
  producedKg: string;
  wastageKg: string;
}

const EMPTY_FORM: QcForm = { taste: '', aroma: '', texture: '', color: '', ph: '', notes: '', jars: {}, producedKg: '', wastageKg: '0' };

/**
 * Step 7 — Quality check & finished stock.
 * Stock becomes sellable ONLY through new_qc_inspect(APPROVED): the server validates maturation, scores, pH and jar counts,
 * derives expiry from the batch's shelf life (never invented), and creates QC-approved finished stock + customer inventory.
 */
export default function NewQualityFinishedStockScreen() {
  const router = useRouter();
  const [batches, setBatches] = useState<any[]>([]);
  const [preservationByBatch, setPreservationByBatch] = useState<Record<string, { status: string; completed_on: string | null; actual_duration_days: number | null; actual_temperature_c: number | null; verified_at: string | null }>>({});
  const [sizesByProduct, setSizesByProduct] = useState<Record<string, { label: string; grams: number }[]>>({});
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmApproveId, setConfirmApproveId] = useState<string | null>(null);
  const [forms, setForms] = useState<Record<string, QcForm>>({});
  const [workflowTick, setWorkflowTick] = useState(0);
  const showToast = useAppStore((s) => s.showToast);

  const formOf = (id: string): QcForm => forms[id] ?? EMPTY_FORM;
  const patchForm = (id: string, patch: Partial<QcForm>) =>
    setForms((prev) => ({ ...prev, [id]: { ...(prev[id] ?? EMPTY_FORM), ...patch } }));

  const loadBatches = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data } = await supabase.from('new_production_batches').select('*').order('created_at', { ascending: false });
    const list = data ?? [];
    setBatches(list);
    const productIds = Array.from(new Set(list.map((b: any) => b.product_id)));
    const batchIds = list.map((b: any) => b.id);
    const [prodsRes, presRes] = await Promise.all([
      productIds.length > 0
        ? supabase.from('customer_products').select('id, sizes').in('id', productIds)
        : Promise.resolve({ data: [] as any[] }),
      batchIds.length > 0
        ? supabase.from('new_batch_preservation').select('batch_id, status, completed_on, actual_duration_days, actual_temperature_c, verified_at').in('batch_id', batchIds)
        : Promise.resolve({ data: [] as any[] }),
    ]);
    const map: Record<string, { label: string; grams: number }[]> = {};
    for (const p of prodsRes.data ?? []) map[p.id] = Array.isArray(p.sizes) ? p.sizes : [];
    setSizesByProduct(map);
    const pMap: Record<string, { status: string; completed_on: string | null; actual_duration_days: number | null; actual_temperature_c: number | null; verified_at: string | null }> = {};
    for (const pr of presRes.data ?? []) {
      pMap[String(pr.batch_id)] = {
        status: String(pr.status),
        completed_on: pr.completed_on ? String(pr.completed_on) : null,
        actual_duration_days: pr.actual_duration_days ?? null,
        actual_temperature_c: pr.actual_temperature_c != null ? Number(pr.actual_temperature_c) : null,
        verified_at: pr.verified_at ? String(pr.verified_at) : null,
      };
    }
    setPreservationByBatch(pMap);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadBatches();
  }, [loadBatches]);

  useFocusEffect(
    useCallback(() => {
      loadBatches();
    }, [loadBatches])
  );

  const run = async (id: string, fn: () => Promise<string>) => {
    setBusyId(id);
    try {
      showToast(await fn(), 'success');
      setWorkflowTick((t) => t + 1);
      await loadBatches();
    } catch (e: any) {
      showToast(e?.message || 'Action failed.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = (b: any) => {
    const f = formOf(b.id);
    const kg = Number(f.producedKg);
    if (!kg || kg <= 0) return showToast('Enter the actual produced quantity (kg).', 'error');
    if (Number(f.wastageKg || 0) < 0) return showToast('Wastage cannot be negative.', 'error');
    if (Number(f.wastageKg || 0) > kg) return showToast('Wasted quantity cannot be more than the total produced quantity.', 'error');
    return run(b.id, async () => {
      await newMfgBackend.completeProduction(b.id, kg, Number(f.wastageKg || 0));
      return 'Production recorded. Verify the actual preservation duration and temperature in Preservation & Maturation.';
    });
  };

  const handleInspect = (b: any, result: 'APPROVED' | 'REJECTED' | 'NEEDS_REVIEW') => {
    const f = formOf(b.id);
    const jarCounts: Record<string, number> = {};
    for (const [label, v] of Object.entries(f.jars)) if (v !== '' && Number(v) >= 0) jarCounts[label] = Math.floor(Number(v));
    return run(b.id, async () => {
      const res = await newMfgBackend.qcInspect(
        b.id,
        result,
        { taste: Number(f.taste), aroma: Number(f.aroma), texture: Number(f.texture), color: Number(f.color), ph: Number(f.ph) },
        f.notes,
        result === 'APPROVED' ? jarCounts : undefined
      );
      return result === 'APPROVED'
        ? `Batch ${b.batch_code} approved. ${res?.stockLines ?? 0} size line(s) released as QC-approved stock.`
        : `Batch ${b.batch_code} marked ${result === 'REJECTED' ? 'rejected' : 'needs review'}. No stock released.`;
    });
  };

  const scoreInput = (b: any, key: 'taste' | 'aroma' | 'texture' | 'color' | 'ph', label: string) => (
    <View style={styles.inputGroup} key={key}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        style={styles.input}
        placeholder={key === 'ph' ? 'e.g. 3.6' : '1-5'}
        placeholderTextColor="#64748B"
        keyboardType="numeric"
        value={formOf(b.id)[key]}
        onChangeText={(v) => patchForm(b.id, { [key]: v } as Partial<QcForm>)}
      />
    </View>
  );

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="7. Quality Control & Finished Goods" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <NewWorkflowStepTopBanner stepNumber={7} refreshKey={workflowTick} />
        <View style={[styles.heroCard, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <Text style={styles.heroKicker}>FINAL STEP · STEP 7 OF 7</Text>
          <Text style={styles.heroTitle}>Quality Control & Finished Goods</Text>
          <Text style={styles.heroSub}>
            Check matured batches and enter real jar counts. Once approved, jars are automatically synced to the customer shop.
          </Text>
          <View style={{ marginTop: 4, alignSelf: 'flex-start' }}>
            <Button
              title="View Customer Shop Stock →"
              compact
              variant="secondary"
              onPress={() => router.push('/manufacturer/newCustomerExploreStock')}
            />
          </View>
        </View>

        {batches.length === 0 && !loading ? (
          <EmptyState icon="shield-checkmark-outline" title="No production batches" description="Start production from a verified recipe to create a batch." />
        ) : (
          <View style={styles.list}>
            {batches.map((b) => {
              const st = String(b.status);
              const f = formOf(b.id);
              const sizes = sizesByProduct[b.product_id] ?? [];
              const busy = busyId === b.id;
              const tone = st === 'QC_APPROVED' ? 'green' : st === 'QC_REJECTED' ? 'red' : 'amber';
              return (
                <View key={b.id} style={[styles.card, WebGlassStyle.card(20)]}>
                  <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                  <View style={styles.topRow}>
                    <View style={styles.idWrap}>
                      <Text style={styles.batchId}>{b.batch_code}</Text>
                      <Text style={styles.dateText}>Produced {b.production_date}</Text>
                    </View>
                    <StatusBadge label={st.replace(/_/g, ' ')} tone={tone as any} />
                  </View>
                  <View style={styles.details}>
                    <Text style={styles.pickleName}>{b.product_name}</Text>
                    <Text style={styles.meta}>
                      Planned {formatWeight(Number(b.planned_output_kg))}
                      {b.produced_kg != null ? ` · Produced ${formatWeight(Number(b.produced_kg))}` : ''}
                    </Text>
                  </View>

                  {st === 'IN_PRODUCTION' && (
                    <View style={styles.formSection}>
                      <View style={styles.row2}>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Produced (kg)</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={f.producedKg} onChangeText={(v) => patchForm(b.id, { producedKg: v })} />
                        </View>
                        <View style={styles.inputGroup}>
                          <Text style={styles.inputLabel}>Wastage (kg)</Text>
                          <TextInput style={styles.input} keyboardType="numeric" value={f.wastageKg} onChangeText={(v) => patchForm(b.id, { wastageKg: v })} />
                        </View>
                      </View>
                      {Number(f.producedKg) > 0 ? (
                        <Text style={styles.meta} testID={`finished-qty-${b.id}`}>
                          Finished quantity = produced − wasted = {Math.max(Number(f.producedKg) - Number(f.wastageKg || 0), 0)} kg
                        </Text>
                      ) : null}
                      <Button title={busy ? 'Saving…' : 'Record production output'} compact disabled={busy} onPress={() => handleComplete(b)} />
                    </View>
                  )}

                  {st === 'MATURING' && (
                    <View style={styles.formSection}>
                      <Text style={styles.meta}>
                        Preservation Status: PRESERVING — awaiting manufacturer verification
                      </Text>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                        <Button
                          title="Open Preservation & Maturation"
                          compact
                          variant="secondary"
                          onPress={() => router.push('/manufacturer/newPreservationManagement' as any)}
                        />
                        <Text style={styles.dateText}>Enter the actual preservation duration and temperature and confirm completion there; quality control opens once preservation is verified.</Text>
                      </View>
                    </View>
                  )}

                  {(st === 'QC_PENDING' || st === 'NEEDS_REVIEW') && (
                    <View style={styles.formSection}>
                      {preservationByBatch[b.id]?.status !== 'COMPLETED' ? (
                        <View style={{ backgroundColor: '#F8F9FA', borderWidth: 1, borderColor: '#FF7900', borderRadius: Radii.md, padding: 10, gap: 6 }}>
                          <Text style={{ fontFamily: Fonts.sansBold, fontSize: 11.5, color: '#B84F00' }}>
                            Preservation has not been manually verified. Enter the actual duration and temperature before approving stock release.
                          </Text>
                          <Button
                            title="Verify Preservation →"
                            compact
                            variant="secondary"
                            onPress={() => router.push('/manufacturer/newPreservationManagement' as any)}
                          />
                        </View>
                      ) : (
                        <Text style={styles.meta} testID={`qc-preservation-${b.id}`}>
                          Preservation: COMPLETED · {preservationByBatch[b.id]?.actual_duration_days ?? '?'} days · {preservationByBatch[b.id]?.actual_temperature_c ?? '?'}°C · verified by Manufacturer{preservationByBatch[b.id]?.verified_at ? ` at ${new Date(preservationByBatch[b.id]!.verified_at!).toLocaleString()}` : ''}
                        </Text>
                      )}
                      <Text style={styles.meta} testID={`qc-shelf-${b.id}`}>
                        Validated shelf life: {b.shelf_life_days != null ? `${b.shelf_life_days} days (from the verified recipe)` : 'NOT SET'}
                      </Text>
                      {b.shelf_life_days == null ? (
                        <View style={{ backgroundColor: '#F8F9FA', borderWidth: 1, borderColor: '#FF7900', borderRadius: Radii.md, padding: 10, gap: 6 }} testID={`qc-shelf-blocker-${b.id}`}>
                          <Text style={{ fontFamily: Fonts.sansBold, fontSize: 11.5, color: '#B84F00' }}>
                            Release blocked: {b.recipe_id ? 'the recipe linked to this batch has no validated shelf life. Validate it in Recipe Review & Validation.' : 'this batch has no verified recipe, so no validated shelf life exists.'}
                          </Text>
                          {!b.recipe_id ? <NewBatchRecipeLinkCard batchId={b.id} onLinked={() => { void loadBatches(); }} /> : null}
                        </View>
                      ) : null}
                      <View style={styles.scoresGrid}>
                        {scoreInput(b, 'taste', 'Taste (1-5)')}
                        {scoreInput(b, 'aroma', 'Aroma (1-5)')}
                        {scoreInput(b, 'texture', 'Texture (1-5)')}
                        {scoreInput(b, 'color', 'Colour (1-5)')}
                        {scoreInput(b, 'ph', 'pH')}
                      </View>
                      {sizes.length > 0 ? (
                        <View style={styles.scoresGrid}>
                          {sizes.map((sz) => (
                            <View style={styles.scoreCell} key={sz.label}>
                              <Text style={styles.inputLabel}>Jars — {sz.label}</Text>
                              <TextInput
                                style={styles.input}
                                keyboardType="numeric"
                                placeholder="0"
                                placeholderTextColor="#64748B"
                                value={f.jars[sz.label] ?? ''}
                                onChangeText={(v) => patchForm(b.id, { jars: { ...f.jars, [sz.label]: v } })}
                              />
                            </View>
                          ))}
                        </View>
                      ) : null}
                      <View style={{ gap: 4 }}>
                        <Text style={styles.inputLabel}>Notes (required unless approving)</Text>
                        <TextInput style={styles.input} value={f.notes} onChangeText={(v) => patchForm(b.id, { notes: v })} />
                      </View>
                      {(() => {
                        const produced = Number(b.produced_kg ?? 0);
                        const wasted = Number(b.wastage_kg ?? 0);
                        const finished = Math.max(produced - wasted, 0);
                        const jarKg = sizes.reduce((acc, sz) => acc + (Number(f.jars[sz.label] || 0) * Number((sz as any).grams || 0)) / 1000, 0);
                        const over = jarKg > finished;
                        return (
                          <View style={{ gap: 2 }} testID={`qc-qty-summary-${b.id}`}>
                            <Text style={styles.meta}>
                              Produced {produced} kg − wasted {wasted} kg = finished {finished} kg
                            </Text>
                            <Text style={[styles.meta, over && { color: '#B84F00' }]}>
                              Jars filled: {Math.round(jarKg * 1000) / 1000} kg of {finished} kg{over ? ' — more than the finished quantity' : ''}
                            </Text>
                          </View>
                        );
                      })()}
                      {confirmApproveId === b.id ? (
                        <View style={{ gap: 8 }} testID={`approve-confirm-${b.id}`}>
                          <Text style={styles.meta}>
                            This releases the jars as QC-approved finished stock and makes them visible to customers. It cannot be repeated for this batch.
                          </Text>
                          <View style={styles.qcButtonsRow}>
                            <Button
                              title={busy ? 'Releasing…' : 'Confirm release'}
                              compact
                              disabled={busy}
                              onPress={async () => { await handleInspect(b, 'APPROVED'); setConfirmApproveId(null); }}
                            />
                            <Button title="Cancel" compact variant="secondary" disabled={busy} onPress={() => setConfirmApproveId(null)} />
                          </View>
                        </View>
                      ) : null}
                      <View style={styles.qcButtonsRow}>
                        <Button title="Approve & Release Finished Stock" compact disabled={busy || confirmApproveId === b.id || b.shelf_life_days == null || preservationByBatch[b.id]?.status !== 'COMPLETED'} onPress={() => setConfirmApproveId(b.id)} />
                        <Button title="Needs review" compact variant="secondary" disabled={busy} onPress={() => handleInspect(b, 'NEEDS_REVIEW')} />
                        <Button title="Reject" compact variant="secondary" disabled={busy} onPress={() => handleInspect(b, 'REJECTED')} />
                      </View>
                    </View>
                  )}

                  {st === 'QC_APPROVED' && (
                    <View style={styles.footerRow}>
                      <Text style={styles.releasedText}>Approved — QC-approved stock is visible to customers.</Text>
                      <Button title="View Customer Shop →" compact onPress={() => router.push('/manufacturer/newCustomerExploreStock')} />
                    </View>
                  )}
                  {st === 'QC_REJECTED' && <Text style={styles.meta}>Rejected — no stock was released.</Text>}
                </View>
              );
            })}
          </View>
        )}
        <NewWorkflowStepFooter stepNumber={7} continueLabel="Finish & Return Home" />
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 110 },
  heroCard: {
    backgroundColor: Burgundy.glassElevated,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 8,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    marginBottom: 16,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 22, color: Burgundy.cream },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  list: { gap: 12 },
  card: {
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 12,
    overflow: 'hidden',
    position: 'relative',
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  idWrap: { gap: 2 },
  batchId: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  dateText: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  details: { gap: 3 },
  pickleName: { fontFamily: Fonts.serif, fontSize: 17, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  formSection: { flexDirection: 'column', gap: 10, marginTop: 4 },
  row2: { flexDirection: 'row', gap: 10 },
  scoresGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  scoreCell: { width: '48%', gap: 4 },
  qcButtonsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingTop: 6, borderTopWidth: 1, borderTopColor: 'rgba(100, 116, 139, 0.08)' },
  inputGroup: { flex: 1, minWidth: 120, gap: 4 },
  inputLabel: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  input: {
    backgroundColor: Burgundy.glassInput,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
    color: Burgundy.cream,
    fontFamily: Fonts.sansMedium,
    fontSize: 14,
  },
  releasedBox: { backgroundColor: 'rgba(255, 121, 0, 0.2)', padding: 10, borderRadius: Radii.md },
  releasedText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.mintText },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 208, 166, 0.15)',
    paddingTop: 10,
    marginTop: 4,
  },
  valLabel: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  valText: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight },
});
