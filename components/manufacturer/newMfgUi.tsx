// Small shared building blocks for the redesigned manufacturer screens: page shell, cards, stat tiles, status pills,
// loading / empty / error states, a reason dialog and a refresh-aware data hook.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View } from '@/theme/newThemedReactNative';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Fonts } from '@/constants/theme';
import { TopBar } from '@/components/common/TopBar';
import { Button } from '@/components/common/Button';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';

export const EMERALD = '#075B25';
export const IVORY = '#F1FBEA';

export interface AsyncState<D> { data: D | null; loading: boolean; refreshing: boolean; error: string | null; reload: (isRefresh?: boolean) => Promise<void> }

/** Loads on focus, supports pull-to-refresh, never leaves a stale spinner, and keeps the last good data while retrying. */
export function useAsyncData<D>(loader: () => Promise<D>, deps: ReadonlyArray<unknown> = []): AsyncState<D> {
  const [data, setData] = useState<D | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const reload = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try { const d = await loaderRef.current(); if (alive.current) { setData(d); setError(null); } }
    catch (e: any) { if (alive.current) setError(e?.message ?? 'Could not load this data.'); }
    finally { if (alive.current) { setLoading(false); setRefreshing(false); } }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useFocusEffect(useCallback(() => { void reload(false); }, [reload, ...deps]));
  return { data, loading, refreshing, error, reload };
}

export function MfgPage({ title, showBack = true, children, state, testID, rightAction }: { title?: string; showBack?: boolean; children: React.ReactNode; state?: Pick<AsyncState<any>, 'refreshing' | 'reload'>; testID?: string; rightAction?: React.ReactNode }) {
  return (
    <View style={s.root} testID={testID}>
      <TopBar title={title} showBack={showBack} rightAction={rightAction} />
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        refreshControl={state ? <RefreshControl refreshing={state.refreshing} onRefresh={() => state.reload(true)} tintColor={EMERALD} colors={[EMERALD]} /> : undefined}>
        {children}
      </ScrollView>
    </View>
  );
}

export const Card = ({ children, style, onPress, testID }: { children: React.ReactNode; style?: any; onPress?: () => void; testID?: string }) =>
  onPress ? <Pressable testID={testID} onPress={onPress} style={({ pressed }) => [s.card, style, pressed && { opacity: 0.85 }]}>{children}</Pressable> : <View testID={testID} style={[s.card, style]}>{children}</View>;

