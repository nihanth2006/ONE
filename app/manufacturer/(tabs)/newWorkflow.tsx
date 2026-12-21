import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import {
  ManufacturerDesignTokens,
  getWorkflowStatusStyle,
} from '@/components/manufacturer/newManufacturerThemeTokens';
import {
  ManufacturerWorkflowOverview,
  fetchManufacturerWorkflowOverview,
} from '@/services/newManufacturerWorkflowService';
import { useAppStore } from '@/store/useAppStore';

export default function ManufacturerWorkflowTabScreen() {
  const router = useRouter();
  const manufacturerProfile = useAppStore((s) => s.manufacturerProfile);
  const [overview, setOverview] = useState<ManufacturerWorkflowOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadWorkflow = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      setOverview(await fetchManufacturerWorkflowOverview());
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadWorkflow(false);
    }, [loadWorkflow])
  );

  const orgTitle = manufacturerProfile?.companyName || 'Your business';
  const avatarInitials =
    orgTitle
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('') || 'SL';

  const steps = overview?.steps ?? [];
  const next = overview?.currentStep;
  const liveUnavailable = overview?.source === 'fallback';

  return (
    <View style={styles.root} testID="manufacturer-workflow-screen">
      <TopBar
        avatarText={avatarInitials}
        rightAction={
          <Pressable
            onPress={() => router.push('/manufacturer/(tabs)/newBusinessChat')}
            style={({ pressed }) => [styles.topChatBtn, pressed && { opacity: 0.78 }]}
            accessibilityLabel="Business Chat"
          >
            <Ionicons name="chatbubbles-outline" size={20} color="#FFFFFF" />
          </Pressable>
        }
      />

      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadWorkflow(true)}
            tintColor={ManufacturerDesignTokens.forestGreen}
            colors={[ManufacturerDesignTokens.forestGreen]}
          />
        }
      >
        <View style={styles.headingWrap}>
          <Text style={styles.pageTitle}>Manufacturing Workflow</Text>
          <Text style={styles.pageSub}>7 steps from supplier to finished pickle stock</Text>
        </View>

        {liveUnavailable ? (
          <View style={styles.offlineBanner} testID="workflow-live-unavailable">
            <Ionicons name="cloud-offline-outline" size={16} color="#B84F00" />
            <Text style={styles.offlineText}>
              Live status could not be loaded. Pull down to try again. Nothing below is real data until it loads.
            </Text>
          </View>
        ) : null}

        {/* Progress summary */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>
                {overview ? `${overview.completedCount} of ${overview.totalSteps} steps completed` : 'Loading status…'}
              </Text>
              {overview && !liveUnavailable ? (
                <Text style={styles.summarySub}>
                  {overview.actionRequiredCount > 0
                    ? `${overview.actionRequiredCount} need your action`
                    : 'Nothing needs your action right now'}
                  {overview.blockedCount > 0 ? ` · ${overview.blockedCount} blocked` : ''}
                </Text>
              ) : null}
            </View>
            <Pressable
              onPress={() => void loadWorkflow(true)}
              style={({ pressed }) => [styles.refreshPill, pressed && { opacity: 0.8 }]}
              accessibilityLabel="Refresh workflow status"
            >
              {refreshing ? (
                <ActivityIndicator size="small" color={ManufacturerDesignTokens.deepGreen} />
              ) : (
                <Ionicons name="refresh-outline" size={15} color={ManufacturerDesignTokens.deepGreen} />
              )}
              <Text style={styles.refreshText}>Refresh</Text>
            </Pressable>
          </View>
          <View style={styles.overallTrack}>
            <View style={[styles.overallFill, { width: `${overview?.overallProgressPct ?? 0}%` }]} />
          </View>
        </View>

        {/* What to do next */}
        {next && !liveUnavailable ? (
          <Pressable
            onPress={() => router.push(next.route as any)}
            testID="workflow-next-action"
            accessibilityRole="button"
            accessibilityLabel={`Do this next: Step ${next.stepNumber} ${next.title}`}
            style={({ pressed }) => [styles.nextCard, pressed && styles.cardPressed]}
          >
            <Text style={styles.nextKicker}>DO THIS NEXT · STEP {next.stepNumber}</Text>
            <Text style={styles.nextTitle}>{next.title}</Text>
            <Text style={styles.nextBody}>{next.blockerReason || next.nextActionText}</Text>
            <View style={styles.nextBtn}>
              <Text style={styles.nextBtnText}>{next.actionLabel}</Text>
              <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
            </View>
          </Pressable>
        ) : null}

        {/* The 7 steps */}
        {loading && steps.length === 0 ? (
          <View style={styles.loadingCard}>
            <ActivityIndicator size="small" color={ManufacturerDesignTokens.forestGreen} />
            <Text style={styles.loadingText}>Loading your 7 steps…</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {steps.map((step) => {
              const tone = getWorkflowStatusStyle(step.status);
              const isCurrent = overview?.currentStepNumber === step.stepNumber && !liveUnavailable;
              const reason = step.status === 'Blocked' ? step.blockerReason : null;
              return (
                <Pressable
                  key={step.id}
                  onPress={() => router.push(step.route as any)}
                  testID={`workflow-step-card-${step.stepNumber}`}
                  accessibilityRole="button"
                  accessibilityLabel={`Step ${step.stepNumber}: ${step.title}, ${step.status}`}
                  style={({ pressed }) => [
                    styles.card,
                    isCurrent && styles.cardActive,
                    step.status === 'Blocked' && styles.cardBlocked,
                    pressed && styles.cardPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.stepCircle,
                      step.status === 'Completed' && styles.stepCircleCompleted,
                      step.status === 'Blocked' && styles.stepCircleBlocked,
                    ]}
                  >
                    {step.status === 'Completed' ? (
                      <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                    ) : (
                      <Text style={styles.stepNumText}>{step.stepNumber}</Text>
                    )}
                  </View>

                  <View style={styles.cardBody}>
                    <View style={styles.titleRow}>
                      <Text style={styles.cardTitle} numberOfLines={2}>
                        {step.title}
                      </Text>
                      <View style={[styles.statusBadge, { backgroundColor: tone.bg, borderColor: tone.border }]}>
                        <Ionicons name={tone.icon} size={11} color={tone.text} />
                        <Text style={[styles.statusText, { color: tone.text }]}>{step.status}</Text>
                      </View>
                    </View>
                    <Text style={styles.metricNote}>{liveUnavailable ? step.description : step.metricSummary}</Text>
                    {reason && !liveUnavailable ? (
                      <View style={styles.reasonRow}>
                        <Ionicons name="lock-closed" size={12} color="#B84F00" />
                        <Text style={styles.reasonText}>{reason}</Text>
                      </View>
                    ) : null}
                  </View>

                  <Ionicons name="chevron-forward" size={18} color={ManufacturerDesignTokens.forestGreen} />
                </Pressable>
              );
            })}
          </View>
        )}

        <Pressable
          onPress={() => router.push('/manufacturer/newManufacturerReports')}
          style={({ pressed }) => [styles.historyLink, pressed && { opacity: 0.8 }]}
          accessibilityRole="button"
          accessibilityLabel="Open History"
        >
          <Ionicons name="time-outline" size={16} color={ManufacturerDesignTokens.deepGreen} />
          <Text style={styles.historyLinkText}>View full history</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

const shadow = Platform.select({
  web: { boxShadow: '0 3px 10px rgba(255, 121, 0, 0.07)' } as any,
  default: {
    shadowColor: '#FF7900',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 6,
    elevation: 2,
  },
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: ManufacturerDesignTokens.warmCreamBg },
  topChatBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  scroll: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 118,
    gap: 12,
  },
  headingWrap: { alignItems: 'center', marginBottom: 2 },
  pageTitle: {
    fontFamily: Fonts.serif,
    fontSize: 22,
    lineHeight: 28,
    color: ManufacturerDesignTokens.deepGreen,
    textAlign: 'center',
  },
  pageSub: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12.5,
    color: ManufacturerDesignTokens.bodyText,
    textAlign: 'center',
    marginTop: 2,
  },
  offlineBanner: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-start',
    backgroundColor: '#FFE4CC',
    borderColor: '#FF7900',
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
  },
  offlineText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12, color: '#B84F00', lineHeight: 17 },
  summaryCard: {
    backgroundColor: ManufacturerDesignTokens.cardWhiteSurface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
    padding: 13,
    gap: 9,
    ...shadow,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  summaryTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: ManufacturerDesignTokens.deepGreen },
  summarySub: { fontFamily: Fonts.sans, fontSize: 12, color: ManufacturerDesignTokens.mutedText, marginTop: 1 },
  refreshPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#F8F9FA',
    borderWidth: 1,
    borderColor: ManufacturerDesignTokens.gold,
  },
  refreshText: { fontFamily: Fonts.sansBold, fontSize: 11, color: ManufacturerDesignTokens.deepGreen },
  overallTrack: { height: 7, borderRadius: 4, backgroundColor: '#EAEAEA', overflow: 'hidden' },
  overallFill: { height: '100%', borderRadius: 4, backgroundColor: ManufacturerDesignTokens.forestGreen },
  nextCard: {
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderRadius: 16,
    padding: 14,
    gap: 4,
    ...shadow,
  },
  nextKicker: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 0.6, color: ManufacturerDesignTokens.goldBright },
  nextTitle: { fontFamily: Fonts.sansBold, fontSize: 16, color: '#FFFFFF' },
  nextBody: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 18, color: '#FFFFFF' },
  nextBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
  },
  nextBtnText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: '#FFFFFF' },
  loadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 8,
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.gold,
  },
  loadingText: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: ManufacturerDesignTokens.mutedText },
  list: { gap: 10 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ManufacturerDesignTokens.cardCreamSurface,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: ManufacturerDesignTokens.goldBorderSubtle,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 11,
    ...shadow,
  },
  cardActive: { backgroundColor: '#FFFFFF', borderColor: ManufacturerDesignTokens.forestGreen, borderWidth: 2 },
  cardBlocked: { opacity: 0.92 },
  cardPressed: { opacity: 0.92, transform: [{ scale: 0.99 }] },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: ManufacturerDesignTokens.forestGreen,
    borderWidth: 1.8,
    borderColor: ManufacturerDesignTokens.gold,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  stepCircleCompleted: { backgroundColor: ManufacturerDesignTokens.forestGreen },
  stepCircleBlocked: { backgroundColor: '#FF7900' },
  stepNumText: { fontFamily: Fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  cardBody: { flex: 1, gap: 5 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
  cardTitle: {
    flex: 1,
    fontFamily: Fonts.sansBold,
    fontSize: 14,
    lineHeight: 18,
    color: ManufacturerDesignTokens.deepGreen,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 8,
    borderWidth: 1,
  },
  statusText: { fontFamily: Fonts.sansBold, fontSize: 10 },
  metricNote: { fontFamily: Fonts.sansMedium, fontSize: 12, lineHeight: 16, color: ManufacturerDesignTokens.bodyText },
  reasonRow: { flexDirection: 'row', gap: 5, alignItems: 'flex-start' },
  reasonText: { flex: 1, fontFamily: Fonts.sans, fontSize: 11.5, lineHeight: 15.5, color: '#B84F00' },
  historyLink: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  historyLinkText: { fontFamily: Fonts.sansBold, fontSize: 12.5, color: ManufacturerDesignTokens.deepGreen },
});
