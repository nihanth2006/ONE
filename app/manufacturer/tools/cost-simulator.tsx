import React, { useState, useMemo, useRef } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from '@/theme/newThemedReactNative';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { FilterChips } from '@/components/common/FilterChips';
import { useAppStore } from '@/store/useAppStore';
import { formatINR } from '@/utils/format';
import { useTranslation } from '@/lib/i18n';
import { supabase } from '@/lib/supabase';
import { newMfgBackend } from '@/services/newMfgBackendService';

interface CostItem {
  id: string;
  name: string;
  quantity: number;
  unit: 'kg' | 'grams' | 'litres' | 'ml' | 'pieces';
  costPerUnit: number;
  supplier: string;
}

interface ExpenseItem {
  id: string;
  name: string;
  amount: number;
}

const PACKAGE_SIZES = [
  { label: '100g', grams: 100 },
  { label: '250g', grams: 250 },
  { label: '500g', grams: 500 },
  { label: '1kg', grams: 1000 },
];

interface CostProductOption {
  id: string;
  name: string;
  category: string;
  currentPrice: number;
}

interface CostHistoryRow {
  id: string;
  batch_id: string;
  batch_code: string;
  product_name: string;
  produced_kg: number;
  material_cost: number | null;
  material_cost_complete: boolean;
  expense_total: number;
  cogs_total: number | null;
  cogs_per_kg: number | null;
  selling_price_per_kg: number | null;
  gross_margin_pct: number | null;
  created_at: string;
  recipe_revision?: number | null;
  material_lines?: any[];
  expenses?: any[];
}

const QUICK_MARGINS = [10, 20, 25, 30, 35, 40, 45, 50];

