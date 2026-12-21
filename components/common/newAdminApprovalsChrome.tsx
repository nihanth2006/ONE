import React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Fonts, Radii, StatusTone } from '@/constants/theme';
import { NewUserProfileAvatar } from '@/components/common/newUserProfileAvatar';

export const ADMIN_APPROVAL_COLORS = {
  primaryGreen: '#006B35',
  darkGreen: '#075B2B',
  warmCream: '#FFF3DF',
  white: '#FFFFFF',
  cardBorder: '#E6DFD1',
  subtleDivider: '#EFE9DC',
  goldBorder: 'rgba(212, 175, 55, 0.55)',
  ink: '#111827',
  muted: '#4B5563',
  softMuted: '#6B7280',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
  dangerText: '#991B1B',
} as const;

export type AdminApprovalSection = 'manufacturers' | 'suppliers';

function getBadgePalette(tone: StatusTone): { bg: string; border: string; text: string } {
  switch (tone) {
    case 'green':
      return { bg: '#DCFCE7', border: '#86EFAC', text: '#006B35' };
    case 'amber':
      return { bg: '#FEF3C7', border: '#FCD34D', text: '#92400E' };
    case 'blue':
      return { bg: '#DBEAFE', border: '#93C5FD', text: '#1E40AF' };
    case 'red':
      return { bg: '#FEE2E2', border: '#FCA5A5', text: '#991B1B' };
    case 'purple':
      return { bg: '#F3E8FF', border: '#D8B4FE', text: '#6B21A8' };
    default:
      return { bg: '#F3F4F6', border: '#D1D5DB', text: '#374151' };
  }
}

export interface NewAdminStatusBadgeProps {
  label: string;
  tone: StatusTone;
}

