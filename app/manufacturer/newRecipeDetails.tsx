import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Burgundy, Fonts, Radii, Shadows, WebGlassStyle } from '@/constants/theme';
import { BrandPalette } from '@/constants/newTheme';
import { BurgundyCanvas } from '@/components/common/BurgundyCanvas';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { SectionTitle } from '@/components/common/SectionTitle';
import { Button } from '@/components/common/Button';
import { useNewRecipes } from '@/services/newRecipeBackendService';

export default function NewRecipeDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const productId = typeof params.productId === 'string' ? params.productId : '';

  const { getByProductId, loading: recipesLoading } = useNewRecipes();
  const recipeRecord = productId ? getByProductId(productId) : null;
  const [selectedIdx, setSelectedIdx] = useState(0);
  const versions = recipeRecord?.versions ?? [];
  const safeIdx = selectedIdx >= 0 && selectedIdx < versions.length ? selectedIdx : 0;
  const currentVer = versions[safeIdx];

  if (!productId || !recipeRecord || !currentVer) {
    return (
      <BurgundyCanvas style={styles.root}>
        <TopBar title="Recipe Details" showBack />
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>
            {!productId
              ? 'No pickle product was specified. Select a product from the Recipe Library.'
              : recipesLoading
              ? 'Loading recipe…'
              : 'No recipe has been entered for this product yet. Enter one and submit it for approval.'}
          </Text>
          {!recipesLoading && productId ? (
            <Button title="Create recipe" onPress={() => router.push(`/manufacturer/newRecipeForm?productId=${productId}` as any)} />
          ) : null}
          <Button title="Back to library" variant="secondary" onPress={() => router.back()} />
        </View>
      </BurgundyCanvas>
    );
  }

  const tone =
    currentVer.status === 'Approved' || currentVer.status === 'Active'
      ? 'green'
      : currentVer.status === 'Pending Approval'
      ? 'amber'
      : currentVer.status === 'Rejected'
      ? 'red'
      : 'grey';

  const shelfDays = currentVer.preservationRequirements.shelfLifeDays;
  const matDays = currentVer.preservationRequirements.durationDays;

  return (
    <BurgundyCanvas style={styles.root}>
      <TopBar title={recipeRecord.pickleName} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        {/* Header Overview Card */}
        <View style={[styles.card, WebGlassStyle.elevated(24)]}>
          <FrostedBackdrop intensity={28} variant="elevated" highlightOpacity={0.24} />
          <View style={styles.rowBetween}>
            <Text style={styles.recipeId}>
              {currentVer.recipeId ? `REC-${currentVer.recipeId.slice(0, 8).toUpperCase()}` : recipeRecord.recipeId}
            </Text>
            <StatusBadge label={currentVer.status} tone={tone} />
          </View>
          <Text style={styles.recipeTitle}>{currentVer.recipeName}</Text>
          <Text style={styles.subText}>{recipeRecord.pickleName} · Category: {recipeRecord.category || 'Uncategorized'}</Text>

          {versions.length > 1 ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
              {versions.map((v, idx) => (
                <Pressable
                  key={v.recipeId ?? `${v.versionNumber}-${idx}`}
                  onPress={() => setSelectedIdx(idx)}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: Radii.pill,
                    borderWidth: 1,
                    borderColor: idx === safeIdx ? BrandPalette.blue : BrandPalette.border,
                    backgroundColor: idx === safeIdx ? BrandPalette.blueSoft : '#F1FBEA',
                  }}
                >
                  <Text
                    style={{
                      fontFamily: Fonts.sansBold,
                      fontSize: 11,
                      color: idx === safeIdx ? BrandPalette.blue : BrandPalette.textSecondary,
                    }}
                  >
                    Rev {v.versionNumber} · {v.status}
                  </Text>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.divider} />

          <View style={styles.metaGrid}>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Revision</Text>
              <Text style={styles.metaVal}>v{currentVer.versionNumber}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Created</Text>
              <Text style={styles.metaVal}>{currentVer.createdDate || '—'}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Maturation</Text>
              <Text style={styles.metaVal}>{matDays != null ? `${matDays} d` : 'Pending'}</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaLabel}>Shelf Life</Text>
              <Text style={styles.metaVal}>{shelfDays != null ? `${shelfDays} d` : 'Pending'}</Text>
            </View>
          </View>

          <View style={styles.actionRow}>
            <View style={{ flex: 1, gap: 8 }}>
              <Button
                title="Edit recipe"
                variant="secondary"
                onPress={() => router.push(`/manufacturer/newRecipeForm?productId=${productId}` as any)}
              />
              <Button
                title="Verify Recipe for Batch"
                onPress={() =>
                  router.push(
                    `/manufacturer/newBatchRecipeVerification?productId=${productId}` as any
                  )
                }
              />
            </View>
          </View>
        </View>

        {/* Structured Ingredient Table */}
        <SectionTitle title={`Ingredients per 1 kg (${currentVer.ingredients.length})`} />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          {currentVer.ingredients.length === 0 ? (
            <Text style={styles.stepText}>No ingredients have been recorded for this recipe version yet.</Text>
          ) : (
            currentVer.ingredients.map((ing, idx) => (
              <View key={ing.id} style={[styles.ingRow, idx > 0 && styles.ingBorder]}>
                <View style={styles.ingTop}>
                  <Text style={styles.ingName}>{ing.name}</Text>
                  <Text style={styles.ingQty}>
                    {ing.quantity} {ing.unit} / kg
                  </Text>
                </View>
                <View style={styles.badgeRow}>
                  <StatusBadge label={ing.category} tone="grey" />
                  {ing.oilType ? <StatusBadge label={ing.oilType} tone="amber" /> : null}
                  {ing.qualityGrade ? <StatusBadge label={ing.qualityGrade} tone="green" /> : null}
                  {ing.mandatory ? <StatusBadge label="Mandatory" tone="red" /> : null}
                </View>
                {ing.specification ? <Text style={styles.specText}>Spec: {ing.specification}</Text> : null}
                {ing.allergenInfo ? <Text style={styles.allergenText}>Allergen: {ing.allergenInfo}</Text> : null}
              </View>
            ))
          )}
        </View>

        {/* Preparation Instructions */}
        <SectionTitle title="Preparation & Preservation Steps" />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          {currentVer.preparationInstructions.length === 0 ? (
            <Text style={styles.stepText}>No preparation instructions recorded for this recipe version yet.</Text>
          ) : (
            currentVer.preparationInstructions.map((step, idx) => (
              <Text key={idx} style={styles.stepText}>{step}</Text>
            ))
          )}
        </View>

        {/* Preservation Requirements */}
        <SectionTitle title="Preservation & Shelf-Life" />
        <View style={[styles.card, WebGlassStyle.card(20)]}>
          <FrostedBackdrop intensity={22} variant="default" highlightOpacity={0.2} />
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Preservation Method:</Text>
            <Text style={styles.presVal}>{currentVer.preservationRequirements.method || 'Not specified in recipe'}</Text>
          </View>
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Maturation Duration:</Text>
            <Text style={styles.presVal}>{matDays != null ? `${matDays} days` : 'Pending validation'}</Text>
          </View>
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Storage Conditions:</Text>
            <Text style={styles.presVal}>{currentVer.preservationRequirements.storageConditions || 'Not specified in recipe'}</Text>
          </View>
          <View style={styles.presRow}>
            <Text style={styles.presLabel}>Certified Shelf-Life:</Text>
            <Text style={styles.presVal}>
              {shelfDays != null
                ? `${shelfDays} days (~${currentVer.preservationRequirements.shelfLifeMonths} months)`
                : 'Pending validation'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </BurgundyCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 116, gap: 14 },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  errorText: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark, marginBottom: 12 },
  card: {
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
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  recipeId: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.emeraldDeep },
  recipeTitle: { fontFamily: Fonts.serif, fontSize: 22, color: BrandPalette.textDark, marginTop: 2 },
  subText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  divider: { height: 1, backgroundColor: BrandPalette.border, marginVertical: 4 },
  metaGrid: { flexDirection: 'row', justifyContent: 'space-between', marginVertical: 4 },
  metaItem: { alignItems: 'center', gap: 2 },
  metaLabel: { fontFamily: Fonts.sans, fontSize: 10, color: BrandPalette.textMuted },
  metaVal: { fontFamily: Fonts.sansBold, fontSize: 13, color: BrandPalette.textDark },
  actionRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  ingRow: { paddingVertical: 10, gap: 6 },
  ingBorder: { borderTopWidth: 1, borderTopColor: BrandPalette.border },
  ingTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  ingName: { fontFamily: Fonts.sansBold, fontSize: 14, color: BrandPalette.textDark },
  ingQty: { fontFamily: Fonts.serif, fontSize: 16, color: BrandPalette.emeraldDeep },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  specText: { fontFamily: Fonts.sans, fontSize: 11, color: BrandPalette.textSecondary },
  allergenText: { fontFamily: Fonts.sansBold, fontSize: 11, color: BrandPalette.emeraldDeep },
  stepText: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textDark, lineHeight: 18, marginBottom: 8 },
  presRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
  presLabel: { fontFamily: Fonts.sans, fontSize: 12, color: BrandPalette.textSecondary },
  presVal: { fontFamily: Fonts.sansBold, fontSize: 12, color: BrandPalette.textDark, textAlign: 'right', flex: 1, marginLeft: 12 },
});