export default function CostSimulatorScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const showToast = useAppStore((s) => s.showToast);
  const manufacturerProducts = useAppStore((s) => s.manufacturerProducts);
  const submitLockRef = useRef(false);

  // Real catalog products from Supabase
  const [catalogProducts, setCatalogProducts] = useState<CostProductOption[]>([]);

  // Module 1: Product & Batch Input State
  const [selectedProductId, setSelectedProductId] = useState('');
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState('');
  const [recipeVersion, setRecipeVersion] = useState('');
  const [targetQuantityKgStr, setTargetQuantityKgStr] = useState('80');
  const [packageSizeIndex, setPackageSizeIndex] = useState(2); // 500g default
  const [customPackageGramsStr, setCustomPackageGramsStr] = useState('500');
  const [isCustomSize, setIsCustomSize] = useState(false);
  const [customJarsOverride, setCustomJarsOverride] = useState<string | null>(null);
  const [manufacturingLocation, setManufacturingLocation] = useState('');

  // Module 2: Raw Material Cost Table State
  // No invented material prices: raw-material costs come from real consumed lots (see "Cost a real batch") or manual entry.
  const [ingredients, setIngredients] = useState<CostItem[]>([]);

  // New Ingredient Form State
  const [newIngName, setNewIngName] = useState('');
  const [newIngQty, setNewIngQty] = useState('');
  const [newIngUnit, setNewIngUnit] = useState<CostItem['unit']>('kg');
  const [newIngCost, setNewIngCost] = useState('');
  const [newIngSupplier, setNewIngSupplier] = useState('');
  const [showAddIngredientModal, setShowAddIngredientModal] = useState(false);

  // Module 3: Additional Manufacturing Expenses State
  const [expenses, setExpenses] = useState<ExpenseItem[]>([]);

  const [newExpName, setNewExpName] = useState('');
  const [newExpAmount, setNewExpAmount] = useState('');
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);

  // Module 5: Gross Margin Simulator State
  const [selectedMarginPct, setSelectedMarginPct] = useState<number>(40);

  // Module 6: Price Approval & Confirmation State
  const [showApprovalModal, setShowApprovalModal] = useState(false);
  const [approvalNotes, setApprovalNotes] = useState('');

  // Real batch costing (new_cost_calculate): uses ONLY prices recorded on the lots the batch actually consumed.
  const [costBatches, setCostBatches] = useState<any[]>([]);
  const [costBatchId, setCostBatchId] = useState<string>('');
  const [realSellingPriceKgStr, setRealSellingPriceKgStr] = useState<string>('');
  const [costResult, setCostResult] = useState<any>(null);
  const [costBusy, setCostBusy] = useState(false);

  // Batch Cost History (persisted new_batch_cost_statements)
  const [costHistory, setCostHistory] = useState<CostHistoryRow[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [selectedHistoryRow, setSelectedHistoryRow] = useState<CostHistoryRow | null>(null);

  const loadCostHistory = React.useCallback(async () => {
    if (!supabase) return;
    setHistoryLoading(true);
    try {
      const { data: rows } = await supabase
        .from('new_batch_cost_statements')
        .select('id, batch_id, batch_code, product_name, produced_kg, material_cost, material_cost_complete, expense_total, cogs_total, cogs_per_kg, selling_price_per_kg, gross_margin_pct, created_at, material_lines, expenses')
        .order('created_at', { ascending: false })
        .limit(100);
      const list = (rows ?? []) as CostHistoryRow[];
      const batchIds = Array.from(new Set(list.map((r) => r.batch_id).filter(Boolean)));
      const revByBatch = new Map<string, number>();
      if (batchIds.length > 0) {
        const { data: batches } = await supabase
          .from('new_production_batches')
          .select('id, recipe_id')
          .in('id', batchIds);
        const recipeIds = Array.from(new Set((batches ?? []).map((b: any) => b.recipe_id).filter(Boolean)));
        const revByRecipe = new Map<string, number>();
        if (recipeIds.length > 0) {
          const { data: recs } = await supabase
            .from('new_recipes')
            .select('id, revision')
            .in('id', recipeIds);
          for (const rc of recs ?? []) revByRecipe.set(String(rc.id), Number(rc.revision));
        }
        for (const b of batches ?? []) {
          const rev = revByRecipe.get(String(b.recipe_id));
          if (rev != null) revByBatch.set(String(b.id), rev);
        }
      }
      setCostHistory(list.map((r) => ({ ...r, recipe_revision: revByBatch.get(r.batch_id) ?? null })));
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!supabase) return;
    supabase
      .from('new_production_batches')
      .select('id, batch_code, product_name, produced_kg')
      .not('produced_kg', 'is', null)
      .order('created_at', { ascending: false })
      .then(({ data }) => setCostBatches(data ?? []));
    supabase
      .from('customer_products')
      .select('id, name, category, base_price')
      .eq('is_active', true)
      .order('name')
      .then(({ data }) => {
        const opts: CostProductOption[] = (data ?? []).map((p: any) => ({
          id: String(p.id),
          name: String(p.name),
          category: String(p.category ?? ''),
          currentPrice: Number(p.base_price ?? 0),
        }));
        setCatalogProducts(opts);
        if (opts.length > 0) {
          setSelectedProductId((prev) => prev || opts[0].id);
          setProductName((prev) => prev || opts[0].name);
          setCategory((prev) => prev || opts[0].category);
        }
      });
    void loadCostHistory();
  }, [loadCostHistory]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return costHistory;
    return costHistory.filter(
      (h) =>
        h.batch_code.toLowerCase().includes(q) ||
        h.product_name.toLowerCase().includes(q)
    );
  }, [costHistory, historySearch]);

  const runBatchCost = async (save: boolean) => {
    if (!costBatchId) return showToast('Select a produced batch first.');
    setCostBusy(true);
    try {
      const explicitSp = Number(realSellingPriceKgStr);
      const sp =
        Number.isFinite(explicitSp) && explicitSp > 0
          ? explicitSp
          : recommendedSellingPricePerKg > 0 && ingredients.length + expenses.length > 0
          ? recommendedSellingPricePerKg
          : null;
      const res = await newMfgBackend.costCalculate(
        costBatchId,
        expenses.map((e) => ({ label: e.name, amount: e.amount })),
        sp,
        save
      );
      setCostResult(res);
      if (save) {
        showToast('Cost statement saved to Batch Cost History.');
        await loadCostHistory();
      }
    } catch (e: any) {
      showToast(e?.message || 'Could not calculate batch cost.');
    } finally {
      setCostBusy(false);
    }
  };

  // Calculations
  const targetKg = Math.max(0, Number(targetQuantityKgStr) || 0);
  const packageGrams = isCustomSize
    ? Math.max(1, Number(customPackageGramsStr) || 500)
    : PACKAGE_SIZES[packageSizeIndex].grams;

  const calculatedJars = targetKg > 0 ? Math.floor((targetKg * 1000) / packageGrams) : 1;
  const finishedJars = customJarsOverride !== null ? Math.max(1, Number(customJarsOverride) || calculatedJars) : calculatedJars;

  const totalRawCost = useMemo(
    () => ingredients.reduce((sum, item) => sum + item.quantity * item.costPerUnit, 0),
    [ingredients]
  );

  const totalExpenseCost = useMemo(
    () => expenses.reduce((sum, item) => sum + item.amount, 0),
    [expenses]
  );

  const totalProductionCost = totalRawCost + totalExpenseCost;
  const costPerKg = targetKg > 0 ? totalProductionCost / targetKg : 0;
  const costPerJar = finishedJars > 0 ? totalProductionCost / finishedJars : 0;

  // Gross Margin Formula: Selling Price = Unit Cost / (1 - Gross Margin %)
  const marginDecimal = Math.min(0.95, Math.max(0.01, selectedMarginPct / 100));
  const recommendedSellingPricePerJar = costPerJar / (1 - marginDecimal);
  const recommendedSellingPricePerKg = packageGrams > 0 ? recommendedSellingPricePerJar * (1000 / packageGrams) : costPerKg / (1 - marginDecimal);

  const totalExpectedRevenue = finishedJars * recommendedSellingPricePerJar;
  const totalExpectedGrossProfit = totalExpectedRevenue - totalProductionCost;
  const projectedGrossMarginPct = totalExpectedRevenue > 0 ? (totalExpectedGrossProfit / totalExpectedRevenue) * 100 : 0;

  const currentProductPrice = useMemo(() => {
    const found = catalogProducts.find((p) => p.id === selectedProductId);
    const mfgFound = manufacturerProducts.find((p) => p.id === selectedProductId);
    return mfgFound?.sellingPrice ?? found?.currentPrice ?? 0;
  }, [selectedProductId, catalogProducts, manufacturerProducts]);

  const priceDiff = recommendedSellingPricePerJar - currentProductPrice;
  const priceChangePct = currentProductPrice > 0 ? (priceDiff / currentProductPrice) * 100 : 0;

  // Handlers for adding ingredients
  const handleAddIngredient = () => {
    if (!newIngName.trim() || !newIngQty || !newIngCost) {
      showToast('Please enter ingredient name, quantity and unit cost.');
      return;
    }
    const newItem: CostItem = {
      id: `ing-${Date.now()}`,
      name: newIngName.trim(),
      quantity: Number(newIngQty) || 0,
      unit: newIngUnit,
      costPerUnit: Number(newIngCost) || 0,
      supplier: newIngSupplier.trim() || 'Direct Supplier',
    };
    setIngredients([...ingredients, newItem]);
    setNewIngName('');
    setNewIngQty('');
    setNewIngCost('');
    setNewIngSupplier('');
    setShowAddIngredientModal(false);
    showToast('Ingredient added to cost simulation');
  };

  const handleRemoveIngredient = (id: string) => {
    setIngredients(ingredients.filter((i) => i.id !== id));
  };

  // Handlers for adding expenses
  const handleAddExpense = () => {
    if (!newExpName.trim() || !newExpAmount) {
      showToast('Please enter expense name and amount.');
      return;
    }
    const newExp: ExpenseItem = {
      id: `exp-${Date.now()}`,
      name: newExpName.trim(),
      amount: Number(newExpAmount) || 0,
    };
    setExpenses([...expenses, newExp]);
    setNewExpName('');
    setNewExpAmount('');
    setShowAddExpenseModal(false);
    showToast('Manufacturing expense added');
  };

  const handleRemoveExpense = (id: string) => {
    setExpenses(expenses.filter((e) => e.id !== id));
  };

  // Handle Product Selection change
  const handleSelectProduct = (id: string) => {
    setSelectedProductId(id);
    const found = catalogProducts.find((p) => p.id === id);
    if (found) {
      setProductName(found.name);
      setCategory(found.category);
    }
  };

  const handleOpenApprovalModal = () => {
    if (submitLockRef.current) return;
    setShowApprovalModal(true);
  };

  // Batches start ONLY from Recipe Verification so raw material is consumed atomically via FIFO lots.
  const handleConfirmAndGenerateBatch = () => {
    setShowApprovalModal(false);
    showToast('Open Recipe Verification to start a production batch from FIFO stock.');
    router.push('/manufacturer/newStartProduction' as any);
  };



  return (
    <BurgundyCanvas>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <TopBar title={t('manufacturer.screens.costSimulator')} showBack avatarText="SL" />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <SectionTitle title="Cost a real batch" />
          <View style={{ gap: 8, marginBottom: 12 }}>
            {costBatches.length === 0 ? (
              <Text style={{ color: Burgundy.creamMuted, fontSize: 12 }}>No produced batches yet. Record production output first.</Text>
            ) : (
              costBatches.map((b) => (
                <Pressable key={b.id} onPress={() => setCostBatchId(b.id)}>
                  <Text style={{ color: costBatchId === b.id ? '#087B2E' : Burgundy.cream, fontSize: 13 }}>
                    {costBatchId === b.id ? '● ' : '○ '}{b.batch_code} · {b.product_name} · {Number(b.produced_kg)} kg
                  </Text>
                </Pressable>
              ))
            )}
            <Text style={{ color: Burgundy.creamMuted, fontSize: 11 }}>
              Expenses below are added to the material cost taken from the lots this batch actually consumed. Enter an optional selling price/kg to compute gross margin %.
            </Text>
            <TextInput
              value={realSellingPriceKgStr}
              onChangeText={setRealSellingPriceKgStr}
              keyboardType="decimal-pad"
              placeholder="Optional selling price (₹/kg)"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}><Button title={costBusy ? 'Calculating…' : 'Calculate'} compact disabled={costBusy} onPress={() => runBatchCost(false)} /></View>
              <View style={{ flex: 1 }}><Button title="Save statement" compact variant="secondary" disabled={costBusy || !costResult?.materialCostComplete} onPress={() => runBatchCost(true)} /></View>
            </View>
            {costResult && (
              <View style={{ gap: 2 }}>
                {costResult.warning ? <Text style={{ color: '#075B25', fontSize: 12 }}>{costResult.warning}</Text> : null}
                <Text style={{ color: Burgundy.cream, fontSize: 12 }}>
                  Material {costResult.materialCost != null ? formatINR(Number(costResult.materialCost)) : 'n/a'} · Expenses {formatINR(Number(costResult.expenseTotal))}
                </Text>
                {costResult.cogsTotal != null && (
                  <Text style={{ color: Burgundy.cream, fontSize: 12 }}>
                    COGS {formatINR(Number(costResult.cogsTotal))} ({formatINR(Number(costResult.cogsPerKg))}/kg)
                    {costResult.grossMarginPct != null ? ` · Gross margin ${Number(costResult.grossMarginPct).toFixed(2)}%` : ''}
                  </Text>
                )}
                {costResult.cogsTotal != null && (
                  <Button
                    testID="cost-publish-price-btn"
                    title="Set & publish the selling price"
                    variant="turmeric"
                    fullWidth
                    onPress={() => router.push('/manufacturer/newPricePublish' as any)}
                    style={{ marginTop: 8 }}
                  />
                )}
              </View>
            )}
          </View>

          {/* BATCH COST HISTORY (Supabase new_batch_cost_statements) */}
          <View style={styles.card}>
            <FrostedBackdrop />
            <View style={styles.cardHeaderRow}>
              <SectionTitle title={`Batch Cost History (${costHistory.length})`} />
              <Button title="Refresh" compact variant="secondary" disabled={historyLoading} onPress={() => void loadCostHistory()} />
            </View>
            <TextInput
              value={historySearch}
              onChangeText={setHistorySearch}
              placeholder="Search by batch code or pickle name..."
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />
            {historyLoading ? (
              <Text style={styles.itemSub}>Loading saved cost statements…</Text>
            ) : filteredHistory.length === 0 ? (
              <Text style={styles.itemSub}>
                {costHistory.length === 0
                  ? 'No saved batch cost statements yet. Select a produced batch above and tap "Save statement".'
                  : 'No cost statements match your search.'}
              </Text>
            ) : (
              filteredHistory.map((h) => (
                <Pressable key={h.id} onPress={() => setSelectedHistoryRow(h)} style={styles.itemRow}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.itemName}>
                      {h.batch_code} · {h.product_name}
                    </Text>
                    <Text style={styles.itemSub}>
                      {Number(h.produced_kg)} kg
                      {h.recipe_revision != null ? ` · Recipe v${h.recipe_revision}` : ''}
                      {` · ${String(h.created_at).slice(0, 10)}`}
                    </Text>
                    <Text style={styles.itemSub}>
                      Mat {h.material_cost != null ? formatINR(Number(h.material_cost)) : 'n/a'} · Exp {formatINR(Number(h.expense_total))}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 2 }}>
                    <Text style={styles.itemVal}>
                      {h.cogs_total != null ? formatINR(Number(h.cogs_total)) : 'Incomplete'}
                    </Text>
                    <Text style={styles.itemSub}>
                      {h.cogs_per_kg != null ? `${formatINR(Number(h.cogs_per_kg))}/kg` : ''}
                      {h.gross_margin_pct != null ? ` · ${Number(h.gross_margin_pct).toFixed(1)}%` : ''}
                    </Text>
                  </View>
                </Pressable>
              ))
            )}
          </View>
          
          {/* HERO SUMMARY */}
          <View style={styles.heroCard}>
            <FrostedBackdrop variant="elevated" intensity={30} />
            <Text style={styles.heroKicker}>{t('manufacturer.tools.costSimTitle')}</Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroMetric}>
                <Text style={styles.heroVal}>{formatINR(totalProductionCost)}</Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.totalBatchCost')}</Text>
              </View>
              <View style={styles.heroMetric}>
                <Text style={styles.heroVal}>{formatINR(costPerJar)}</Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.costPerJar')} ({packageGrams}g)</Text>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroGrid}>
              <View style={styles.heroMetric}>
                <Text style={[styles.heroVal, { color: Burgundy.goldLight }]}>
                  {formatINR(recommendedSellingPricePerJar)}
                </Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.sellingPrice')} ({selectedMarginPct}%)</Text>
              </View>
              <View style={styles.heroMetric}>
                <Text style={[styles.heroVal, { color: Burgundy.goldLight }]}>
                  {formatINR(totalExpectedGrossProfit)}
                </Text>
                <Text style={styles.heroLbl}>{t('manufacturer.tools.grossMargin')}</Text>
              </View>
            </View>
          </View>

        {/* MODULE 1: PRODUCT & BATCH INPUT */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <SectionTitle title={t('manufacturer.tools.selectRecipe')} />
          
          <Text style={styles.label}>{t('manufacturer.createBatch.selectPickleProduct')}</Text>
          {catalogProducts.length === 0 ? (
            <Text style={styles.itemSub}>No active catalog products loaded from Supabase yet.</Text>
          ) : (
            <FilterChips
              options={catalogProducts.slice(0, 12).map((p) => p.name)}
              selected={productName}
              getLabel={(name) => name}
              onSelect={(name) => {
                const p = catalogProducts.find((item) => item.name === name);
                if (p) handleSelectProduct(p.id);
              }}
            />
          )}

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('manufacturer.createBatch.reviewSectionRecipe')}</Text>
              <TextInput value={recipeVersion} onChangeText={setRecipeVersion} style={styles.input} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{t('manufacturer.tools.targetKg')}</Text>
              <TextInput
                value={targetQuantityKgStr}
                onChangeText={setTargetQuantityKgStr}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
          </View>

          <Text style={styles.label}>{t('manufacturer.tools.jarSize')}</Text>
          <View style={styles.unitRow}>
            {PACKAGE_SIZES.map((sz, idx) => {
              const active = !isCustomSize && packageSizeIndex === idx;
              return (
                <Pressable
                  key={sz.label}
                  onPress={() => {
                    setIsCustomSize(false);
                    setPackageSizeIndex(idx);
                    setCustomJarsOverride(null);
                  }}
                  style={[styles.unitBtn, active && styles.unitBtnActive]}
                >
                  <Text style={[styles.unitText, active && styles.unitTextActive]}>{sz.label}</Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.row2}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Expected Finished Jars</Text>
              <TextInput
                value={customJarsOverride !== null ? customJarsOverride : String(finishedJars)}
                onChangeText={setCustomJarsOverride}
                keyboardType="numeric"
                style={styles.input}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Manufacturing Location</Text>
              <TextInput value={manufacturingLocation} onChangeText={setManufacturingLocation} style={styles.input} />
            </View>
          </View>
        </View>

        {/* MODULE 2: RAW MATERIAL COST TABLE */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHeaderRow}>
            <SectionTitle title={`${t('manufacturer.createBatch.reviewSectionLots', { count: ingredients.length })} (${formatINR(totalRawCost)})`} />
            <Button
              title={t('actions.add')}
              compact
              variant="secondary"
              onPress={() => setShowAddIngredientModal(true)}
            />
          </View>

          {ingredients.map((item) => {
            const lineTotal = item.quantity * item.costPerUnit;
            return (
              <View key={item.id} style={styles.itemRow}>
                <View style={{ flex: 2 }}>
                  <Text style={styles.itemName}>{item.name}</Text>
                  <Text style={styles.itemSub}>{item.supplier} · {item.quantity} {item.unit}</Text>
                </View>
                <View style={{ flex: 1, alignItems: 'flex-end' }}>
                  <Text style={styles.itemVal}>{formatINR(lineTotal)}</Text>
                  <Text style={styles.itemSub}>₹{item.costPerUnit}/{item.unit}</Text>
                </View>
                <Pressable onPress={() => handleRemoveIngredient(item.id)} style={styles.deleteBtn}>
                  <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
                </Pressable>
              </View>
            );
          })}
        </View>

        {/* MODULE 3: ADDITIONAL MANUFACTURING EXPENSES */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <View style={styles.cardHeaderRow}>
            <SectionTitle title={`Additional Expenses (${formatINR(totalExpenseCost)})`} />
            <Button
              title={t('actions.add')}
              compact
              variant="secondary"
              onPress={() => setShowAddExpenseModal(true)}
            />
          </View>

          {expenses.map((exp) => (
            <View key={exp.id} style={styles.itemRow}>
              <Text style={[styles.itemName, { flex: 2 }]}>{exp.name}</Text>
              <Text style={[styles.itemVal, { flex: 1, textAlign: 'right' }]}>{formatINR(exp.amount)}</Text>
              <Pressable onPress={() => handleRemoveExpense(exp.id)} style={styles.deleteBtn}>
                <Ionicons name="trash-outline" size={16} color={Burgundy.redText} />
              </Pressable>
            </View>
          ))}
        </View>

        {/* MODULE 4 & 5: GROSS MARGIN SIMULATOR & SCENARIOS */}
        <View style={styles.card}>
          <FrostedBackdrop />
          <SectionTitle title={t('manufacturer.tools.grossMargin')} />
          
          <Text style={styles.label}>{t('manufacturer.tools.grossMargin')} %</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {QUICK_MARGINS.map((m) => {
              const active = selectedMarginPct === m;
              return (
                <Pressable
                  key={m}
                  onPress={() => {
                    setSelectedMarginPct(m);
                  }}
                  style={[styles.marginChip, active && styles.marginChipActive]}
                >
                  <Text style={[styles.marginChipText, active && styles.marginChipTextActive]}>{m}%</Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={styles.summaryBox}>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.totalBatchCost')}</Text>
              <Text style={styles.sumVal}>{formatINR(totalProductionCost)}</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.costPerJar')} (kg)</Text>
              <Text style={styles.sumVal}>{formatINR(costPerKg)} / kg</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.costPerJar')} ({packageGrams}g)</Text>
              <Text style={styles.sumVal}>{formatINR(costPerJar)}</Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.sellingPrice')}</Text>
              <Text style={[styles.sumVal, { color: Burgundy.goldLight }]}>
                {formatINR(recommendedSellingPricePerJar)}
              </Text>
            </View>
            <View style={styles.summaryLine}>
              <Text style={styles.sumLbl}>{t('manufacturer.tools.grossMargin')}</Text>
              <Text style={styles.sumVal}>{formatINR(totalExpectedGrossProfit)}</Text>
            </View>
          </View>

          {/* Scenario Comparison (30%, 40%, 50%) */}
          <Text style={[styles.label, { marginTop: 12 }]}>Side-by-Side Margin Scenarios</Text>
          <View style={styles.scenarioGrid}>
            {[30, 40, 50].map((scenMargin) => {
              const scenDec = scenMargin / 100;
              const scenPrice = costPerJar / (1 - scenDec);
              const scenProfit = finishedJars * scenPrice - totalProductionCost;
              return (
                <Pressable
                  key={scenMargin}
                  onPress={() => setSelectedMarginPct(scenMargin)}
                  style={[styles.scenarioCard, selectedMarginPct === scenMargin && styles.scenarioCardActive]}
                >
                  <Text style={styles.scenTitle}>{scenMargin}% Margin</Text>
                  <Text style={styles.scenPrice}>{formatINR(scenPrice)}</Text>
                  <Text style={styles.scenSub}>Profit: {formatINR(scenProfit)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* MODULE 6 & 7: PRICE SIMULATION & BATCH GENERATION BUTTON */}
        <View style={styles.actionCard}>
          <FrostedBackdrop variant="elevated" intensity={26} />
          <View style={{ gap: 4 }}>
            <Text style={styles.actTitle}>Approve selling price</Text>
            <Text style={styles.actSub}>
              {formatINR(currentProductPrice)} → {formatINR(recommendedSellingPricePerJar)} ({priceChangePct >= 0 ? '+' : ''}{priceChangePct.toFixed(1)}%)
            </Text>
          </View>
          <Button
            title="Start Batch in Recipe Verification →"
            variant="turmeric"
            fullWidth
            onPress={handleOpenApprovalModal}
            style={{ marginTop: 12 }}
          />
        </View>
      </ScrollView>

      {/* ADD INGREDIENT MODAL */}
      <Modal visible={showAddIngredientModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowAddIngredientModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>Add Raw Material Ingredient</Text>
            
            <Text style={styles.label}>Ingredient Name</Text>
            <TextInput
              value={newIngName}
              onChangeText={setNewIngName}
              placeholder="e.g. Turmeric Powder"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <View style={styles.row2}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Quantity</Text>
                <TextInput
                  value={newIngQty}
                  onChangeText={setNewIngQty}
                  keyboardType="numeric"
                  placeholder="10"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Unit Rate (₹)</Text>
                <TextInput
                  value={newIngCost}
                  onChangeText={setNewIngCost}
                  keyboardType="numeric"
                  placeholder="150"
                  placeholderTextColor={Burgundy.creamMuted}
                  style={styles.input}
                />
              </View>
            </View>

            <Text style={styles.label}>Supplier / FPO Source</Text>
            <TextInput
              value={newIngSupplier}
              onChangeText={setNewIngSupplier}
              placeholder="e.g. Rythu Seva FPO"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Button title={t('actions.add')} fullWidth onPress={handleAddIngredient} style={{ marginTop: 10 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* ADD EXPENSE MODAL */}
      <Modal visible={showAddExpenseModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowAddExpenseModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>{t('actions.add')}</Text>
            
            <Text style={styles.label}>{t('manufacturer.notebookOcr.product')}</Text>
            <TextInput
              value={newExpName}
              onChangeText={setNewExpName}
              placeholder="..."
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Text style={styles.label}>{t('manufacturer.notebookOcr.totalAmount')}</Text>
            <TextInput
              value={newExpAmount}
              onChangeText={setNewExpAmount}
              keyboardType="numeric"
              placeholder="1200"
              placeholderTextColor={Burgundy.creamMuted}
              style={styles.input}
            />

            <Button title={t('actions.add')} fullWidth onPress={handleAddExpense} style={{ marginTop: 10 }} />
          </Pressable>
        </Pressable>
      </Modal>

      {/* APPROVAL & BATCH GENERATION MODAL */}
      <Modal visible={showApprovalModal} transparent animationType="slide">
        <Pressable style={styles.backdrop} onPress={() => setShowApprovalModal(false)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>Approve selling price</Text>
            <Text style={styles.modalSub}>{t('manufacturer.tools.costSimSub')}</Text>

            <View style={styles.approvalInfoBox}>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.notebookOcr.product')}:</Text>
                <Text style={styles.appVal}>{productName}</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.targetKg')}:</Text>
                <Text style={styles.appVal}>{targetKg} kg ({finishedJars})</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.totalBatchCost')}:</Text>
                <Text style={styles.appVal}>{formatINR(totalProductionCost)} ({formatINR(costPerJar)})</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.grossMargin')}:</Text>
                <Text style={styles.appVal}>{selectedMarginPct}%</Text>
              </View>
              <View style={styles.approvalLine}>
                <Text style={styles.appLbl}>{t('manufacturer.tools.sellingPrice')}:</Text>
                <Text style={[styles.appVal, { color: Burgundy.goldLight, fontFamily: Fonts.sansBold }]}>{formatINR(recommendedSellingPricePerJar)}</Text>
              </View>
            </View>

            <Text style={styles.label}>{t('manufacturer.createBatch.notesLabel')}</Text>
            <TextInput
              value={approvalNotes}
              onChangeText={setApprovalNotes}
              placeholder="..."
              placeholderTextColor={Burgundy.creamMuted}
              multiline
              style={[styles.input, { height: 72, textAlignVertical: 'top', paddingTop: 10 }]}
            />

            <Button
              title="Open Recipe Verification"
              fullWidth
              onPress={handleConfirmAndGenerateBatch}
              style={{ marginTop: 12 }}
            />
          </Pressable>
        </Pressable>
      </Modal>

      {/* COST HISTORY DETAIL MODAL */}
      <Modal visible={Boolean(selectedHistoryRow)} transparent animationType="slide" onRequestClose={() => setSelectedHistoryRow(null)}>
        <Pressable style={styles.backdrop} onPress={() => setSelectedHistoryRow(null)}>
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <FrostedBackdrop variant="elevated" intensity={38} />
            <Text style={styles.modalTitle}>Cost Statement Detail</Text>
            {selectedHistoryRow ? (
              <View style={styles.approvalInfoBox}>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Batch Code:</Text>
                  <Text style={styles.appVal}>{selectedHistoryRow.batch_code}</Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Product:</Text>
                  <Text style={styles.appVal}>{selectedHistoryRow.product_name}</Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Produced Quantity:</Text>
                  <Text style={styles.appVal}>{Number(selectedHistoryRow.produced_kg)} kg</Text>
                </View>
                {selectedHistoryRow.recipe_revision != null ? (
                  <View style={styles.approvalLine}>
                    <Text style={styles.appLbl}>Recipe Version:</Text>
                    <Text style={styles.appVal}>v{selectedHistoryRow.recipe_revision}</Text>
                  </View>
                ) : null}
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Material Cost:</Text>
                  <Text style={styles.appVal}>
                    {selectedHistoryRow.material_cost != null ? formatINR(Number(selectedHistoryRow.material_cost)) : 'Incomplete'}
                  </Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Additional Expenses:</Text>
                  <Text style={styles.appVal}>{formatINR(Number(selectedHistoryRow.expense_total))}</Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Total COGS:</Text>
                  <Text style={styles.appVal}>
                    {selectedHistoryRow.cogs_total != null ? formatINR(Number(selectedHistoryRow.cogs_total)) : 'n/a'}
                  </Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Cost / kg:</Text>
                  <Text style={styles.appVal}>
                    {selectedHistoryRow.cogs_per_kg != null ? `${formatINR(Number(selectedHistoryRow.cogs_per_kg))}/kg` : 'n/a'}
                  </Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Selling Price / kg:</Text>
                  <Text style={styles.appVal}>
                    {selectedHistoryRow.selling_price_per_kg != null
                      ? `${formatINR(Number(selectedHistoryRow.selling_price_per_kg))}/kg`
                      : 'Not set'}
                  </Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Gross Margin:</Text>
                  <Text style={styles.appVal}>
                    {selectedHistoryRow.gross_margin_pct != null
                      ? `${Number(selectedHistoryRow.gross_margin_pct).toFixed(2)}%`
                      : 'n/a'}
                  </Text>
                </View>
                <View style={styles.approvalLine}>
                  <Text style={styles.appLbl}>Saved On:</Text>
                  <Text style={styles.appVal}>{String(selectedHistoryRow.created_at).slice(0, 10)}</Text>
                </View>
              </View>
            ) : null}
            <Button title="Close" fullWidth variant="secondary" onPress={() => setSelectedHistoryRow(null)} />
          </Pressable>
        </Pressable>
      </Modal>
      </KeyboardAvoidingView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingBottom: 40,
  },
  heroCard: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 18,
    gap: 10,
    ...WebGlassStyle.elevated(24),
  },
  heroKicker: { fontFamily: Fonts.sansBold, fontSize: 9, letterSpacing: 1, color: Burgundy.goldLight },
  heroGrid: { flexDirection: 'row', gap: 14 },
  heroMetric: { flex: 1, gap: 2 },
  heroVal: { fontFamily: Fonts.serif, fontSize: 24, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  heroLbl: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamSoft, lineHeight: 15 },
  heroDivider: { height: 1, backgroundColor: Burgundy.glassBorder, marginVertical: 2 },
  card: {
    marginTop: 14,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glass,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.lg,
    padding: 16,
    gap: 10,
    ...WebGlassStyle.card(20),
  },
  cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  row2: { flexDirection: 'row', gap: 10 },
  label: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.creamSoft, marginTop: 4, marginBottom: 2 },
  input: {
    height: 42,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    paddingHorizontal: 12,
    backgroundColor: Burgundy.glassInput,
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    color: Burgundy.cream,
    ...WebGlassStyle.input(14),
  },
  unitRow: { flexDirection: 'row', gap: 8 },
  unitBtn: {
    flex: 1,
    height: 38,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Burgundy.glassDark,
  },
  unitBtnActive: { backgroundColor: '#087B2E', borderColor: '#075B25' },
  unitText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  unitTextActive: { color: '#FFFFFF' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    gap: 10,
  },
  itemName: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream },
  itemSub: { fontFamily: Fonts.sans, fontSize: 11, color: Burgundy.creamMuted },
  itemVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.goldLight, fontVariant: ['tabular-nums'] },
  deleteBtn: { padding: 4 },
  chipsRow: { gap: 8, paddingVertical: 4 },
  marginChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    backgroundColor: Burgundy.glassDark,
  },
  marginChipActive: { backgroundColor: '#087B2E', borderColor: '#075B25' },
  marginChipText: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.creamSoft },
  marginChipTextActive: { color: '#FFFFFF' },
  summaryBox: {
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorderStrong,
    borderRadius: Radii.md,
    padding: 12,
    gap: 8,
    marginTop: 10,
  },
  summaryLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sumLbl: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamSoft },
  sumVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  scenarioGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  scenarioCard: {
    flex: 1,
    backgroundColor: Burgundy.glassDark,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
    borderRadius: Radii.md,
    padding: 10,
    alignItems: 'center',
    gap: 3,
  },
  scenarioCardActive: { borderColor: Burgundy.gold, backgroundColor: Burgundy.glassElevated, borderWidth: 1.5 },
  scenTitle: { fontFamily: Fonts.sansBold, fontSize: 11, color: Burgundy.goldLight },
  scenPrice: { fontFamily: Fonts.serif, fontSize: 15, color: Burgundy.cream, fontVariant: ['tabular-nums'] },
  scenSub: { fontFamily: Fonts.sans, fontSize: 10, color: Burgundy.creamMuted },
  actionCard: {
    marginTop: 16,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: Burgundy.glassElevated,
    borderWidth: 1.5,
    borderColor: Burgundy.glassBorderBright,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 6,
    ...WebGlassStyle.elevated(24),
  },
  actTitle: { fontFamily: Fonts.serif, fontSize: 18, color: Burgundy.cream },
  actSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamSoft },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(8, 123, 46, 0.52)',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheet: {
    width: '100%',
    maxWidth: 460,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: '#F1FBEA',
    borderTopWidth: 1.5,
    borderColor: '#D5EBCB',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    gap: 12,
    maxHeight: '90%',
    ...WebGlassStyle.elevated(28),
  },
  modalTitle: { fontFamily: Fonts.serif, fontSize: 20, color: Burgundy.cream },
  modalSub: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted, lineHeight: 16 },
  approvalInfoBox: {
    backgroundColor: Burgundy.glassDark,
    borderRadius: Radii.md,
    padding: 12,
    gap: 6,
    borderWidth: 1,
    borderColor: Burgundy.glassBorder,
  },
  approvalLine: { flexDirection: 'row', justifyContent: 'space-between' },
  appLbl: { fontFamily: Fonts.sansMedium, fontSize: 12, color: Burgundy.creamMuted },
  appVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: Burgundy.cream },
});
