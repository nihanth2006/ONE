import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from '@/theme/newThemedReactNative';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  CustomerThemePalette,
  NewCustomerThemeCanvas,
} from '@/components/common/newCustomerThemeCanvas';
import { Button } from '@/components/common/Button';
import { TopBar } from '@/components/common/TopBar';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { getPickleProImage, getProductImageSource } from '@/data/mock/images';
import { customerSupabaseRepository } from '@/data/repositories/customerSupabaseRepository';
import {
  rankTasteProducts,
  TasteRecommendation,
  TasteRecommendationResults,
} from '@/services/tasteMatcher';
import { useAppStore } from '@/store/useAppStore';

function RecommendationImage({ uri, productName }: { uri: string; productName: string }) {
  const [failed, setFailed] = useState(false);
  const fallbackUri = getPickleProImage(productName);

  if (failed && !fallbackUri) {
    return (
      <View style={[styles.imageFrame, styles.imagePlaceholder]}>
        <Ionicons name="image-outline" size={26} color={Burgundy.goldLight} />
      </View>
    );
  }

  return (
    <View style={styles.imageFrame}>
      <Image
        source={getProductImageSource(failed && fallbackUri ? fallbackUri : uri)}
        style={styles.image}
        resizeMode="contain"
        onError={() => {
          if (!failed) setFailed(true);
        }}
      />
    </View>
  );
}

