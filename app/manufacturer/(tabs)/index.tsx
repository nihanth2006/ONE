import NewJarShowcaseStrip from '@/components/brand/newJarShowcaseStrip';
import React, { useCallback, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from '@/theme/newThemedReactNative';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { BrandPalette, Fonts, Radii } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { StatusBadge } from '@/components/common/StatusBadge';
import { NewManufacturerAnalyticsDashboard } from '@/components/manufacturer/newManufacturerAnalyticsDashboard';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';
import {
  ManufacturerSectionsOverview,
  fetchManufacturerSections,
} from '@/services/newManufacturerSectionsService';
import { nextActionSection } from '@/services/newManufacturerSectionsRules';
import { newPurchaseOrderWorkflow, SupplierConfirmedRequirement } from '@/services/newPurchaseOrderWorkflow';
import { useAppStore } from '@/store/useAppStore';
import { newMfgBackend } from '@/services/newMfgBackendService';
import { useRootBackProtection } from '@/services/newAuthSecurityGuard';

export default function ManufacturerDashboardScreen() {
  const router = useRouter();
  const [focusTick, setFocusTick] = useState(0);
  const [sectionsOverview, setSectionsOverview] =
    useState<ManufacturerSectionsOverview | null>(null);
  const [fulfilledReqs, setFulfilledReqs] = useState<SupplierConfirmedRequirement[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [dash, setDash] = useState<Record<string, any> | null>(null);

  const customerUser = useAppStore((s) => s.customerUser);
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);

  useRootBackProtection('Manufacturer');

  const loadOverview = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      const [overview, reqs] = await Promise.all([
        fetchManufacturerSections(),
        newPurchaseOrderWorkflow.getManufacturerFulfilledRequirements().catch(() => []),
      ]);
      setSectionsOverview(overview);
      setFulfilledReqs(reqs);
      setDash(overview.dash);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setFocusTick((prev) => prev + 1);
      void loadOverview(false);
    }, [loadOverview])
  );

  const isAdmin = Boolean(customerUser?.isAdmin || customerUser?.role === 'admin');
  const orgTitle =
    manufacturerProfile?.companyName || 'Your business';
  const contactName =
    manufacturerProfile?.contactPersonName ||
    manufacturerProfile?.fullName ||
    customerUser?.fullName ||
    'Production Manager';
  const orgCity = manufacturerProfile?.city || 'City not set';
  const orgFssai = manufacturerProfile?.fssaiNumber || 'not set';
  const verificationStatus = isAdmin
    ? 'ADMIN'
    : manufacturerProfile?.status?.toUpperCase() || 'APPROVED';
  const verificationTone =
    verificationStatus === 'REJECTED' || verificationStatus === 'SUSPENDED'
      ? 'red'
      : verificationStatus === 'PENDING' || verificationStatus === 'UNDER REVIEW'
      ? 'amber'
      : 'green';

  const avatarInitials =
    orgTitle
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const sections = sectionsOverview?.sections ?? [];
  const nextSection = nextActionSection(sections);

  return (
    <View style={styles.root} testID="manufacturer-home-screen">
      <TopBar avatarText={avatarInitials} />
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setFocusTick((p) => p + 1);
              void loadOverview(true);
            }}
            tintColor={ManufacturerDesignTokens.forestGreen}
            colors={[ManufacturerDesignTokens.forestGreen]}
          />
        }
      >
        <NewJarShowcaseStrip />

        {/* Welcome + Business Identity + Verification Status */}
        <View style={styles.welcomeHeaderCard} testID="manufacturer-home-emerald-zone">
          <View style={styles.welcomeTopRow}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.welcomeKicker}>WELCOME BACK, {contactName.toUpperCase()}</Text>
              <Text style={styles.orgTitle}>{orgTitle}</Text>
              <Text style={styles.orgSub}>
                {orgCity} · FSSAI {orgFssai}
              </Text>
            </View>
            <StatusBadge label={verificationStatus} tone={verificationTone} />
          </View>
        </View>

        {isAdmin && (
          <Pressable
            onPress={() => router.push('/manufacturer/admin-approvals')}
            style={({ pressed }) => [styles.adminBanner, pressed && styles.pressed]}
          >
            <View style={styles.adminIconWrap}>
              <Ionicons name="shield-checkmark" size={19} color="#075B25" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminBannerTitle}>Admin Manufacturer Approvals</Text>
              <Text style={styles.adminBannerSub}>
                Review pending registrations & FSSAI documents
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#075B25" />
          </Pressable>
        )}

        {fulfilledReqs.length > 0 && (
          <Pressable
            onPress={() => router.push('/manufacturer/newPurchaseOrders')}
            style={({ pressed }) => [styles.adminBanner, { backgroundColor: '#087B2E', borderColor: '#087B2E' }, pressed && styles.pressed]}
            testID="supplier-fulfilled-banner"
          >
            <View style={styles.adminIconWrap}>
              <Ionicons name="checkmark-done-circle" size={19} color="#075B25" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.adminBannerTitle}>Supplier Fulfilled Requests ({fulfilledReqs.length})</Text>
              <Text style={styles.adminBannerSub}>
                {fulfilledReqs[0].ingredientName} ({fulfilledReqs[0].requiredQuantityKg} kg) marked fulfilled by {fulfilledReqs[0].supplierBusinessName}. Tap to create PO →
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color="#075B25" />
          </Pressable>
        )}

        {/* Entry to the 12-section manufacturer workflow */}
        <View style={styles.continueCard} testID="continue-production-workflow-card">
          <View style={styles.continueHeadRow}>
            <View style={styles.continueIconCircle}>
              <Ionicons name="git-network-outline" size={16} color={ManufacturerDesignTokens.goldBright} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.continueKicker}>MANUFACTURER WORKFLOW</Text>
              <Text style={styles.continueTitle}>12 sections, from supplier request to customers</Text>
            </View>
          </View>
          <Text style={styles.activeStepDesc}>
            {nextSection
              ? `Waiting for you: ${nextSection.number}. ${nextSection.title} (${nextSection.count} ${nextSection.countLabel}).`
              : sectionsOverview?.source === 'unavailable'
              ? 'Live figures are unavailable right now.'
              : 'Nothing is waiting for you right now.'}
          </Text>
          <View style={styles.continueActions}>
            <Pressable
              onPress={() => router.push((nextSection?.route || '/manufacturer/(tabs)/newManufacturerSections') as any)}
              testID="resume-workflow-btn"
              style={({ pressed }) => [styles.resumeBtn, pressed && styles.pressed]}
            >
              <Text style={styles.resumeBtnText}>{nextSection ? 'Go to this section' : 'Open workflow'}</Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </Pressable>
            <Pressable
              onPress={() => router.push('/manufacturer/(tabs)/newManufacturerSections')}
              testID="open-full-workflow-btn"
              style={({ pressed }) => [styles.allStepsBtn, pressed && styles.pressed]}
            >
              <Ionicons name="git-network-outline" size={15} color={ManufacturerDesignTokens.deepGreen} />
              <Text style={styles.allStepsBtnText}>All 12</Text>
            </Pressable>
          </View>
        </View>

        {/* Live alerts from the backend dashboard (only non-zero items are shown) */}
        {dash && (
          <View style={styles.overviewSection}>
            <Text style={styles.sectionHeading}>Needs Attention</Text>
            {([
              ['qcPending', 'Batches awaiting QC', '/manufacturer/newQualityFinishedStock'],
              ['lowStockMaterials', 'Low-stock raw materials', '/manufacturer/newRawMaterialInventory'],
              ['expiringRawLots', 'Raw lots expiring within 14 days', '/manufacturer/newRawMaterialInventory'],
              ['jarsExpiringIn30Days', 'Finished jars expiring within 30 days', '/manufacturer/newQualityFinishedStock'],
              ['outOfStockProducts', 'Products out of stock', '/manufacturer/newOutStockManagement'],
              ['salesPendingVerification', 'Sales rows awaiting verification', '/manufacturer/newSalesVerification'],
              ['recipesAwaitingApproval', 'Recipes awaiting admin approval', '/manufacturer/newRecipeManagement'],
              ['documentAlerts', 'Document expiry alerts', '/manufacturer/(tabs)/more'],
              ['unreadChats', 'Unread chat messages', '/manufacturer/(tabs)/newBusinessChat'],
              ['openRequests', 'Open requests', '/manufacturer/newOpenRequests'],
            ] as [string, string, string][])
              .filter(([k]) => Number(dash[k] ?? 0) > 0)
              .map(([k, label, route]) => (
                <Pressable key={k} onPress={() => router.push(route as any)} style={({ pressed }) => [styles.overviewCard, pressed && styles.pressed, { width: '100%', marginTop: 8 }]}>
                  <Text style={styles.ovValue}>{Number(dash[k])}</Text>
                  <Text style={styles.ovTitle}>{label}</Text>
                </Pressable>
              ))}
            {Object.keys(dash).every((k) => typeof dash[k] !== 'number' || dash[k] === 0) && (
              <Text style={styles.ovSub}>Nothing needs attention right now.</Text>
            )}
          </View>
        )}

        {/* Quick access to the 12 sections (counts are live from Supabase) */}
        <View style={styles.quickStepsCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.quickStepsTitle}>Quick Access · 12 Sections</Text>
            <Pressable onPress={() => router.push('/manufacturer/(tabs)/newManufacturerSections')}>
              <Text style={styles.sectionLinkText}>Open all →</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.quickStepsScroll}>
            {sections.map((sec) => (
              <Pressable key={sec.id} onPress={() => router.push(sec.route as any)} style={({ pressed }) => [styles.quickStepChip, pressed && styles.pressed]}>
                <View style={styles.quickStepNumBadge}><Text style={styles.quickStepNumText}>{sec.number}</Text></View>
                <Text style={styles.quickStepTitle} numberOfLines={1}>{sec.short}</Text>
                <Text style={[styles.quickStepStatus, { color: sec.needsAction ? '#075B25' : '#4F6A57' }]} numberOfLines={1}>{sec.count} · {sec.needsAction ? 'action' : 'ok'}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Live Supabase Analytics Dashboard (Preserved) */}
        <NewManufacturerAnalyticsDashboard refreshToken={focusTick} />

        {/* Shop Out of Stock Control Banner (Preserved) */}
        <View style={styles.outStockBanner}>
          <View style={styles.outStockHeaderRow}>
            <View style={styles.outStockIconWrap}>
              <Ionicons name="alert-circle" size={22} color={BrandPalette.warning} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.outStockKicker}>SHOP AVAILABILITY CONTROL</Text>
              <Text style={styles.outStockTitle}>OUT OF STOCK MANAGEMENT</Text>
              <Text style={styles.outStockSub}>
                Manage pickle availability in your customer shop. Mark products Out of Stock or Available.
              </Text>
            </View>
          </View>
          <Pressable
            onPress={() => router.push('/manufacturer/newOutStockManagement')}
            testID="mfg-manage-stock-status-btn"
            accessibilityRole="button"
            style={({ pressed }) => [styles.manageStockBtn, pressed && styles.pressed]}
          >
            <Ionicons name="swap-horizontal-outline" size={16} color="#FFFFFF" />
            <Text style={styles.manageStockBtnText}>MANAGE STOCK STATUS</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
  },
  scroll: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 118,
    gap: 14,
  },
  welcomeHeaderCard: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 14,
    ...Platform.select({
      web: { boxShadow: '0 6px 18px rgba(8, 123, 46, 0.22)' } as any,
      default: { elevation: 4 },
    }),
  },
  welcomeTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  welcomeKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.9,
    color: ManufacturerDesignTokens.goldBright,
  },
  orgTitle: {
    fontFamily: Fonts.serif,
    fontSize: 21,
    lineHeight: 25,
    color: '#FFFFFF',
    marginTop: 2,
  },
  orgSub: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: '#FFFFFF',
  },
  adminBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ManufacturerDesignTokens.forestDarkAccent,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
  },
  adminIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adminBannerTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  adminBannerSub: {
    fontFamily: Fonts.sans,
    fontSize: 11,
    color: '#FFFFFF',
  },
  continueCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.8,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 22,
    padding: 15,
    gap: 12,
    ...Platform.select({
      web: { boxShadow: '0 6px 20px rgba(8, 123, 46, 0.10)' } as any,
      default: { elevation: 4 },
    }),
  },
  continueHeadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  continueIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  continueKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.9,
    color: '#075B25',
  },
  continueTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  stepPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  stepPillText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  activeStepInner: {
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
    padding: 12,
    gap: 6,
  },
  activeStepTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  activeStepName: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    color: ManufacturerDesignTokens.deepGreen,
  },
  inlineStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  inlineStatusText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
  },
  activeStepDesc: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    lineHeight: 16,
    color: ManufacturerDesignTokens.bodyText,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  progressTrack: {
    flex: 1,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#D5EBCB',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
  },
  progressPctText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: ManufacturerDesignTokens.deepGreen,
  },
  continueActions: {
    flexDirection: 'row',
    gap: 8,
  },
  resumeBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
  },
  resumeBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: '#FFFFFF',
  },
  allStepsBtn: {
    flex: 1,
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.warmCreamBg,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 10,
  },
  allStepsBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ManufacturerDesignTokens.deepGreen,
  },
  overviewSection: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionHeading: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  sectionLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
  },
  sectionLinkText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: '#075B25',
  },
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  overviewCard: {
    width: '48.3%',
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 4,
    ...Platform.select({
      web: { boxShadow: '0 3px 10px rgba(8, 123, 46, 0.06)' } as any,
      default: { elevation: 2 },
    }),
  },
  ovTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  ovStepTag: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.5,
    color: '#075B25',
  },
  ovValue: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    color: ManufacturerDesignTokens.deepGreen,
  },
  ovTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  ovSub: {
    fontFamily: Fonts.sans,
    fontSize: 10.5,
    color: ManufacturerDesignTokens.mutedText,
    lineHeight: 14,
  },
  progressCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 18,
    padding: 13,
    gap: 8,
  },
  progressCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  progressBigPct: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    color: '#075B25',
  },
  quickStepsCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 13,
    gap: 10,
  },
  quickStepsTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 13,
    color: ManufacturerDesignTokens.deepGreen,
  },
  quickStepsScroll: {
    gap: 8,
  },
  quickStepChip: {
    width: 112,
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 14,
    padding: 9,
    gap: 4,
  },
  quickStepNumBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickStepNumText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  quickStepTitle: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: ManufacturerDesignTokens.deepGreen,
  },
  quickStepStatus: {
    fontFamily: Fonts.sansMedium,
    fontSize: 9.5,
  },
  outStockBanner: {
    gap: 12,
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderWidth: 1.3,
    borderColor: ManufacturerDesignTokens.gold,
    borderRadius: 20,
    padding: 15,
  },
  outStockHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  outStockIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: '#DDF5D0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outStockKicker: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 1,
    color: '#075B25',
  },
  outStockTitle: {
    fontFamily: Fonts.serif,
    fontSize: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  outStockSub: {
    fontFamily: Fonts.sans,
    fontSize: 12,
    lineHeight: 17,
    color: ManufacturerDesignTokens.bodyText,
  },
  manageStockBtn: {
    height: 44,
    borderRadius: Radii.pill,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.2,
    borderColor: ManufacturerDesignTokens.gold,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 18,
  },
  manageStockBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    letterSpacing: 0.5,
    color: '#FFFFFF',
  },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
});
