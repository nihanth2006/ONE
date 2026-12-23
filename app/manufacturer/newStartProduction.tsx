import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, BurgundyCanvas, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { Button } from '@/components/common/Button';
import NewBatchBanner from '@/components/manufacturer/newBatchBanner';
import { useAppStore } from '@/store/useAppStore';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { fetchPicklePreparationSteps, type PicklePreparationStep } from '@/services/newPicklePreparationService';
import { evaluateStart, ingredientsNeedingConfirmation, parseKgInput, type IngredientCheckLine } from '@/services/newSimpleProductionRules';

type Pickle = { id: string; name: string };
type Draft = { draftId: string; batchCode: string; productId: string; productName: string; plannedKg: number | null; recipeId: string | null; recipeSource: string };
type Check = { checked: boolean; ok: boolean; errors: string[]; lines: IngredientCheckLine[]; recipeSource: string };

const EMPTY_CHECK: Check = { checked: false, ok: false, errors: [], lines: [], recipeSource: '' };

/**
 * Start Production (Steps A–E). Selecting a pickle creates a server-side draft with its Batch ID straight away and links the pickle's recipe
 * automatically. No product assignment, recipe verification or approval is needed. Ingredients that are short in the digital stock need the
 * manufacturer's own "I have physically verified" confirmation, which is recorded but never creates or changes stock.
 */
