import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from '@/theme/newThemedReactNative';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { getPickleProImage, getProductImageSource } from '@/data/mock/images';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { useNewRecipes } from '@/services/newRecipeBackendService';
import { copyTemplateToDraft } from '@/services/newRecipeTemplateService';
import {
  fetchPicklePreparationSteps,
  formatPreparationStepNumber,
  type PicklePreparationStep,
} from '@/services/newPicklePreparationService';
import {
  evaluateStage5Ingredients,
  type IngredientEligibility,
  type RawLotForCheck,
} from '@/services/newStage5VerificationRules';
import {
  evaluateBatchReadiness,
  translateProductionStartError,
  validateProductionQuantity,
} from '@/services/newProductionStartRules';
import { useAppStore } from '@/store/useAppStore';

const ELIGIBILITY_META: Record<IngredientEligibility, { label: string; tone: 'green' | 'amber' | 'red' | 'grey' }> = {
  READY: { label: 'Ready', tone: 'green' },
  SHORTFALL: { label: 'Low Stock', tone: 'amber' },
  EXPIRED_OR_BLOCKED: { label: 'Expired / Blocked', tone: 'red' },
  NO_STOCK: { label: 'No Stock', tone: 'red' },
};

function PickleThumb({ name, imageUri, size = 48 }: { name: string; imageUri?: string; size?: number }) {
  const src = imageUri || getPickleProImage(name);
  if (src) {
    return (
      <Image
        source={getProductImageSource(src)}
        style={{ width: size, height: size, borderRadius: Radii.md, backgroundColor: '#F1FBEA' }}
        contentFit="cover"
      />
    );
  }
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Radii.md,
        backgroundColor: '#F1FBEA',
        borderWidth: 1,
        borderColor: BrandPalette.emeraldBorder,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Ionicons name="leaf-outline" size={Math.round(size * 0.45)} color={BrandPalette.emerald} />
    </View>
  );
}

export default function NewBatchRecipeVerificationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ productId?: string }>();
  const showToast = useAppStore((s) => s.showToast);
  const { records: allRecipes, loading: recipesLoading, refresh: refreshRecipes, getByProductId } = useNewRecipes();

  const [selectedProductId, setSelectedProductId] = useState<string>(params.productId || '');
  const [showPicklePicker, setShowPicklePicker] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>('');
  const [libraryTemplateId, setLibraryTemplateId] = useState<string | null>(null);
  const [copyingLibrary, setCopyingLibrary] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [productImages, setProductImages] = useState<Record<string, string>>({});

  // Dynamic 4-step preparation library state (strictly scoped to selectedProductId)
  const [prepSteps, setPrepSteps] = useState<PicklePreparationStep[]>([]);
  const [prepLoading, setPrepLoading] = useState(false);
  const [prepProductId, setPrepProductId] = useState<string>('');
  const prepRequestSeqRef = useRef(0);

  // Batch quantity & FIFO lot verification state
  const [plannedKg, setPlannedKg] = useState('');
  const [quantityTouched, setQuantityTouched] = useState(false);
  const [starting, setStarting] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [lots, setLots] = useState<RawLotForCheck[]>([]);
  const [lotsLoading, setLotsLoading] = useState(true);
  const [lotsError, setLotsError] = useState<string | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  // Server-side check (recipe data, preservation period, raw-material availability). No Admin assignment or recipe approval is required.
  const [serverCheck, setServerCheck] = useState<{
    checked: boolean;
    ok: boolean;
    errors: string[];
    warnings: string[];
    requirements: { materialKey: string; materialName: string; unit: string; required: number; available: number; shortfall: number; status: 'AVAILABLE' | 'INSUFFICIENT' }[];
  }>({ checked: false, ok: false, errors: [], warnings: [], requirements: [] });
  const [createdBatchSnapshot, setCreatedBatchSnapshot] = useState<{
    batchId: string;
    pickleName: string;
    version: string;
    plannedKg: number;
    eligibleDate?: string;
    createdAt: string;
  } | null>(null);

  useFocusEffect(
    useCallback(() => {
      void refreshRecipes();
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])
  );

  useEffect(() => {
    let alive = true;
    setLibraryTemplateId(null);
    setSelectedRecipeId('');
    if (!supabase || !selectedProductId) return;
    supabase.from('new_recipe_templates').select('id').eq('product_id', selectedProductId).neq('status', 'RETIRED').limit(1)
      .then(({ data }) => { if (alive) setLibraryTemplateId(data?.[0]?.id ? String(data[0].id) : null); });
    return () => { alive = false; };
  }, [selectedProductId]);

  const handleUseLibraryRecipe = async () => {
    if (!libraryTemplateId || copyingLibrary) return;
    setCopyingLibrary(true);
    try {
      const id = await copyTemplateToDraft(libraryTemplateId, 'Copied from the recipe library by the manufacturer');
      await refreshRecipes();
      setSelectedRecipeId(id);
      showToast('Library recipe copied to your recipes. Review it and add the maturation days.', 'success');
      router.push({ pathname: '/manufacturer/newRecipeForm', params: { productId: selectedProductId, returnTo: 'batch' } } as any);
    } catch (e: any) {
      showToast(e?.message ?? 'Could not copy the library recipe.', 'error');
    } finally {
      setCopyingLibrary(false);
    }
  };

  const loadProductImages = useCallback(async () => {
    if (!supabase) return;
    try {
      const { data, error } = await supabase
        .from('customer_products')
        .select('id, image')
        .eq('is_active', true);
      if (error || !data) return;
      const map: Record<string, string> = {};
      for (const row of data as any[]) {
        if (row.id && row.image) map[String(row.id)] = String(row.image);
      }
      setProductImages(map);
    } catch {
      // Fall back to bundled product thumbnails when image query is unavailable
    }
  }, []);

  const loadLots = useCallback(async () => {
    if (!supabase) {
      setLotsLoading(false);
      return;
    }
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session) {
      setLotsLoading(false);
      return;
    }
    setLotsLoading(true);
    setLotsError(null);
    const { data, error } = await supabase
      .from('new_raw_material_lots')
      .select('id, lot_code, material_name, material_key, unit, on_hand_quantity, reserved_quantity, expiry_date, status')
      .order('expiry_date', { ascending: true, nullsFirst: false });
    if (error) {
      console.warn('[NewBatch] Raw lot lookup failed:', error.code, error.message);
      setLotsError('Could not load raw material stock right now.');
      setLots([]);
    } else {
      setLots(
        (data ?? []).map((row: any) => ({
          id: String(row.id),
          lotCode: String(row.lot_code),
          materialName: String(row.material_name),
          materialKey: row.material_key ? String(row.material_key) : undefined,
          unit: String(row.unit || 'kg'),
          onHandQuantity: Number(row.on_hand_quantity ?? 0),
          reservedQuantity: Number(row.reserved_quantity ?? 0),
          expiryDate: row.expiry_date ? String(row.expiry_date) : null,
          status: String(row.status || 'ACTIVE'),
        }))
      );
    }
    setLotsLoading(false);
  }, []);

  useEffect(() => {
    void loadLots();
    void loadProductImages();
  }, [loadLots, loadProductImages]);

  useFocusEffect(
    useCallback(() => {
      void loadLots();
    }, [loadLots])
  );

  // Sync initial productId from route params
  useEffect(() => {
    if (params.productId && allRecipes.some((r) => r.productId === params.productId)) {
      setSelectedProductId(params.productId);
      setCheckedItems({});
      setCreatedBatchSnapshot(null);
      setSubmitError(null);
    } else if (!selectedProductId && allRecipes.length > 0) {
      setSelectedProductId(allRecipes[0].productId);
    }
  }, [params.productId, allRecipes, selectedProductId]);

  const recipeRecord = useMemo(
    () => (selectedProductId ? getByProductId(selectedProductId) : null) ?? allRecipes[0] ?? null,
    [selectedProductId, getByProductId, allRecipes]
  );

  const activeProductId = recipeRecord?.productId ?? '';
  const activePickleName = recipeRecord?.pickleName ?? '';

  // Immediately clear stale cards and fetch the exact 4 preparation steps for the selected pickle
  useEffect(() => {
    const seq = ++prepRequestSeqRef.current;
    setPrepSteps([]);
    setPrepProductId(activeProductId);

    if (!activeProductId) {
      setPrepLoading(false);
      return;
    }

    setPrepLoading(true);
    fetchPicklePreparationSteps(activeProductId, activePickleName)
      .then((res) => {
        if (prepRequestSeqRef.current !== seq) return;
        if (res.productId === activeProductId && res.available && res.steps.length === 4) {
          setPrepSteps(res.steps);
        } else {
          setPrepSteps([]);
        }
      })
      .catch(() => {
        if (prepRequestSeqRef.current !== seq) return;
        setPrepSteps([]);
      })
      .finally(() => {
        if (prepRequestSeqRef.current === seq) {
          setPrepLoading(false);
        }
      });
  }, [activeProductId, activePickleName]);

  const currentVer = useMemo(() => {
    const versions = recipeRecord?.versions ?? [];
    if (versions.length === 0) return null;
    // Any of the manufacturer's own recipes can be used; no approval is needed. The newest one is the default.
    return versions.find((v) => v.recipeId === selectedRecipeId) ?? versions[0];
  }, [recipeRecord, selectedRecipeId]);

  const quantityCheck = useMemo(() => validateProductionQuantity(plannedKg), [plannedKg]);
  const parsedKg = quantityCheck.valid ? quantityCheck.value : 0;

  // Ask the server whether this batch may start. Debounced; re-runs when stock reloads.
  useEffect(() => {
    if (!activeProductId || !quantityCheck.valid) {
      setServerCheck({ checked: false, ok: false, errors: [], warnings: [], requirements: [] });
      return;
    }
    let cancelled = false;
    setServerCheck((prev) => ({ ...prev, checked: false }));
    const timer = setTimeout(() => {
      newMfgBackend
        .productionCheck(activeProductId, quantityCheck.value, currentVer?.recipeId ?? null)
        .then((res: any) => {
          if (cancelled) return;
          setServerCheck({
            checked: true,
            ok: Boolean(res?.ok),
            errors: Array.isArray(res?.errors) ? res.errors.map(String) : [],
            warnings: Array.isArray(res?.warnings) ? res.warnings.map(String) : [],
            requirements: Array.isArray(res?.requirements) ? res.requirements : [],
          });
        })
        .catch((e: any) => {
          if (cancelled) return;
          setServerCheck({
            checked: true,
            ok: false,
            errors: [translateProductionStartError(e).userMessage],
            warnings: [],
            requirements: [],
          });
        });
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeProductId, quantityCheck.valid, quantityCheck.value, lots, currentVer?.recipeId]);

  const ingredientLines = useMemo(() => {
    if (!currentVer) return [];
    return evaluateStage5Ingredients(
      currentVer.ingredients.map((ing) => ({
        id: ing.id,
        name: ing.name,
        quantityPerKg: ing.quantity,
        unit: ing.unit,
      })),
      lots,
      parsedKg
    );
  }, [currentVer, lots, parsedKg]);

  const visiblePrepSteps =
    prepProductId === activeProductId && prepSteps.length === 4 && prepSteps.every((s) => s.productId === activeProductId)
      ? prepSteps
      : [];

  const readiness = useMemo(
    () =>
      evaluateBatchReadiness({
        hasProduct: Boolean(recipeRecord),
        productName: activePickleName,
        quantityInput: plannedKg,
        hasPrepSteps: visiblePrepSteps.length === 4,
        ingredientCount: ingredientLines.length,
        readyIngredientCount: ingredientLines.filter((l) => l.eligibility === 'READY').length,
        shortageIngredientCount: ingredientLines.filter((l) => l.eligibility !== 'READY').length,
        serverCheck: { checked: serverCheck.checked, ok: serverCheck.ok, errors: serverCheck.errors },
      }),
    [recipeRecord, activePickleName, plannedKg, visiblePrepSteps.length, ingredientLines, serverCheck]
  );

  const toggleCheck = (ingId: string) => {
    setCheckedItems((prev) => ({ ...prev, [ingId]: !prev[ingId] }));
  };

  const handleSelectProduct = (productId: string) => {
    if (productId !== selectedProductId) {
      setPrepSteps([]);
      setPrepProductId(productId);
      setPrepLoading(true);
    }
    setSelectedProductId(productId);
    setShowPicklePicker(false);
    setCheckedItems({});
    setSubmitError(null);
    setSearchQuery('');
  };

  const handleOpenConfirm = () => {
    setQuantityTouched(true);
    setSubmitError(null);
    if (!readiness.canStart) {
      const firstIssue = readiness.blockingReasons[0] || 'Complete the required details first.';
      setSubmitError(firstIssue);
      showToast(firstIssue, 'error');
      return;
    }
    setConfirmModalOpen(true);
  };

  const handleConfirmStartProduction = async () => {
    if (starting || !recipeRecord || !quantityCheck.valid) return;
    setStarting(true);
    setSubmitError(null);
    try {
      const res = await newMfgBackend.startProduction(recipeRecord.productId, quantityCheck.value, '', '', undefined, currentVer?.recipeId ?? null);
      const batchCode = String(res?.batchCode ?? res?.batchId ?? '').trim();
      if (!batchCode) {
        throw new Error('The server did not return a batch ID.');
      }
      setConfirmModalOpen(false);
      setCreatedBatchSnapshot({
        batchId: batchCode,
        pickleName: recipeRecord.pickleName,
        version: currentVer?.versionNumber ? `v${currentVer.versionNumber}` : 'Standard Prep Recipe',
        plannedKg: quantityCheck.value,
        eligibleDate: res?.eligibleDate ? String(res.eligibleDate) : undefined,
        createdAt: new Date().toLocaleString(),
      });
      await loadLots();
      showToast('Your production batch has been created successfully!', 'success');
    } catch (e: any) {
      setConfirmModalOpen(false);
      const translated = translateProductionStartError(e);
      console.warn('[NewBatch] Start production failed:', translated.technicalDetail);
      setSubmitError(translated.userMessage);
      showToast(translated.userMessage, 'error');
    } finally {
      setStarting(false);
    }
  };

  const filteredPickles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allRecipes.filter((r) => {
      if (!q) return true;
      return (
        r.pickleName.toLowerCase().includes(q) ||
        (r.category || '').toLowerCase().includes(q)
      );
    });
  }, [allRecipes, searchQuery]);

  const recipeVersionLabel = currentVer?.versionNumber
    ? `Version ${currentVer.versionNumber} (${currentVer.status})`
    : 'Standard Preparation Steps';

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title="Start New Batch" showBack />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {createdBatchSnapshot ? (
          <View style={[styles.successCard, WebGlassStyle.elevated(24)]} testID="batch-created-success-card">
            <FrostedBackdrop intensity={30} variant="elevated" highlightOpacity={0.28} />
            <View style={styles.successHead}>
              <Ionicons name="checkmark-circle" size={30} color={BrandPalette.emerald} />
              <Text style={styles.successTitle}>Your production batch has been created successfully!</Text>
            </View>
            <Text style={styles.successSub}>
              Your batch is saved and ready to track through production, maturation, and quality check.
            </Text>

            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Batch ID</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.batchId}</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Pickle</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.pickleName}</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Planned Quantity</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.plannedKg} KG</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Recipe</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.version}</Text>
            </View>
            {createdBatchSnapshot.eligibleDate ? (
              <View style={styles.snapshotBox}>
                <Text style={styles.snapLabel}>Ready for Quality Check From</Text>
                <Text style={styles.snapVal}>{createdBatchSnapshot.eligibleDate}</Text>
              </View>
            ) : null}
            <View style={[styles.snapshotBox, { borderBottomWidth: 0 }]}>
              <Text style={styles.snapLabel}>Created At</Text>
              <Text style={styles.snapVal}>{createdBatchSnapshot.createdAt}</Text>
            </View>

            <View style={styles.nextActionBox}>
              <Text style={styles.nextActionTitle}>Next Step</Text>
              <Text style={styles.nextActionText}>
                Track this batch in Production & Verification, then record finished output when cooking is done.
              </Text>
            </View>

            <View style={{ gap: 8 }}>
              <Button
                title="View Production Batches →"
                onPress={() =>
                  router.push('/manufacturer/newProductionManagement' as any)
                }
              />
              <Button
                title="Start Another Batch"
                variant="secondary"
                onPress={() => {
                  setCreatedBatchSnapshot(null);
                  setCheckedItems({});
                  setPlannedKg('');
                  setQuantityTouched(false);
                  setSubmitError(null);
                }}
              />
            </View>
          </View>
        ) : recipesLoading ? (
          <View style={[styles.card, WebGlassStyle.card(20), { alignItems: 'center', paddingVertical: 28 }]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <ActivityIndicator size="large" color={BrandPalette.emerald} />
            <Text style={[styles.cardSub, { marginTop: 8 }]}>Loading pickles and recipes...</Text>
          </View>
        ) : !recipeRecord ? (
          <View style={[styles.card, WebGlassStyle.card(20), { alignItems: 'center', paddingVertical: 28, gap: 10 }]}>
            <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
            <Ionicons name="restaurant-outline" size={30} color={BrandPalette.textMuted} />
            <Text style={styles.cardTitle}>No pickles found</Text>
            <Text style={[styles.cardSub, { textAlign: 'center' }]}>
              Could not load active pickle products right now. Please try again.
            </Text>
            <Button title="Refresh" variant="secondary" compact onPress={() => void refreshRecipes()} />
          </View>
        ) : (
          <>
            {/* Intro step guide pill row */}
            <View style={[styles.guideBanner, WebGlassStyle.card(18)]}>
              <FrostedBackdrop intensity={20} variant="default" highlightOpacity={0.18} />
              <Text style={styles.guideTitle}>Simple 5-Step Batch Setup</Text>
              <Text style={styles.guideSub}>
                A. Choose Pickle · B. Read Steps · C. Enter KG · D. Review · E. Confirm & Start
              </Text>
            </View>

            {/* Step A — Select Your Pickle */}
            <SectionTitle title="Step A · Select Your Pickle" />
            <Pressable
              onPress={() => setShowPicklePicker((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel={`Selected pickle ${recipeRecord.pickleName}. Tap to change pickle`}
              testID="new-batch-select-pickle-btn"
              style={[styles.card, WebGlassStyle.card(20)]}
            >
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <View style={styles.pickleSelectedRow}>
                <PickleThumb
                  name={recipeRecord.pickleName}
                  imageUri={productImages[recipeRecord.productId]}
                  size={56}
                />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={styles.label}>SELECTED PICKLE</Text>
                  <Text style={styles.valText}>{recipeRecord.pickleName}</Text>
                  <Text style={styles.catText}>{recipeRecord.category || 'Traditional Pickle'}</Text>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 6 }}>
                  <StatusBadge label="Ready" tone="green" />
                  <Ionicons name={showPicklePicker ? 'chevron-up' : 'chevron-down'} size={20} color={BrandPalette.blue} />
                </View>
              </View>
            </Pressable>

            {showPicklePicker && (
              <View style={[styles.pickerBox, WebGlassStyle.card(22)]}>
                <FrostedBackdrop intensity={26} variant="default" highlightOpacity={0.24} />
                <View style={styles.pickerSearchBox}>
                  <Ionicons name="search" size={16} color={BrandPalette.blue} />
                  <TextInput
                    style={styles.pickerSearchInput}
                    placeholder="Search pickle name or category..."
                    placeholderTextColor={BrandPalette.textMuted}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                    accessibilityLabel="Search pickles"
                  />
                  {searchQuery.length > 0 && (
                    <Pressable onPress={() => setSearchQuery('')} accessibilityLabel="Clear search">
                      <Ionicons name="close-circle" size={16} color={BrandPalette.textMuted} />
                    </Pressable>
                  )}
                </View>

                <ScrollView style={styles.pickerListScroll} nestedScrollEnabled>
                  {filteredPickles.length === 0 ? (
                    <Text style={styles.noMatchText}>
                      {`No matching pickles found for "${searchQuery}".`}
                    </Text>
                  ) : (
                    filteredPickles.map((item) => (
                      <Pressable
                        key={item.productId}
                        onPress={() => handleSelectProduct(item.productId)}
                        style={[styles.pickerItem, item.productId === activeProductId && styles.pickerItemActive]}
                      >
                        <PickleThumb
                          name={item.pickleName}
                          imageUri={productImages[item.productId]}
                          size={40}
                        />
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[
                              styles.pickerItemText,
                              item.productId === activeProductId && styles.pickerItemTextActive,
                            ]}
                            numberOfLines={1}
                          >
                            {item.pickleName}
                          </Text>
                          <Text style={styles.pickerItemSub} numberOfLines={1}>
                            {item.category || 'Traditional Pickle'}
                          </Text>
                        </View>
                        {item.productId === activeProductId && (
                          <Ionicons name="checkmark-circle" size={18} color={BrandPalette.blue} />
                        )}
                      </Pressable>
                    ))
                  )}
                </ScrollView>
                <Text style={styles.pickerFoot}>
                  Showing {filteredPickles.length} of {allRecipes.length} pickles
                </Text>
              </View>
            )}

            {/* Step B — View Preparation Instructions */}
            <SectionTitle title="Step B · Preparation Steps & Recipe" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <View style={styles.rowBetween}>
                <Text style={[styles.prepPickleTitle, { flex: 1 }]}>{recipeRecord.pickleName}</Text>
                <StatusBadge label={recipeVersionLabel} tone={currentVer ? 'green' : 'grey'} />
              </View>

              {(recipeRecord.versions?.length ?? 0) > 1 ? (
                <View style={{ gap: 6 }}>
                  <Text style={styles.subHeading}>Choose which of your recipes to use</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                    {recipeRecord.versions.map((v) => (
                      <Pressable
                        key={v.recipeId ?? v.versionNumber}
                        onPress={() => setSelectedRecipeId(v.recipeId ?? '')}
                        style={[styles.pickerItem, (currentVer?.recipeId ?? '') === (v.recipeId ?? '') && styles.pickerItemActive, { paddingVertical: 6, paddingHorizontal: 10 }]}
                        accessibilityRole="button"
                      >
                        <Text style={styles.checkName}>{`Recipe v${v.versionNumber}`}</Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}

              {!currentVer ? (
                <Text style={styles.checkInstruction}>
                  This pickle has no recipe on your account yet. Create your own recipe, or start from the library recipe, then enter the quantity.
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <Button
                  title={currentVer ? 'Edit my recipe' : 'Create new recipe'}
                  compact
                  variant="secondary"
                  testID="new-batch-recipe-btn"
                  onPress={() => router.push({ pathname: '/manufacturer/newRecipeForm', params: { productId: recipeRecord.productId, returnTo: 'batch' } } as any)}
                />
                {libraryTemplateId && !currentVer ? (
                  <Button title={copyingLibrary ? 'Copying…' : 'Use library recipe'} compact variant="secondary" disabled={copyingLibrary} onPress={handleUseLibraryRecipe} testID="new-batch-library-btn" />
                ) : null}
              </View>

              {currentVer && currentVer.ingredients.length > 0 ? (
                <View style={styles.ingredientPreviewBox}>
                  <Text style={styles.subHeading}>Ingredients (per 1 KG)</Text>
                  {currentVer.ingredients.map((ing) => (
                    <View key={ing.id} style={styles.ingredientPreviewRow}>
                      <Text style={styles.ingName}>{ing.name}</Text>
                      <Text style={styles.ingQty}>
                        {ing.quantity} {ing.unit}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}

              <Text style={styles.subHeading}>Preparation Steps</Text>
              {prepLoading ? (
                <View style={styles.prepStateBox}>
                  <ActivityIndicator size="small" color={BrandPalette.emerald} />
                  <Text style={styles.noMatchText}>Loading preparation steps...</Text>
                </View>
              ) : visiblePrepSteps.length === 4 ? (
                <View style={styles.prepCardsGrid}>
                  {visiblePrepSteps.map((step) => (
                    <View key={`${step.productId}-${step.stepNumber}`} style={styles.prepCard}>
                      <View style={styles.prepStepBadge}>
                        <Text style={styles.prepStepNum}>
                          {formatPreparationStepNumber(step.stepNumber)}
                        </Text>
                      </View>
                      <Text style={styles.prepStepText}>{step.stepDescription}</Text>
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.prepStateBox}>
                  <Ionicons name="information-circle-outline" size={18} color={BrandPalette.textMuted} />
                  <Text style={styles.prepUnavailableText}>Preparation steps are not available for this pickle yet.</Text>
                </View>
              )}
            </View>

            {/* Step C — Enter Production Quantity */}
            <SectionTitle title="Step C · Enter Production Quantity" />
            <View style={[styles.card, WebGlassStyle.card(20)]}>
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <Text style={styles.qtyQuestion}>How much pickle do you want to produce?</Text>
              <View style={styles.qtyInputRow}>
                <TextInput
                  value={plannedKg}
                  onChangeText={(txt) => {
                    setPlannedKg(txt);
                    setSubmitError(null);
                  }}
                  onBlur={() => setQuantityTouched(true)}
                  keyboardType="decimal-pad"
                  placeholder="Example: 25"
                  placeholderTextColor={BrandPalette.textMuted}
                  accessibilityLabel="Production quantity in kilograms"
                  testID="new-batch-quantity-input"
                  style={[
                    styles.qtyInput,
                    quantityTouched && !quantityCheck.valid && styles.qtyInputError,
                  ]}
                />
                <View style={styles.unitBox}>
                  <Text style={styles.unitText}>KG</Text>
                </View>
              </View>
              {quantityTouched && !quantityCheck.valid && quantityCheck.error ? (
                <Text style={styles.errorText} testID="quantity-validation-error">
                  {quantityCheck.error}
                </Text>
              ) : quantityCheck.valid ? (
                <Text style={styles.okText}>
                  Planned batch size: {quantityCheck.value} KG
                </Text>
              ) : (
                <Text style={styles.checkInstruction}>
                  Enter a number in kilograms (KG). Example: 10, 25, or 12.5.
                </Text>
              )}

              {lotsLoading ? (
                <Text style={styles.noMatchText}>Checking available raw ingredients...</Text>
              ) : lotsError ? (
                <Text style={styles.errorText}>{lotsError}</Text>
              ) : null}

              {serverCheck.checked && serverCheck.requirements.length > 0 && (
                <View style={{ gap: 6, marginTop: 4 }} testID="server-ingredient-validation">
                  <Text style={styles.subHeading}>Raw-material availability (oldest unexpired stock is used first)</Text>
                  {serverCheck.requirements.map((r) => (
                    <View key={r.materialKey} style={[styles.checkRow, r.status === 'INSUFFICIENT' && styles.checkRowWarn]}>
                      <View style={{ flex: 1, gap: 3 }}>
                        <View style={styles.rowBetween}>
                          <Text style={styles.checkName}>{r.materialName}</Text>
                          <StatusBadge
                            label={r.status === 'AVAILABLE' ? 'Available' : 'Insufficient'}
                            tone={r.status === 'AVAILABLE' ? 'green' : 'red'}
                          />
                        </View>
                        <Text style={styles.checkMeta}>
                          Required: {r.required} {r.unit} · Available: {r.available} {r.unit}
                          {r.shortfall > 0 ? ` · Short: ${r.shortfall} ${r.unit}` : ''}
                        </Text>
                      </View>
                    </View>
                  ))}
                </View>
              )}
              {serverCheck.checked && serverCheck.warnings.length > 0 && (
                <View style={{ gap: 3 }} testID="server-check-warnings">
                  {serverCheck.warnings.map((w) => (
                    <Text key={w} style={styles.checkInstruction}>{w}</Text>
                  ))}
                </View>
              )}
              {serverCheck.checked && !serverCheck.ok && serverCheck.errors.length > 0 && (
                <View style={styles.errorBanner} testID="server-check-errors">
                  <Ionicons name="alert-circle" size={19} color="#075B25" />
                  <View style={{ flex: 1, gap: 3 }}>
                    {serverCheck.errors.map((e) => (
                      <Text key={e} style={styles.errorText}>{e}</Text>
                    ))}
                  </View>
                </View>
              )}

              {ingredientLines.length > 0 && (
                <View style={{ gap: 6, marginTop: 4 }}>
                  <Text style={styles.subHeading}>Ingredient Stock Checklist</Text>
                  {ingredientLines.map((line) => {
                    const isChecked = Boolean(checkedItems[line.ingredientId]);
                    const meta = ELIGIBILITY_META[line.eligibility];
                    return (
                      <Pressable
                        key={line.ingredientId}
                        onPress={() => toggleCheck(line.ingredientId)}
                        style={[
                          styles.checkRow,
                          isChecked && styles.checkRowActive,
                          line.eligibility !== 'READY' && parsedKg > 0 && styles.checkRowWarn,
                        ]}
                      >
                        <Ionicons
                          name={isChecked ? 'checkbox' : 'square-outline'}
                          size={22}
                          color={isChecked ? BrandPalette.emerald : BrandPalette.textMuted}
                        />
                        <View style={{ flex: 1, gap: 3 }}>
                          <View style={styles.rowBetween}>
                            <Text style={[styles.checkName, isChecked && styles.checkNameActive]}>
                              {line.name}
                            </Text>
                            <StatusBadge label={meta.label} tone={meta.tone} />
                          </View>
                          <Text style={styles.checkMeta}>
                            Need: {parsedKg > 0 ? `${line.requiredQty} ${line.unit}` : `${line.quantityPerKg} ${line.unit} per KG`} · Available: {line.availableUsableQty} {line.unit}
                            {line.shortageQty > 0 ? ` · Short: ${line.shortageQty} ${line.unit}` : ''}
                          </Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            {/* Step D — Review Batch Details */}
            <SectionTitle title="Step D · Review Batch Details" />
            <View style={[styles.card, WebGlassStyle.card(20)]} testID="batch-review-card">
              <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
              <View style={styles.reviewTopRow}>
                <PickleThumb
                  name={recipeRecord.pickleName}
                  imageUri={productImages[recipeRecord.productId]}
                  size={46}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.reviewPickleName}>{recipeRecord.pickleName}</Text>
                  <Text style={styles.catText}>{recipeVersionLabel}</Text>
                </View>
              </View>

              <View style={styles.snapshotBox}>
                <Text style={styles.snapLabel}>Planned Quantity</Text>
                <Text style={styles.snapVal}>
                  {quantityCheck.valid ? `${quantityCheck.value} KG` : 'Not entered yet'}
                </Text>
              </View>
              <View style={styles.snapshotBox}>
                <Text style={styles.snapLabel}>Ingredients Listed</Text>
                <Text style={styles.snapVal}>
                  {ingredientLines.length > 0 ? `${ingredientLines.length} item(s)` : 'Standard prep recipe'}
                </Text>
              </View>

              <View style={{ gap: 6, marginTop: 4 }}>
                <Text style={styles.subHeading}>Ready Check</Text>
                {readiness.prerequisites.map((p) => (
                  <View key={p.label} style={styles.prereqRow}>
                    <Ionicons
                      name={p.ok ? 'checkmark-circle' : 'alert-circle-outline'}
                      size={17}
                      color={p.ok ? BrandPalette.emerald : '#087B2E'}
                    />
                    <Text style={styles.prereqLabel}>{p.label}</Text>
                    <Text style={[styles.prereqDetail, { color: p.ok ? BrandPalette.emeraldDark : '#087B2E' }]}>
                      {p.detail}
                    </Text>
                  </View>
                ))}
              </View>

              {readiness.warnings.map((w) => (
                <View key={w} style={styles.infoNote}>
                  <Ionicons name="information-circle-outline" size={16} color="#075B25" />
                  <Text style={styles.infoNoteText}>{w}</Text>
                </View>
              ))}
            </View>

            {/* Step E — Verify & Start Production */}
            <SectionTitle title="Step E · Verify & Start Production" />
            {submitError ? (
              <View style={styles.errorBanner} testID="batch-submit-error">
                <Ionicons name="alert-circle" size={19} color="#075B25" />
                <Text style={styles.errorBannerText}>{submitError}</Text>
              </View>
            ) : null}

            <View style={styles.footerBox}>
              <Button
                title={starting ? 'Starting Batch...' : 'Verify & Start Production'}
                fullWidth
                disabled={starting}
                onPress={handleOpenConfirm}
              />
            </View>
          </>
        )}
      </ScrollView>

      {/* Step E Confirmation Modal */}
      <Modal
        visible={confirmModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => { if (!starting) setConfirmModalOpen(false); }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Confirm New Batch</Text>
            <Text style={styles.modalSub}>
              Please check the details below before creating this production batch:
            </Text>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Pickle</Text>
              <Text style={styles.snapVal}>{recipeRecord?.pickleName}</Text>
            </View>
            <View style={styles.snapshotBox}>
              <Text style={styles.snapLabel}>Quantity</Text>
              <Text style={styles.snapVal}>{quantityCheck.value} KG</Text>
            </View>
            <View style={[styles.snapshotBox, { borderBottomWidth: 0 }]}>
              <Text style={styles.snapLabel}>Recipe</Text>
              <Text style={styles.snapVal}>{recipeVersionLabel}</Text>
            </View>
            <View style={styles.modalActions}>
              <Button
                title="Go Back"
                variant="secondary"
                disabled={starting}
                onPress={() => setConfirmModalOpen(false)}
              />
              <Button
                title={starting ? 'Creating...' : 'Confirm & Start'}
                disabled={starting}
                onPress={() => void handleConfirmStartProduction()}
              />
            </View>
          </View>
        </View>
      </Modal>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 12 },
  guideBanner: {
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: BrandPalette.emeraldBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  guideTitle: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.emeraldDeep },
  guideSub: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#F1FBEA',
    borderWidth: 1.2,
    borderColor: '#BFE3B2',
    borderRadius: Radii.lg,
    padding: 13,
  },
  errorBannerText: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, color: '#075B25', lineHeight: 17 },
  card: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pickleSelectedRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  cardSub: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary, lineHeight: 17 },
  label: { fontFamily: Fonts.sansBold, fontSize: 10, color: BrandPalette.emeraldDeep, letterSpacing: 0.6 },
  valText: { fontFamily: Fonts.serif, fontSize: 19, color: BrandPalette.textDark },
  catText: { fontFamily: Fonts.sans, fontSize: 11.5, color: BrandPalette.textSecondary },
  subHeading: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, marginTop: 2 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  pickerBox: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1.5,
    borderColor: BrandPalette.blue,
    borderRadius: Radii.xl,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pickerSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.md,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  pickerSearchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textDark },
  pickerListScroll: { maxHeight: 260 },
  noMatchText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textMuted, textAlign: 'center', padding: 10 },
  pickerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 9,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: BrandPalette.border,
    marginBottom: 5,
  },
  pickerItemActive: {
    backgroundColor: BrandPalette.blueSoft,
    borderWidth: 1,
    borderColor: BrandPalette.blue,
  },
  pickerItemText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.textDark },
  pickerItemTextActive: { color: BrandPalette.emeraldDeep },
  pickerItemSub: { fontFamily: Fonts.sans, fontSize: 10.5, color: BrandPalette.textSecondary },
  pickerFoot: { fontFamily: Fonts.sans, fontSize: 10.5, color: BrandPalette.textMuted, textAlign: 'center', marginTop: 2 },
  prepPickleTitle: { fontFamily: Fonts.serif, fontSize: 18, color: BrandPalette.textDark },
  ingredientPreviewBox: {
    backgroundColor: '#F1FBEA',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    padding: 10,
    gap: 5,
  },
  ingredientPreviewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  ingName: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.textDark, flex: 1 },
  ingQty: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.emeraldDeep },
  prepCardsGrid: { gap: 8, marginTop: 2 },
  prepCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: Radii.lg,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  prepStepBadge: {
    width: 34,
    height: 34,
    borderRadius: Radii.md,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldBorder,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  prepStepNum: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.emeraldDeep },
  prepStepText: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: BrandPalette.textDark, lineHeight: 19 },
  prepStateBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  prepUnavailableText: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: BrandPalette.textSecondary },
  qtyQuestion: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark },
  qtyInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  qtyInput: {
    flex: 1,
    borderWidth: 1.2,
    borderColor: BrandPalette.border,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: '#F1FBEA',
    fontFamily: Fonts.sansBold,
    fontSize: 16,
    color: BrandPalette.textDark,
  },
  qtyInputError: { borderColor: '#087B2E', backgroundColor: '#F1FBEA' },
  unitBox: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: Radii.lg,
    backgroundColor: BrandPalette.emeraldSoft,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldBorder,
  },
  unitText: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.emeraldDeep },
  checkInstruction: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  okText: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.emeraldDeep },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 11,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: BrandPalette.border,
  },
  checkRowActive: { backgroundColor: BrandPalette.emeraldSoft, borderColor: BrandPalette.emerald },
  checkRowWarn: { borderColor: '#087B2E' },
  checkName: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: BrandPalette.textDark, flex: 1 },
  checkNameActive: { color: BrandPalette.emeraldDeep },
  checkMeta: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  errorText: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: '#075B25' },
  reviewTopRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 4 },
  reviewPickleName: { fontFamily: Fonts.serif, fontSize: 17, color: BrandPalette.textDark },
  prereqRow: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingVertical: 2 },
  prereqLabel: { fontFamily: Fonts.sansMedium, fontSize: 12, color: BrandPalette.textDark, flex: 1 },
  prereqDetail: { fontFamily: Fonts.sansBold, fontSize: 11 },
  infoNote: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 7,
    backgroundColor: '#F1FBEA',
    borderRadius: Radii.md,
    padding: 9,
    marginTop: 4,
  },
  infoNoteText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11, color: '#075B25', lineHeight: 15 },
  footerBox: { marginTop: 4 },
  successCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1.5,
    borderColor: BrandPalette.emerald,
    borderRadius: Radii.xl,
    padding: 20,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  successHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  successTitle: { flex: 1, fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.emeraldDeep, lineHeight: 25 },
  successSub: { fontFamily: Fonts.sans, fontSize: 12.5, color: BrandPalette.textSecondary, lineHeight: 18 },
  snapshotBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: BrandPalette.border,
  },
  snapLabel: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  snapVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  nextActionBox: {
    backgroundColor: '#F1FBEA',
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: BrandPalette.emeraldBorder,
    padding: 12,
    gap: 3,
    marginTop: 4,
  },
  nextActionTitle: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.emeraldDeep },
  nextActionText: { fontFamily: Fonts.sans, fontSize: 11.5, color: BrandPalette.textSecondary, lineHeight: 16 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 123, 46, 0.52)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 22,
  },
  modalCard: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: BrandPalette.white,
    borderRadius: Radii.xl,
    padding: 20,
    gap: 10,
    ...Shadows.card,
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 20, color: BrandPalette.textDark },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12.5, color: BrandPalette.textSecondary, lineHeight: 18 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
});
