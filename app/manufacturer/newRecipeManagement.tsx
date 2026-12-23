import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { supabase } from '@/lib/supabase';
import authoritativeRecipes from '@/supabase/recipe_master/newPicklePreparationSteps.json';

interface PickleRecipeItem {
  productId: string;
  name: string;
  steps: string[];
}

const AUTHORITATIVE_RECIPES: PickleRecipeItem[] = (authoritativeRecipes as {
  product_id: string;
  product_name: string;
  steps: string[];
}[]).map((r) => ({
  productId: r.product_id,
  name: r.product_name,
  steps: r.steps,
}));

export default function NewRecipeManagementScreen() {
  const [search, setSearch] = useState('');
  const [recipes, setRecipes] = useState<PickleRecipeItem[]>(AUTHORITATIVE_RECIPES);

  useEffect(() => {
    let active = true;
    const client = supabase;
    if (!client) return;

    (async () => {
      try {
        const { data: sessionData } = await client.auth.getSession();
        if (!active || !sessionData?.session) return;

        const { data, error } = await client
          .from('new_manufacturer_pickle_preparation_steps')
          .select('product_id, product_name, step_number, step_description')
          .order('product_name', { ascending: true })
          .order('step_number', { ascending: true });

        if (!active || error || !data || data.length === 0) return;

        const grouped = new Map<string, { name: string; byStep: Map<number, string> }>();
        for (const row of data) {
          const pid = String(row.product_id ?? '');
          const name = String(row.product_name ?? '');
          const stepNum = Number(row.step_number);
          const desc = String(row.step_description ?? '').trim();
          if (!pid || !name || !Number.isInteger(stepNum) || stepNum < 1 || stepNum > 4 || !desc) continue;
          const entry = grouped.get(pid) ?? { name, byStep: new Map<number, string>() };
          entry.byStep.set(stepNum, desc);
          grouped.set(pid, entry);
        }

        const liveList: PickleRecipeItem[] = [];
        for (const [productId, entry] of grouped.entries()) {
          if (entry.byStep.size === 4) {
            liveList.push({
              productId,
              name: entry.name,
              steps: [1, 2, 3, 4].map((n) => entry.byStep.get(n)!),
            });
          }
        }

        if (liveList.length === 56) {
          liveList.sort((a, b) => a.name.localeCompare(b.name));
          setRecipes(liveList);
        }
      } catch {
        // Keep authoritative bundled recipes when live table is unavailable or unauthorized.
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  const indexedRecipes = useMemo(
    () => recipes.map((item, idx) => ({ ...item, number: idx + 1 })),
    [recipes]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return indexedRecipes;
    return indexedRecipes.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        String(item.number) === q
    );
  }, [indexedRecipes, search]);

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={`Pickle Recipes – ${recipes.length} Products`} showBack />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.searchBox, WebGlassStyle.card(18)]}>
          <FrostedBackdrop intensity={20} />
          <Ionicons name="search" size={18} color={BrandPalette.blue} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search pickle recipe..."
            placeholderTextColor={BrandPalette.textMuted}
            value={search}
            onChangeText={setSearch}
            accessibilityLabel="Search pickle recipe"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel="Clear search">
              <Ionicons name="close-circle" size={18} color={BrandPalette.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.list}>
          {filtered.length === 0 ? (
            <View style={[styles.recipeCard, WebGlassStyle.card(20)]}>
              <Text style={styles.emptyText}>No pickle recipe found for "{search}".</Text>
            </View>
          ) : (
            filtered.map((item) => (
              <View key={item.productId} style={[styles.recipeCard, WebGlassStyle.card(20)]}>
                <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
                <Text style={styles.pickleTitle}>
                  {item.number}. {item.name}
                </Text>
                <View style={styles.stepsList}>
                  {item.steps.map((step, idx) => (
                    <View key={`${item.productId}-step-${idx + 1}`} style={styles.stepRow}>
                      <Text style={styles.stepNum}>{idx + 1}.</Text>
                      <Text style={styles.stepText}>{step}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 110, gap: 12 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    paddingHorizontal: 14,
    paddingVertical: 12,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 14,
    color: BrandPalette.textDark,
  },
  list: { gap: 12 },
  recipeCard: {
    backgroundColor: BrandPalette.white,
    borderWidth: 1,
    borderColor: BrandPalette.border,
    borderRadius: Radii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  pickleTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: BrandPalette.textDark,
  },
  stepsList: { gap: 6 },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  stepNum: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: BrandPalette.emeraldDeep,
    lineHeight: 20,
    minWidth: 18,
  },
  stepText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textSecondary,
    lineHeight: 20,
  },
  emptyText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: BrandPalette.textMuted,
    textAlign: 'center',
    paddingVertical: 8,
  },
});
