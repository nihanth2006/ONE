// Shop Owner shared UI: live reload hook, status badge, progress strip and request card. Reuses the manufacturer design system (mint background, deep green, white rounded cards).
import React, { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Fonts } from '@/constants/theme';
import { ManufacturerDesignTokens as T } from '@/components/manufacturer/newManufacturerThemeTokens';
import { Card, Pill, Row, fmtDate, money } from '@/components/manufacturer/newMfgUi';
import { supabase } from '@/lib/supabase';
import { PROGRESS_STEPS, progressIndex, shopStatusLabel, shopStatusTone } from '@/services/newShopOwnerRules';
import { packetLabel } from '@/services/newPacketConversion';
import type { ShopRequest } from '@/services/newMfgRedesignService';

/** Calls `reload` whenever one of the tables changes (Supabase Realtime). RLS decides which rows the signed-in user is told about. */
export function useRealtimeReload(tables: string[], reload: () => void): void {
  const ref = useRef(reload);
  ref.current = reload;
  const key = tables.join(',');
  useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const bump = () => { if (timer) clearTimeout(timer); timer = setTimeout(() => ref.current(), 250); };
    let ch = client.channel(`shop-live-${key}-${Math.random().toString(36).slice(2, 8)}`);
    for (const table of tables) ch = ch.on('postgres_changes' as any, { event: '*', schema: 'public', table }, bump);
    ch.subscribe();
    return () => { if (timer) clearTimeout(timer); void client.removeChannel(ch); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

const TONE_TO_PILL = { wait: 'warn', info: 'info', good: 'good', bad: 'bad', muted: 'neutral' } as const;
export const ShopStatusBadge = ({ status }: { status: string }) => <Pill label={shopStatusLabel(status)} tone={TONE_TO_PILL[shopStatusTone(status)]} />;

/** Submitted → Approved → Preparing → Dispatched → Fulfilled. Rejected / cancelled requests show no strip. */
export function ProgressStrip({ status }: { status: string }) {
  if (status === 'REJECTED' || status === 'CANCELLED') return null;
  const at = progressIndex(status);
  return (
    <View style={st.steps} accessibilityLabel={`Progress: ${shopStatusLabel(status)}`}>
      {PROGRESS_STEPS.map((s, i) => (
        <View key={s} style={[st.step, i <= at && st.stepOn]}><Text style={[st.stepText, i <= at && { color: '#FFFFFF' }]}>{s === 'SUBMITTED' ? 'Sent' : shopStatusLabel(s).replace('Being prepared', 'Preparing').replace('On the way', 'Dispatched')}</Text></View>
      ))}
    </View>
  );
}

export function RequestCard({ r, onPress, showShop = false }: { r: ShopRequest; onPress?: () => void; showShop?: boolean }) {
  const kg = r.items.reduce((s, i) => s + ((i.packetsApproved || i.packetsRequested) * i.packetGrams) / 1000, 0);
  return (
    <Card onPress={onPress} testID={`shop-request-${r.requestNo}`}>
      <View style={st.head}><Text style={st.title}>{r.requestNo}</Text><ShopStatusBadge status={r.status} /></View>
      <Text style={st.muted}>{showShop ? `${r.shopName} · ` : ''}{r.manufacturerName ? `${r.manufacturerName} · ` : ''}{fmtDate(r.createdAt)}</Text>
      {r.items.map((i) => (
        <Text key={i.id} style={st.line}>{i.productName} · {i.packetsRequested} × {packetLabel(i.packetGrams)} · batch {i.batchCode}</Text>
      ))}
      <ProgressStrip status={r.status} />
      <Row label={`Total · ${Number(kg.toFixed(3))} kg`} value={money(r.totalAmount)} bold />
      {r.status === 'REVISION_REQUESTED' ? <Text style={st.action}>The manufacturer suggested a different quantity. Tap to review.</Text> : null}
      {r.status === 'DISPATCHED' ? <Text style={st.action}>Dispatched. Tap to confirm what you received.</Text> : null}
      {r.status === 'REJECTED' && r.decisionReason ? <Text style={st.bad}>Reason: {r.decisionReason}</Text> : null}
      {r.hasDiscrepancy ? <Text style={st.bad}>Delivery discrepancy recorded.</Text> : null}
    </Card>
  );
}

export const LinkRow = ({ icon, title, sub, onPress, testID }: { icon: string; title: string; sub?: string; onPress: () => void; testID?: string }) => (
  <Pressable onPress={onPress} style={st.link} accessibilityRole="button" accessibilityLabel={title} testID={testID}>
    <View style={{ flex: 1 }}><Text style={st.linkTitle}>{title}</Text>{sub ? <Text style={st.muted}>{sub}</Text> : null}</View>
    <Text style={st.chev}>›</Text>
  </Pressable>
);

export const st = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  muted: { fontFamily: Fonts.sans, fontSize: 11.5, color: T.mutedText, lineHeight: 16 },
  line: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: T.deepGreen },
  action: { fontFamily: Fonts.sansBold, fontSize: 12, color: '#124E87' },
  bad: { fontFamily: Fonts.sansMedium, fontSize: 12, color: '#9A2A12' },
  steps: { flexDirection: 'row', gap: 4 },
  step: { flex: 1, paddingVertical: 5, borderRadius: 8, backgroundColor: '#ECEFEA', alignItems: 'center' },
  stepOn: { backgroundColor: '#075B25' },
  stepText: { fontFamily: Fonts.sansBold, fontSize: 9.5, color: '#3F4D43' },
  link: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#EEF3EA' },
  linkTitle: { fontFamily: Fonts.sansBold, fontSize: 14, color: T.deepGreen },
  chev: { fontFamily: Fonts.sansBold, fontSize: 22, color: T.mutedText },
});