export default function NewStartProductionScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ productId?: string }>();
  const showToast = useAppStore((s) => s.showToast);

  const [pickles, setPickles] = useState<Pickle[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [openDrafts, setOpenDrafts] = useState<{ id: string; batch_code: string; product_id: string; product_name: string; planned_kg: number | null }[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [opening, setOpening] = useState(false);
  const [steps, setSteps] = useState<PicklePreparationStep[]>([]);
  const [stepsLoading, setStepsLoading] = useState(false);
  const [qty, setQty] = useState('');
  const [check, setCheck] = useState<Check>(EMPTY_CHECK);
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});
  const [starting, setStarting] = useState(false);
  const [started, setStarted] = useState<{ batchCode: string; batchId: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const startedRef = useRef(false);
  const seq = useRef(0);

  const loadDrafts = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('new_production_drafts').select('id, batch_code, product_id, product_name, planned_kg').eq('status', 'DRAFT').order('created_at', { ascending: false });
    setOpenDrafts((data ?? []) as any);
  }, []);

  useEffect(() => {
    if (!supabase) return;
    void supabase.from('customer_products').select('id, name').eq('is_active', true).order('name').then(({ data }) => setPickles(((data ?? []) as any[]).map((r) => ({ id: String(r.id), name: String(r.name) }))));
    void loadDrafts();
  }, [loadDrafts]);

  const selectPickle = useCallback(async (productId: string) => {
    setPickerOpen(false); setError(null); setStarted(null); startedRef.current = false;
    setOpening(true);
    try {
      // an untouched draft of a different pickle is cancelled (kept as a void record; its number is never reused)
      if (draft && draft.productId !== productId && !draft.plannedKg && !qty.trim()) {
        try { await newMfgBackend.batchDraftCancel(draft.draftId, 'Replaced by another pickle selection'); } catch { /* keep going */ }
      }
      const d = await newMfgBackend.batchDraftOpen(productId);
      setDraft({ draftId: d.draftId, batchCode: d.batchCode, productId: d.productId, productName: d.productName, plannedKg: d.plannedKg, recipeId: d.recipeId, recipeSource: d.recipeSource });
      setQty(d.plannedKg ? String(Number(d.plannedKg)) : '');
      setConfirmed({}); setCheck(EMPTY_CHECK);
      void loadDrafts();
    } catch (e: any) {
      setError(e?.message ?? 'Could not start a batch for this pickle.');
    } finally { setOpening(false); }
  }, [draft, qty, loadDrafts]);

  // open a pickle passed from another screen (for example the Recipe Library)
  useEffect(() => { if (params.productId && !draft) void selectPickle(String(params.productId)); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [params.productId]);

  // Step B: preparation steps for the selected pickle
  useEffect(() => {
    const my = ++seq.current;
    setSteps([]);
    if (!draft) { setStepsLoading(false); return; }
    setStepsLoading(true);
    fetchPicklePreparationSteps(draft.productId, draft.productName).then((r) => {
      if (seq.current !== my) return;
      setSteps(r.productId === draft.productId && r.available ? r.steps : []);
    }).catch(() => { if (seq.current === my) setSteps([]); }).finally(() => { if (seq.current === my) setStepsLoading(false); });
  }, [draft?.draftId]); // eslint-disable-line react-hooks/exhaustive-deps

  const quantity = useMemo(() => parseKgInput(qty, 'quantity'), [qty]);

  // Step C/D: save the plan on the draft and check ingredient availability (no blocking errors for shortages)
  useEffect(() => {
    if (!draft || !quantity.valid) { setCheck(EMPTY_CHECK); return; }
    let cancelled = false;
    setCheck((p) => ({ ...p, checked: false }));
    const t = setTimeout(() => {
      Promise.all([
        newMfgBackend.batchDraftSetPlan(draft.draftId, quantity.value, draft.recipeId).catch(() => null),
        newMfgBackend.productionCheck(draft.productId, quantity.value, draft.recipeId),
      ]).then(([, res]: any[]) => {
        if (cancelled) return;
        setCheck({ checked: true, ok: Boolean(res?.ok), errors: Array.isArray(res?.errors) ? res.errors.map(String) : [], lines: Array.isArray(res?.requirements) ? res.requirements : [], recipeSource: String(res?.recipeSource ?? '') });
      }).catch((e: any) => { if (!cancelled) setCheck({ checked: true, ok: false, errors: [e?.message ?? 'Could not check ingredient availability.'], lines: [], recipeSource: '' }); });
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [draft, quantity.valid, quantity.value]);

  const readiness = useMemo(() => evaluateStart({ hasDraft: !!draft, quantityValid: quantity.valid, hasRecipe: !!draft?.recipeId || check.recipeSource === 'LIBRARY', checked: check.checked, serverOk: check.ok, lines: check.lines, confirmed }), [draft, quantity.valid, check, confirmed]);
  const short = useMemo(() => ingredientsNeedingConfirmation(check.lines), [check.lines]);

  const start = async () => {
    if (!draft || !quantity.valid || starting || startedRef.current || !readiness.canStart) return;
    startedRef.current = true; setStarting(true); setError(null);
    try {
      const keys = short.filter((l) => confirmed[l.materialKey]).map((l) => l.materialKey);
      const r = await newMfgBackend.startProductionFromDraft(draft.draftId, quantity.value, keys, '', '');
      setStarted({ batchCode: r.batchCode, batchId: r.batchId });
      showToast(`Production started for batch ${r.batchCode}.`, 'success');
      void loadDrafts();
    } catch (e: any) {
      startedRef.current = false;
      setError(e?.message ?? 'Could not start production.');
    } finally { setStarting(false); }
  };

  const cancelBatch = async () => {
    if (!draft) return;
    try { await newMfgBackend.batchDraftCancel(draft.draftId, 'Cancelled by manufacturer'); showToast(`Batch ${draft.batchCode} cancelled. The number is kept for audit and not reused.`); }
    catch (e: any) { showToast(e?.message ?? 'Could not cancel this batch.', 'error'); return; }
    setDraft(null); setQty(''); setConfirmed({}); setCheck(EMPTY_CHECK); void loadDrafts();
  };

  const filtered = pickles.filter((p) => p.name.toLowerCase().includes(query.trim().toLowerCase()));
  const plannedNow = quantity.valid ? quantity.value : draft?.plannedKg ?? null;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Start Production" showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
        {draft ? (
          <NewBatchBanner batchCode={draft.batchCode} pickleName={draft.productName} statusLabel={started ? 'In production' : 'Draft'} plannedKg={started && quantity.valid ? quantity.value : plannedNow} />
        ) : null}

        {/* A */}
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
          <Text style={styles.step}>STEP A · SELECT PICKLE</Text>
          <Text style={styles.sub}>Choose any of the {pickles.length || 56} pickles in the library. Its Batch ID, preparation steps and recipe are loaded for you.</Text>
          <Button title={draft ? 'Change pickle' : 'Select pickle'} variant={draft ? 'secondary' : 'primary'} compact={!!draft} fullWidth onPress={() => setPickerOpen(true)} disabled={!!started} />
          {opening ? <ActivityIndicator color={Burgundy.goldLight} /> : null}
          {!draft && openDrafts.length > 0 ? (
            <View style={{ gap: 6 }}>
              <Text style={styles.label}>Resume a draft batch</Text>
              {openDrafts.map((d) => (
                <Pressable key={d.id} style={styles.resume} onPress={() => selectPickle(d.product_id)}>
                  <Text style={styles.code}>{d.batch_code}</Text>
                  <Text style={styles.meta}>{d.product_name}{d.planned_kg ? ` · ${Number(d.planned_kg)} KG planned` : ''}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          {draft ? <Text style={styles.meta}>Recipe: {draft.recipeId ? (draft.recipeSource === 'LIBRARY' ? 'library recipe linked automatically' : 'your recipe linked') : 'no recipe data found for this pickle'}</Text> : null}
        </View>

        {draft ? (
          <>
            {/* B */}
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
              <Text style={styles.step}>STEP B · PREPARATION STEPS</Text>
              {stepsLoading ? <ActivityIndicator color={Burgundy.goldLight} /> : null}
              {!stepsLoading && steps.length === 0 ? <Text style={styles.meta}>No preparation steps are on record for this pickle. You can still continue.</Text> : null}
              {steps.map((s) => (
                <View key={s.id} style={styles.stepRow}>
                  <View style={styles.stepNo}><Text style={styles.stepNoText}>{s.stepNumber}</Text></View>
                  <Text style={styles.stepText}>{s.stepDescription}</Text>
                </View>
              ))}
            </View>

            {/* C */}
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
              <Text style={styles.step}>STEP C · PRODUCTION QUANTITY</Text>
              <Text style={styles.label}>How much pickle do you want to produce?</Text>
              <View style={styles.qtyRow}>
                <TextInput style={[styles.input, { flex: 1 }]} value={qty} onChangeText={setQty} keyboardType="decimal-pad" placeholder="e.g. 40" placeholderTextColor="#4F6A57" editable={!started} testID="planned-kg-input" />
                <Text style={styles.unit}>KG</Text>
              </View>
              {quantity.error ? <Text style={styles.bad}>{quantity.error}</Text> : null}
              {quantity.valid ? <Text style={styles.value}>Planned Batch Size: {quantity.value} KG</Text> : null}
            </View>

            {/* D */}
            {quantity.valid ? (
              <View style={[styles.card, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={24} variant="default" highlightOpacity={0.18} />
                <Text style={styles.step}>STEP D · INGREDIENT AVAILABILITY</Text>
                {!check.checked ? <ActivityIndicator color={Burgundy.goldLight} /> : null}
                {check.checked && check.errors.map((m, i) => <Text key={i} style={styles.bad}>{m}</Text>)}
                {check.lines.map((l) => {
                  const isShort = l.status === 'INSUFFICIENT';
                  return (
                    <View key={l.materialKey} style={styles.ing}>
                      <View style={styles.ingHead}>
                        <Text style={styles.ingName}>{l.materialName}</Text>
                        <Text style={[styles.badge, isShort ? styles.badgeWarn : styles.badgeOk]}>{isShort ? 'Not in recorded stock' : 'Available'}</Text>
                      </View>
                      <Text style={styles.meta}>Required {l.required} {l.unit} · available in recorded stock {l.available} {l.unit}</Text>
                      {isShort ? (
                        <Pressable style={styles.checkRow} onPress={() => setConfirmed((p) => ({ ...p, [l.materialKey]: !p[l.materialKey] }))} accessibilityRole="checkbox" accessibilityState={{ checked: !!confirmed[l.materialKey] }} testID={`confirm-${l.materialKey}`}>
                          <Ionicons name={confirmed[l.materialKey] ? 'checkbox' : 'square-outline'} size={22} color={Burgundy.goldLight} />
                          <Text style={styles.checkText}>I have physically verified that this ingredient is available.</Text>
                        </Pressable>
                      ) : null}
                    </View>
                  );
                })}
                {short.length > 0 ? <Text style={styles.meta}>Your confirmation is recorded with the batch. It does not add to or change the digital raw-material stock.</Text> : null}
              </View>
            ) : null}

            {/* E */}
            {quantity.valid ? (
              <View style={[styles.card, WebGlassStyle.elevated(22)]}>
                <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.22} />
                <Text style={styles.step}>STEP E · VERIFY & START PRODUCTION</Text>
                <View style={styles.sumRow}><Text style={styles.label}>Batch ID</Text><Text style={styles.code}>{draft.batchCode}</Text></View>
                <View style={styles.sumRow}><Text style={styles.label}>Pickle</Text><Text style={styles.value}>{draft.productName}</Text></View>
                <View style={styles.sumRow}><Text style={styles.label}>Planned quantity</Text><Text style={styles.value}>{quantity.value} KG</Text></View>
                <View style={styles.sumRow}><Text style={styles.label}>Recipe & steps</Text><Text style={styles.value}>{draft.recipeId || check.recipeSource ? 'Linked' : 'Missing'} · {steps.length} steps</Text></View>
                <View style={styles.sumRow}><Text style={styles.label}>Ingredients</Text><Text style={styles.value}>{check.lines.length - short.length} in stock · {short.filter((l) => confirmed[l.materialKey]).length} confirmed manually{short.filter((l) => !confirmed[l.materialKey]).length ? ` · ${short.filter((l) => !confirmed[l.materialKey]).length} to confirm` : ''}</Text></View>
                {error ? <Text style={styles.bad}>{error}</Text> : null}
                {!readiness.canStart && !started ? readiness.reasons.map((r, i) => <Text key={i} style={styles.meta}>• {r}</Text>) : null}
                {started ? (
                  <View style={{ gap: 8 }}>
                    <Text style={styles.ok}>Production started. Batch {started.batchCode} is in production.</Text>
                    <Button title="Open Preservation & Maturation →" fullWidth onPress={() => router.replace('/manufacturer/newPreservationManagement' as any)} />
                    <Button title="Production Batches" variant="secondary" compact onPress={() => router.replace('/manufacturer/newProductionManagement' as any)} />
                  </View>
                ) : (
                  <>
                    <Button title={starting ? 'Starting…' : 'VERIFY & START PRODUCTION'} fullWidth loading={starting} disabled={!readiness.canStart || starting} onPress={start} testID="start-production" />
                    <Button title="Cancel this batch" variant="ghost" compact onPress={cancelBatch} />
                  </>
                )}
              </View>
            ) : null}
          </>
        ) : null}
        {!draft && error ? <Text style={styles.bad}>{error}</Text> : null}
      </ScrollView>

      <Modal visible={pickerOpen} animationType="slide" transparent onRequestClose={() => setPickerOpen(false)}>
        <View style={styles.modalWrap}>
          <View style={styles.modal}>
            <Text style={styles.step}>SELECT PICKLE</Text>
            <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Search pickles" placeholderTextColor="#4F6A57" />
            <ScrollView style={{ maxHeight: 420 }} keyboardShouldPersistTaps="handled">
              {filtered.map((p) => (
                <Pressable key={p.id} style={styles.pickRow} onPress={() => selectPickle(p.id)} testID={`pickle-${p.id}`}>
                  <Text style={styles.value}>{p.name}</Text>
                </Pressable>
              ))}
              {filtered.length === 0 ? <Text style={styles.meta}>No pickle matches your search.</Text> : null}
            </ScrollView>
            <Button title="Close" variant="secondary" compact onPress={() => setPickerOpen(false)} />
          </View>
        </View>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 12 },
  card: { backgroundColor: Burgundy.glass, borderWidth: 1, borderColor: Burgundy.glassBorderBright, borderRadius: Radii.xl, padding: 16, gap: 10, overflow: 'hidden', position: 'relative' },
  step: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.1, color: Burgundy.goldLight },
  sub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft, lineHeight: 18 },
  label: { fontFamily: Fonts.sansMedium, fontSize: 13, color: Burgundy.cream },
  meta: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, lineHeight: 17 },
  value: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, flexShrink: 1, textAlign: 'right' },
  code: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  bad: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25' },
  ok: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  input: { backgroundColor: Burgundy.glassInput, borderWidth: 1, borderColor: Burgundy.glassBorder, borderRadius: Radii.md, paddingHorizontal: 12, paddingVertical: 10, color: Burgundy.cream, fontFamily: Fonts.sansMedium, fontSize: 15 },
  qtyRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  unit: { fontFamily: Fonts.sansBold, fontSize: 14, color: Burgundy.goldLight },
  stepRow: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  stepNo: { width: 26, height: 26, borderRadius: 13, borderWidth: 1, borderColor: Burgundy.glassBorderStrong, alignItems: 'center', justifyContent: 'center' },
  stepNoText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.goldLight },
  stepText: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: Burgundy.cream, lineHeight: 19 },
  ing: { gap: 4, paddingVertical: 8, borderTopWidth: 1, borderTopColor: Burgundy.glassBorder },
  ingHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  ingName: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  badge: { fontFamily: Fonts.sansBold, fontSize: 10.5, paddingHorizontal: 8, paddingVertical: 3, borderRadius: Radii.sm, overflow: 'hidden' },
  badgeOk: { color: Burgundy.mintText, backgroundColor: Burgundy.mintBg },
  badgeWarn: { color: Burgundy.blueText, backgroundColor: Burgundy.blueBg },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  checkText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12.5, color: Burgundy.cream },
  sumRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  resume: { padding: 10, borderRadius: Radii.md, borderWidth: 1, borderColor: Burgundy.glassBorder, gap: 2 },
  modalWrap: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.5)' },
  modal: { backgroundColor: Burgundy.glassElevated, borderTopLeftRadius: Radii.xl, borderTopRightRadius: Radii.xl, padding: 16, gap: 10 },
  pickRow: { paddingVertical: 12, paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: Burgundy.glassBorder },
});