export default function CustomerTasteResultsScreen() {
  const router = useRouter();
  const tasteProfile = useAppStore((state) => state.tasteProfile);
  const addToCart = useAppStore((state) => state.addToCart);
  const [results, setResults] = useState<TasteRecommendationResults | null>(null);
  const [schemaWarning, setSchemaWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadRecommendations = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setSchemaWarning(null);
    const response = await customerSupabaseRepository.fetchTasteMatcherProducts();
    if (!mountedRef.current) return;

    if (response.error || !response.products) {
      setLoadError(response.error ?? 'Unable to load pickle recommendations.');
      setResults(null);
      setLoading(false);
      return;
    }

    setSchemaWarning(response.schemaWarning ?? null);
    try {
      setResults(rankTasteProducts(response.products, tasteProfile));
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Unable to analyse your taste preferences right now.'
      );
      setResults(null);
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [tasteProfile]);

  useEffect(() => {
    void loadRecommendations();
  }, [loadRecommendations]);

  const handleEditPreferences = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/customer/(tabs)/taste');
    }
  };

  const handleBuyNow = (recommendation: TasteRecommendation) => {
    if (!recommendation.isAvailable) return;
    addToCart(
      recommendation.product,
      recommendation.selectedSize.label,
      recommendation.selectedSize.price
    );
    router.push('/customer/checkout');
  };

  const hasRecommendations = Boolean(results && results.recommendations.length > 0);
  const noEligibleExplanation =
    results && results.consideredCount === 0
      ? 'No active pickle products are currently available in the catalogue. Please try again shortly.'
      : results && results.excludedReasons.garlicExcluded + results.excludedReasons.unverifiableGarlic > 0
        ? 'No pickles met your current No garlic / Jain filter. Try updating your preferences to see more options.'
        : 'No eligible pickle products matched your current preferences. Try editing your preferences to explore more pickles.';

  return (
    <NewCustomerThemeCanvas variant="taste" style={styles.root}>
      <TopBar title="Your taste matches" showBack />
      {loading ? (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <ActivityIndicator size="large" color={Burgundy.goldLight} />
            <Text style={styles.loadingText}>Finding pickles that match your taste...</Text>
          </View>
        </View>
      ) : loadError ? (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <Ionicons name="alert-circle-outline" size={34} color={Burgundy.redText} />
            <Text style={styles.errorTitle}>Recommendations unavailable</Text>
            <Text style={styles.errorText}>{loadError}</Text>
            <View style={styles.centerActions}>
              <Button title="Retry" fullWidth onPress={() => void loadRecommendations()} />
              <Button
                title="Edit my preferences"
                variant="secondary"
                fullWidth
                onPress={handleEditPreferences}
              />
            </View>
          </View>
        </View>
      ) : !hasRecommendations ? (
        <View style={styles.center}>
          <View style={styles.stateCard}>
            <Ionicons name="search-outline" size={34} color={Burgundy.goldLight} />
            <Text style={styles.errorTitle}>No matching pickles found</Text>
            <Text style={styles.errorText}>{noEligibleExplanation}</Text>
            <View style={styles.centerActions}>
              <Button title="Edit my preferences" fullWidth onPress={handleEditPreferences} />
              <Button
                title="Retry"
                variant="secondary"
                fullWidth
                onPress={() => void loadRecommendations()}
              />
            </View>
          </View>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.headerBar}>
            <View style={styles.headerCopy}>
              <Text style={styles.heading}>Made for your taste</Text>
              <Text style={styles.countText}>
                {results?.eligibleCount}{' '}
                {results?.eligibleCount === 1 ? 'pickle' : 'pickles'} ranked for you
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={handleEditPreferences}
              style={styles.editChip}
            >
              <Ionicons name="options-outline" size={14} color={CustomerThemePalette.ink} />
              <Text style={styles.editChipText}>Edit</Text>
            </Pressable>
          </View>

          {results && !results.hasPerfectTasteMatch && (
            <View style={styles.slimNotice}>
              <Ionicons name="sparkles-outline" size={15} color="#075B25" />
              <Text style={styles.slimNoticeText}>
                We couldn&apos;t find an exact match, but these pickles are closest to your taste.
              </Text>
            </View>
          )}

          {results && !results.preferredSizeAvailable && (
            <View style={styles.slimNoticeNeutral}>
              <Ionicons name="cube-outline" size={15} color={CustomerThemePalette.inkMuted} />
              <Text style={styles.slimNoticeNeutralText}>
                Preferred jar size unavailable — showing closest pack sizes.
              </Text>
            </View>
          )}

          {results?.recommendations.map((recommendation) => (
            <View key={recommendation.product.id} style={styles.card}>
              <View style={styles.cardTop}>
                <RecommendationImage
                  uri={recommendation.product.image}
                  productName={recommendation.product.name}
                />
                <View style={styles.productCopy}>
                  <Text style={styles.productName} numberOfLines={2}>
                    {recommendation.product.name}
                  </Text>
                  <Text style={styles.category}>{recommendation.product.category}</Text>
                  <View style={styles.badgeRow}>
                    <View style={styles.matchBadge}>
                      <Ionicons name="sparkles" size={11} color="#173B22" />
                      <Text style={styles.matchText}>{recommendation.matchPercentage}% match</Text>
                    </View>
                    {!recommendation.isAvailable && (
                      <View style={styles.stockBadge}>
                        <Text style={styles.stockBadgeText}>Out of stock</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.price}>
                    ₹{recommendation.selectedSize.price} · {recommendation.selectedSize.label}
                  </Text>
                </View>
              </View>

              <Text style={styles.reasons} numberOfLines={2}>
                {recommendation.reasons.join(' · ')}
              </Text>

              <View style={styles.actions}>
                <View style={styles.actionButton}>
                  <Button
                    title={recommendation.isAvailable ? 'Add to Cart' : 'Out of stock'}
                    compact
                    disabled={!recommendation.isAvailable}
                    onPress={() =>
                      addToCart(
                        recommendation.product,
                        recommendation.selectedSize.label,
                        recommendation.selectedSize.price
                      )
                    }
                  />
                </View>
                <View style={styles.actionButton}>
                  <Button
                    title="Buy Now"
                    variant="secondary"
                    compact
                    disabled={!recommendation.isAvailable}
                    onPress={() => handleBuyNow(recommendation)}
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  style={styles.detailsButton}
                  onPress={() =>
                    router.push({
                      pathname: '/customer/product/[id]',
                      params: { id: recommendation.product.id },
                    })
                  }
                >
                  <Text style={styles.detailsText}>Details</Text>
                  <Ionicons name="chevron-forward" size={14} color="#173B22" />
                </Pressable>
              </View>
            </View>
          ))}

          {(schemaWarning ||
            results?.recommendations.some(
              (recommendation) =>
                recommendation.usesDerivedAttributes ||
                recommendation.product.tasteAttributes?.verificationStatus === 'suggested'
            )) && (
            <Text style={styles.footerNote}>
              {schemaWarning
                ? `${schemaWarning} `
                : ''}
              Some taste profiles use suggested or catalogue-derived classifications and may update
              after manufacturer approval.
            </Text>
          )}
        </ScrollView>
      )}
    </NewCustomerThemeCanvas>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  scroll: { padding: 14, paddingBottom: 32 },
  center: {
    flex: 1,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stateCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    paddingHorizontal: 22,
    paddingVertical: 26,
    alignItems: 'center',
    gap: 12,
    ...WebGlassStyle.elevated(Radii.xl),
  },
  centerActions: {
    gap: 10,
    width: '100%',
    marginTop: 4,
  },
  loadingText: { fontFamily: Fonts.sans, fontSize: 13, color: CustomerThemePalette.inkMuted, textAlign: 'center' },
  errorTitle: { fontFamily: Fonts.serif, fontSize: 22, color: CustomerThemePalette.ink, textAlign: 'center' },
  errorText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: CustomerThemePalette.inkMuted,
    textAlign: 'center',
    marginBottom: 8,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 11,
    marginBottom: 8,
    ...WebGlassStyle.card(Radii.lg),
  },
  headerCopy: { flex: 1 },
  heading: { fontFamily: Fonts.serif, fontSize: 20, lineHeight: 24, color: CustomerThemePalette.ink },
  countText: {
    marginTop: 2,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: CustomerThemePalette.inkMuted,
  },
  editChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    backgroundColor: '#F1FBEA',
  },
  editChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: CustomerThemePalette.ink,
  },
  slimNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: '#BFE3B2',
    backgroundColor: 'rgba(248, 249, 250, 0.97)',
    paddingHorizontal: 11,
    paddingVertical: 8,
    marginBottom: 10,
  },
  slimNoticeText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: '#075B25',
  },
  slimNoticeNeutral: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 11,
    paddingVertical: 7,
    marginBottom: 10,
  },
  slimNoticeNeutralText: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: CustomerThemePalette.inkMuted,
  },
  card: {
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderWidth: 1,
    borderColor: CustomerThemePalette.warmBorder,
    borderRadius: Radii.xl,
    padding: 12,
    marginBottom: 10,
    ...WebGlassStyle.card(Radii.xl),
  },
  cardTop: { flexDirection: 'row', gap: 12 },
  imageFrame: {
    width: 82,
    height: 94,
    borderRadius: Radii.md,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: 'rgba(191, 227, 178, 0.35)',
    overflow: 'hidden',
  },
  imagePlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: { width: '100%', height: '100%' },
  productCopy: { flex: 1, justifyContent: 'center' },
  productName: { fontFamily: Fonts.serif, fontSize: 17, lineHeight: 21, color: CustomerThemePalette.ink },
  category: { marginTop: 2, fontFamily: Fonts.sans, fontSize: 11, color: CustomerThemePalette.inkMuted },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  matchBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    borderRadius: Radii.pill,
  },
  matchText: { fontFamily: Fonts.sansBold, fontSize: 10.5, color: '#173B22' },
  stockBadge: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
  },
  stockBadgeText: { fontFamily: Fonts.sansBold, fontSize: 10, color: '#075B25' },
  price: { marginTop: 6, fontFamily: Fonts.sansBold, fontSize: 14, color: CustomerThemePalette.ink },
  reasons: {
    marginTop: 9,
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: CustomerThemePalette.inkMuted,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  actionButton: { flex: 1 },
  detailsButton: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 6,
  },
  detailsText: { fontFamily: Fonts.sansBold, fontSize: 11.5, color: '#173B22' },
  footerNote: {
    marginTop: 6,
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    lineHeight: 15,
    color: CustomerThemePalette.inkMuted,
    textAlign: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
  },
});