export function NewAdminStatusBadge({ label, tone }: NewAdminStatusBadgeProps) {
  const colors = getBadgePalette(tone);
  return (
    <View
      style={[
        styles.statusBadge,
        { backgroundColor: colors.bg, borderColor: colors.border },
      ]}
    >
      <Text style={[styles.statusBadgeText, { color: colors.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export interface NewAdminApprovalsHeaderCardProps {
  activeSection: AdminApprovalSection;
  onSelectSection: (section: AdminApprovalSection) => void;
  avatarUrl?: string | null;
  gender?: string | null;
  isSuperAdmin: boolean;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder: string;
  loading: boolean;
  onRefresh: () => void;
}

export function NewAdminApprovalsHeaderCard({
  activeSection,
  onSelectSection,
  avatarUrl,
  gender,
  isSuperAdmin,
  searchQuery,
  onSearchChange,
  searchPlaceholder,
  loading,
  onRefresh,
}: NewAdminApprovalsHeaderCardProps) {
  const mfgActive = activeSection === 'manufacturers';
  const supActive = activeSection === 'suppliers';

  return (
    <LinearGradient
      colors={[ADMIN_APPROVAL_COLORS.primaryGreen, ADMIN_APPROVAL_COLORS.darkGreen]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.headerCard}
    >
      {/* Row 1: Admin Identity */}
      <View style={styles.identityRow}>
        <NewUserProfileAvatar
          avatarUrl={avatarUrl}
          gender={gender}
          size={44}
          showGlow={false}
          borderWidth={2}
        />
        <View style={styles.identityCopy}>
          <View style={styles.titleRow}>
            <Text style={styles.headerTitle} numberOfLines={1}>
              Approval Management
            </Text>
            <View style={styles.roleChip}>
              <Text style={styles.roleChipText} numberOfLines={1}>
                {isSuperAdmin ? 'SUPER ADMIN' : 'ADMIN'}
              </Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle}>
            Manage manufacturer and supplier registrations, documents and verification.
          </Text>
        </View>
      </View>

      {/* Row 2: Exactly Two Equal-Importance Navigation Buttons */}
      <View style={styles.segmentTrack} accessibilityRole="tablist">
        <Pressable
          onPress={() => onSelectSection('manufacturers')}
          accessibilityRole="tab"
          accessibilityState={{ selected: mfgActive }}
          accessibilityLabel="Manufacturer Approvals"
          style={({ pressed }) => [
            styles.segmentBtn,
            mfgActive && styles.segmentBtnActive,
            pressed && !mfgActive && styles.segmentBtnPressed,
          ]}
        >
          <Ionicons
            name="business-outline"
            size={15}
            color={mfgActive ? ADMIN_APPROVAL_COLORS.primaryGreen : ADMIN_APPROVAL_COLORS.white}
          />
          <Text
            style={[styles.segmentLabel, mfgActive && styles.segmentLabelActive]}
            numberOfLines={1}
          >
            MANUFACTURERS
          </Text>
        </Pressable>

        <Pressable
          onPress={() => onSelectSection('suppliers')}
          accessibilityRole="tab"
          accessibilityState={{ selected: supActive }}
          accessibilityLabel="Supplier Approvals"
          style={({ pressed }) => [
            styles.segmentBtn,
            supActive && styles.segmentBtnActive,
            pressed && !supActive && styles.segmentBtnPressed,
          ]}
        >
          <Ionicons
            name="leaf-outline"
            size={15}
            color={supActive ? ADMIN_APPROVAL_COLORS.primaryGreen : ADMIN_APPROVAL_COLORS.white}
          />
          <Text
            style={[styles.segmentLabel, supActive && styles.segmentLabelActive]}
            numberOfLines={1}
          >
            SUPPLIERS
          </Text>
        </Pressable>
      </View>

      {/* Row 3: Search Input + Working Refresh Button */}
      <View style={styles.controlsRow}>
        <View style={styles.searchBox}>
          <Ionicons
            name="search-outline"
            size={17}
            color={ADMIN_APPROVAL_COLORS.softMuted}
            style={styles.searchIcon}
          />
          <TextInput
            value={searchQuery}
            onChangeText={onSearchChange}
            placeholder={searchPlaceholder}
            placeholderTextColor={ADMIN_APPROVAL_COLORS.softMuted}
            style={styles.searchInput}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
          />
          {searchQuery.length > 0 && (
            <Pressable
              onPress={() => onSearchChange('')}
              hitSlop={8}
              accessibilityLabel="Clear search"
              style={styles.clearBtn}
            >
              <Ionicons
                name="close-circle"
                size={17}
                color={ADMIN_APPROVAL_COLORS.softMuted}
              />
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={onRefresh}
          disabled={loading}
          accessibilityRole="button"
          accessibilityLabel="Refresh applications"
          style={({ pressed }) => [
            styles.refreshBtn,
            loading && styles.refreshBtnDisabled,
            pressed && !loading && styles.refreshBtnPressed,
          ]}
        >
          {loading ? (
            <ActivityIndicator size="small" color={ADMIN_APPROVAL_COLORS.white} />
          ) : (
            <Ionicons name="refresh" size={16} color={ADMIN_APPROVAL_COLORS.white} />
          )}
          <Text style={styles.refreshLabel} numberOfLines={1}>
            Refresh
          </Text>
        </Pressable>
      </View>
    </LinearGradient>
  );
}

export interface NewAdminFilterOption<T extends string> {
  value: T;
  label: string;
}

export interface NewAdminFilterStripProps<T extends string> {
  options: NewAdminFilterOption<T>[];
  selected: T;
  onSelect: (value: T) => void;
  totalCount?: number;
}

export function NewAdminFilterStrip<T extends string>({
  options,
  selected,
  onSelect,
  totalCount,
}: NewAdminFilterStripProps<T>) {
  return (
    <View style={styles.filterBarWrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterScrollContent}
      >
        {options.map((opt) => {
          const active = selected === opt.value;
          return (
            <Pressable
              key={opt.value}
              onPress={() => onSelect(opt.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.filterChip,
                active && styles.filterChipActive,
                pressed && !active && styles.filterChipPressed,
              ]}
            >
              <Text
                style={[styles.filterChipText, active && styles.filterChipTextActive]}
                numberOfLines={1}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {typeof totalCount === 'number' && (
        <View style={styles.countMeta}>
          <Text style={styles.countMetaText}>
            {totalCount} {totalCount === 1 ? 'application' : 'applications'}
          </Text>
        </View>
      )}
    </View>
  );
}

export interface NewAdminErrorBannerProps {
  message: string;
  onRetry: () => void;
  retrying?: boolean;
}

export function NewAdminErrorBanner({
  message,
  onRetry,
  retrying = false,
}: NewAdminErrorBannerProps) {
  return (
    <View style={styles.errorBanner} accessibilityRole="alert">
      <Ionicons
        name="alert-circle-outline"
        size={18}
        color={ADMIN_APPROVAL_COLORS.dangerText}
      />
      <Text style={styles.errorBannerText}>{message}</Text>
      <Pressable
        onPress={onRetry}
        disabled={retrying}
        style={({ pressed }) => [styles.retryBtn, pressed && styles.pressed]}
      >
        <Text style={styles.retryBtnText}>{retrying ? 'Retrying…' : 'Retry'}</Text>
      </Pressable>
    </View>
  );
}

export interface NewAdminApplicationCardProps {
  businessName: string;
  applicantLine: string;
  location: string;
  registrationLabel: string;
  registrationValue: string;
  submittedLabel: string;
  statusLabel: string;
  statusTone: StatusTone;
  actionLabel?: string;
  onPress: () => void;
}

export function NewAdminApplicationCard({
  businessName,
  applicantLine,
  location,
  registrationLabel,
  registrationValue,
  submittedLabel,
  statusLabel,
  statusTone,
  actionLabel = 'View Details',
  onPress,
}: NewAdminApplicationCardProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${businessName}, ${statusLabel}, ${actionLabel}`}
      style={({ pressed }) => [styles.appCard, pressed && styles.appCardPressed]}
    >
      <View style={styles.appCardTop}>
        <View style={styles.appTitleGroup}>
          <Text style={styles.appBusinessName} numberOfLines={2}>
            {businessName}
          </Text>
          <Text style={styles.appApplicantLine} numberOfLines={2}>
            {applicantLine}
          </Text>
        </View>
        <NewAdminStatusBadge label={statusLabel} tone={statusTone} />
      </View>

      <View style={styles.metaStack}>
        <View style={styles.metaRow}>
          <Ionicons
            name="location-outline"
            size={14}
            color={ADMIN_APPROVAL_COLORS.softMuted}
          />
          <Text style={styles.metaText} numberOfLines={1}>
            {location}
          </Text>
        </View>
        <View style={styles.metaRow}>
          <Ionicons
            name="document-text-outline"
            size={14}
            color={ADMIN_APPROVAL_COLORS.softMuted}
          />
          <Text style={styles.metaText} numberOfLines={1}>
            {registrationLabel}: {registrationValue}
          </Text>
        </View>
      </View>

      <View style={styles.cardDivider} />

      <View style={styles.appCardFooter}>
        <View style={styles.dateRow}>
          <Ionicons
            name="calendar-outline"
            size={13}
            color={ADMIN_APPROVAL_COLORS.softMuted}
          />
          <Text style={styles.dateText} numberOfLines={1}>
            {submittedLabel}
          </Text>
        </View>
        <View style={styles.viewDetailsAction}>
          <Text style={styles.viewDetailsText}>{actionLabel}</Text>
          <Ionicons
            name="arrow-forward"
            size={14}
            color={ADMIN_APPROVAL_COLORS.primaryGreen}
          />
        </View>
      </View>
    </Pressable>
  );
}

const cardShadow = Platform.select({
  ios: {
    shadowColor: '#075B2B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
  android: {
    elevation: 2,
  },
  default: {
    shadowColor: '#075B2B',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
  },
});

const styles = StyleSheet.create({
  headerCard: {
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: ADMIN_APPROVAL_COLORS.goldBorder,
    padding: 16,
    gap: 14,
    width: '100%',
    ...cardShadow,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  identityCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  headerTitle: {
    fontFamily: Fonts.serif,
    fontSize: 20,
    lineHeight: 24,
    color: ADMIN_APPROVAL_COLORS.white,
    flexShrink: 1,
  },
  roleChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
    borderRadius: Radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleChipText: {
    fontFamily: Fonts.sansBold,
    fontSize: 9.5,
    letterSpacing: 0.6,
    color: ADMIN_APPROVAL_COLORS.warmCream,
  },
  headerSubtitle: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(255, 255, 255, 0.90)',
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderRadius: 14,
    padding: 4,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 42,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  segmentBtnActive: {
    backgroundColor: ADMIN_APPROVAL_COLORS.white,
    ...Platform.select({
      ios: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
      },
      android: { elevation: 2 },
      default: {
        shadowColor: '#000000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.12,
        shadowRadius: 4,
      },
    }),
  },
  segmentBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  segmentLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    letterSpacing: 0.5,
    color: 'rgba(255, 255, 255, 0.92)',
    flexShrink: 1,
  },
  segmentLabelActive: {
    color: ADMIN_APPROVAL_COLORS.primaryGreen,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    minWidth: 0,
    height: 42,
    borderRadius: 12,
    backgroundColor: ADMIN_APPROVAL_COLORS.white,
    borderWidth: 1,
    borderColor: ADMIN_APPROVAL_COLORS.goldBorder,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
  },
  searchIcon: {
    marginRight: 7,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: ADMIN_APPROVAL_COLORS.ink,
    paddingVertical: 0,
  },
  clearBtn: {
    marginLeft: 6,
    padding: 2,
  },
  refreshBtn: {
    height: 42,
    minWidth: 92,
    borderRadius: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.34)',
  },
  refreshBtnPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.26)',
  },
  refreshBtnDisabled: {
    opacity: 0.72,
  },
  refreshLabel: {
    fontFamily: Fonts.sansBold,
    fontSize: 12,
    color: ADMIN_APPROVAL_COLORS.white,
  },
  filterBarWrap: {
    gap: 6,
  },
  filterScrollContent: {
    gap: 8,
    paddingVertical: 2,
    paddingRight: 4,
  },
  filterChip: {
    minHeight: 36,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: ADMIN_APPROVAL_COLORS.cardBorder,
    backgroundColor: ADMIN_APPROVAL_COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterChipActive: {
    backgroundColor: ADMIN_APPROVAL_COLORS.primaryGreen,
    borderColor: ADMIN_APPROVAL_COLORS.primaryGreen,
  },
  filterChipPressed: {
    backgroundColor: '#F3EFE6',
  },
  filterChipText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: ADMIN_APPROVAL_COLORS.ink,
  },
  filterChipTextActive: {
    fontFamily: Fonts.sansBold,
    color: ADMIN_APPROVAL_COLORS.white,
  },
  countMeta: {
    paddingHorizontal: 2,
  },
  countMetaText: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11.5,
    color: ADMIN_APPROVAL_COLORS.muted,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: ADMIN_APPROVAL_COLORS.dangerBg,
    borderWidth: 1,
    borderColor: ADMIN_APPROVAL_COLORS.dangerBorder,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorBannerText: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    lineHeight: 16,
    color: ADMIN_APPROVAL_COLORS.dangerText,
  },
  retryBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: ADMIN_APPROVAL_COLORS.white,
    borderWidth: 1,
    borderColor: ADMIN_APPROVAL_COLORS.dangerBorder,
  },
  retryBtnText: {
    fontFamily: Fonts.sansBold,
    fontSize: 11.5,
    color: ADMIN_APPROVAL_COLORS.dangerText,
  },
  appCard: {
    backgroundColor: ADMIN_APPROVAL_COLORS.white,
    borderWidth: 1,
    borderColor: ADMIN_APPROVAL_COLORS.cardBorder,
    borderRadius: 16,
    padding: 15,
    gap: 10,
    ...cardShadow,
  },
  appCardPressed: {
    opacity: 0.92,
    borderColor: ADMIN_APPROVAL_COLORS.primaryGreen,
  },
  appCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  appTitleGroup: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  appBusinessName: {
    fontFamily: Fonts.sansBold,
    fontSize: 15.5,
    lineHeight: 20,
    color: ADMIN_APPROVAL_COLORS.ink,
  },
  appApplicantLine: {
    fontFamily: Fonts.sans,
    fontSize: 12.5,
    lineHeight: 17,
    color: ADMIN_APPROVAL_COLORS.muted,
  },
  statusBadge: {
    flexShrink: 0,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeText: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  metaStack: {
    gap: 5,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metaText: {
    flex: 1,
    minWidth: 0,
    fontFamily: Fonts.sans,
    fontSize: 12,
    color: ADMIN_APPROVAL_COLORS.muted,
  },
  cardDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: ADMIN_APPROVAL_COLORS.subtleDivider,
  },
  appCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
    minWidth: 0,
  },
  dateText: {
    fontFamily: Fonts.sans,
    fontSize: 11.5,
    color: ADMIN_APPROVAL_COLORS.softMuted,
  },
  viewDetailsAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  viewDetailsText: {
    fontFamily: Fonts.sansBold,
    fontSize: 12.5,
    color: ADMIN_APPROVAL_COLORS.primaryGreen,
  },
  pressed: {
    opacity: 0.78,
  },
});