export const SectionTitle = ({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) => (
  <View style={s.sectionRow}><Text style={s.sectionTitle}>{children}</Text>{right}</View>
);

export const Hero = ({ kicker, title, sub }: { kicker: string; title: string; sub?: string }) => (
  <View style={s.hero}><Text style={s.kicker}>{kicker}</Text><Text style={s.heroTitle}>{title}</Text>{sub ? <Text style={s.heroSub}>{sub}</Text> : null}</View>
);

export function Stat({ icon, label, value, sub, tone = 'neutral', onPress, testID }: { icon: string; label: string; value: string | number; sub?: string; tone?: 'neutral' | 'alert' | 'good'; onPress?: () => void; testID?: string }) {
  return (
    <Pressable testID={testID} disabled={!onPress} onPress={onPress} style={({ pressed }) => [s.stat, tone === 'alert' && s.statAlert, tone === 'good' && s.statGood, pressed && { opacity: 0.85 }]}>
      <View style={s.statIcon}><Ionicons name={icon as any} size={16} color={tone === 'alert' ? '#9A2A12' : EMERALD} /></View>
      <Text style={s.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={s.statLabel} numberOfLines={2}>{label}</Text>
      {sub ? <Text style={s.statSub} numberOfLines={1}>{sub}</Text> : null}
    </Pressable>
  );
}

export const Grid = ({ children }: { children: React.ReactNode }) => <View style={s.grid}>{children}</View>;

const PILL: Record<string, { bg: string; fg: string }> = {
  good: { bg: '#DDF5D0', fg: '#075B25' }, warn: { bg: '#FFF1C7', fg: '#7A5200' }, bad: { bg: '#FBD9D2', fg: '#9A2A12' }, info: { bg: '#DCEBFA', fg: '#124E87' }, neutral: { bg: '#ECEFEA', fg: '#3F4D43' },
};
export function toneForStatus(status: string | null | undefined): keyof typeof PILL {
  const v = String(status ?? '').toUpperCase();
  if (/(DELIVERED|APPROVED|ACTIVE|ELIGIBLE|PAID|PUBLISHED|COMPLETED|RECEIVED|CONFIRMED|SUCCESS|VERIFIED)/.test(v)) return 'good';
  if (/(REJECT|CANCEL|FAIL|EXPIRED|RECALL|DAMAGE|CLOSED|WASTED|RETURNED)/.test(v)) return 'bad';
  if (/(PENDING|SUBMITTED|NEW|AWAITING|QUOTED|NEGOTIAT|PARTIAL|REQUESTED|RESERVED|ALLOCATED)/.test(v)) return 'warn';
  if (/(DISPATCH|TRANSIT|PREPARING|OUT_FOR)/.test(v)) return 'info';
  return 'neutral';
}
export const Pill = ({ label, tone }: { label: string; tone?: keyof typeof PILL }) => {
  const c = PILL[tone ?? toneForStatus(label)];
  return <View style={[s.pill, { backgroundColor: c.bg }]}><Text style={[s.pillText, { color: c.fg }]}>{label.replace(/_/g, ' ')}</Text></View>;
};

export const Loading = ({ text = 'Loading…' }: { text?: string }) => (
  <View style={s.center} accessibilityLabel={text}><ActivityIndicator color={EMERALD} /><Text style={s.muted}>{text}</Text></View>
);
export const Empty = ({ icon = 'leaf-outline', title, text }: { icon?: string; title: string; text?: string }) => (
  <View style={s.center}><Ionicons name={icon as any} size={30} color={T.mutedText} /><Text style={s.emptyTitle}>{title}</Text>{text ? <Text style={s.muted}>{text}</Text> : null}</View>
);
export const ErrorBox = ({ message, onRetry }: { message: string; onRetry?: () => void }) => (
  <View style={s.errBox}>
    <Ionicons name="alert-circle-outline" size={18} color="#9A2A12" />
    <Text style={s.errText}>{message}</Text>
    {onRetry ? <Pressable onPress={onRetry} hitSlop={8}><Text style={s.retry}>Retry</Text></Pressable> : null}
  </View>
);

export const Row = ({ label, value, bold }: { label: string; value: React.ReactNode; bold?: boolean }) => (
  <View style={s.kv}><Text style={s.kvLabel}>{label}</Text>{typeof value === 'string' || typeof value === 'number' ? <Text style={[s.kvValue, bold && { fontFamily: Fonts.sansBold }]}>{value}</Text> : value}</View>
);

export const Chips = <V extends string>({ options, value, onChange }: { options: ReadonlyArray<{ value: V; label: string }>; value: V; onChange: (v: V) => void }) => (
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
    {options.map((o) => (
      <Pressable key={o.value} onPress={() => onChange(o.value)} style={[s.chip, value === o.value && s.chipOn]} accessibilityRole="button" accessibilityState={{ selected: value === o.value }}>
        <Text style={[s.chipText, value === o.value && s.chipTextOn]}>{o.label}</Text>
      </Pressable>
    ))}
  </ScrollView>
);

export const SearchBox = ({ value, onChange, placeholder = 'Search' }: { value: string; onChange: (v: string) => void; placeholder?: string }) => (
  <View style={s.search}><Ionicons name="search-outline" size={16} color={T.mutedText} /><TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={T.mutedText} style={s.searchInput} autoCapitalize="none" /></View>
);

export const Field = ({ label, value, onChange, placeholder, keyboardType, multiline, error }: { label: string; value: string; onChange: (v: string) => void; placeholder?: string; keyboardType?: any; multiline?: boolean; error?: string | null }) => (
  <View style={{ gap: 4 }}>
    <Text style={s.fieldLabel}>{label}</Text>
    <TextInput value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={T.mutedText} keyboardType={keyboardType} multiline={multiline} style={[s.input, multiline && { minHeight: 70, textAlignVertical: 'top' }, !!error && { borderColor: '#9A2A12' }]} />
    {error ? <Text style={s.fieldError}>{error}</Text> : null}
  </View>
);

/** Confirmation dialog that can also collect a mandatory reason (reject / cancel flows). */
export function ReasonDialog({ visible, title, message, confirmLabel, danger, requireReason = true, busy, onConfirm, onCancel }: { visible: boolean; title: string; message?: string; confirmLabel: string; danger?: boolean; requireReason?: boolean; busy?: boolean; onConfirm: (reason: string) => void; onCancel: () => void }) {
  const [reason, setReason] = useState('');
  useEffect(() => { if (!visible) setReason(''); }, [visible]);
  const tooShort = requireReason && reason.trim().length < 3;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={s.backdrop} onPress={onCancel}>
        <Pressable style={s.dialog} onPress={(e) => e.stopPropagation()}>
          <Text style={s.dialogTitle}>{title}</Text>
          {message ? <Text style={s.muted}>{message}</Text> : null}
          {requireReason ? <TextInput value={reason} onChangeText={setReason} placeholder="Reason (required)" placeholderTextColor={T.mutedText} style={[s.input, { minHeight: 64, textAlignVertical: 'top' }]} multiline /> : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1 }}><Button title="Cancel" variant="secondary" onPress={onCancel} /></View>
            <View style={{ flex: 1 }}><Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} disabled={tooShort || busy} loading={busy} onPress={() => onConfirm(reason.trim())} /></View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export const money = (v: number | null | undefined): string => (v == null || !Number.isFinite(v) ? '—' : `₹${Math.round(v * 100) / 100 === Math.round(v) ? Math.round(v).toLocaleString('en-IN') : v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
export const fmtDate = (iso: string | null | undefined): string => { if (!iso) return '—'; const d = new Date(iso); return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }); };
export const fmtQty = (v: number | null | undefined, unit?: string | null): string => (v == null ? '—' : `${Number(v.toFixed(3)).toLocaleString('en-IN')}${unit ? ` ${unit}` : ''}`);

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: IVORY },
  scroll: { width: '100%', maxWidth: 980, alignSelf: 'center', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 118, gap: 12 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: '#E7E1D2', gap: 8 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  sectionTitle: { fontFamily: Fonts.serif, fontSize: 18, color: T.deepGreen },
  hero: { backgroundColor: EMERALD, borderRadius: 22, padding: 18, gap: 6 },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: '#E8F7DE' },
  heroTitle: { fontFamily: Fonts.serif, fontSize: 24, color: '#FFFFFF' },
  heroSub: { fontFamily: Fonts.sans, fontSize: 12.5, lineHeight: 18, color: '#F1FBEA' },
  stat: { flexGrow: 1, flexBasis: '30%', minWidth: 104, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12, borderWidth: 1, borderColor: '#E7E1D2', gap: 2 },
  statAlert: { borderColor: '#C9482B', backgroundColor: '#FFF6F3' },
  statGood: { borderColor: EMERALD },
  statIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#DDF5D0', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statValue: { fontFamily: Fonts.serif, fontSize: 22, color: T.deepGreen },
  statLabel: { fontFamily: Fonts.sansMedium, fontSize: 11.5, color: T.mutedText },
  statSub: { fontFamily: Fonts.sans, fontSize: 10.5, color: T.mutedText },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  pill: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 999 },
  pillText: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 0.3 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 28 },
  muted: { fontFamily: Fonts.sans, fontSize: 12, color: T.mutedText, textAlign: 'center', lineHeight: 17 },
  emptyTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  errBox: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFF1EC', borderColor: '#C9482B', borderWidth: 1, borderRadius: 14, padding: 12 },
  errText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 12, color: '#7A2410' },
  retry: { fontFamily: Fonts.sansBold, fontSize: 12, color: EMERALD },
  kv: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
  kvLabel: { fontFamily: Fonts.sans, fontSize: 12, color: T.mutedText, flexShrink: 1 },
  kvValue: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: T.deepGreen, textAlign: 'right', flexShrink: 1 },
  chip: { paddingHorizontal: 13, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: '#BFE3B2', backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: EMERALD, borderColor: EMERALD },
  chipText: { fontFamily: Fonts.sansMedium, fontSize: 12, color: T.deepGreen },
  chipTextOn: { color: '#FFFFFF' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#BFE3B2', paddingHorizontal: 12, height: 42 },
  searchInput: { flex: 1, fontFamily: Fonts.sans, fontSize: 13, color: T.deepGreen },
  fieldLabel: { fontFamily: Fonts.sansMedium, fontSize: 12, color: T.deepGreen },
  input: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#BFE3B2', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, fontFamily: Fonts.sans, fontSize: 13.5, color: T.deepGreen },
  fieldError: { fontFamily: Fonts.sans, fontSize: 11, color: '#9A2A12' },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  dialog: { width: '100%', maxWidth: 420, backgroundColor: '#FFFFFF', borderRadius: 20, padding: 18, gap: 12 },
  dialogTitle: { fontFamily: Fonts.serif, fontSize: 19, color: T.deepGreen },
});
