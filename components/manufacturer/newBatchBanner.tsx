import React from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Burgundy, Fonts, Radii, WebGlassStyle } from '@/constants/theme';
import { FrostedBackdrop } from '@/components/common/FrostedBackdrop';
import { StatusBadge } from '@/components/common/StatusBadge';

export interface NewBatchBannerProps {
  batchCode: string;
  pickleName: string;
  statusLabel: string;
  /** null = not entered yet */
  plannedKg: number | null;
  heading?: string;
  /** Extra "label: value" rows (for example Preservation: Completed). */
  extra?: { label: string; value: string }[];
}

/** The batch identity card shown at the top of every production step so the batch id is always visible. */
export default function NewBatchBanner({ batchCode, pickleName, statusLabel, plannedKg, heading = 'NEW PRODUCTION BATCH', extra }: NewBatchBannerProps) {
  const tone = statusLabel === 'Draft' ? 'amber' : statusLabel === 'Cancelled' ? 'red' : 'green';
  return (
    <View style={[styles.card, WebGlassStyle.elevated(22)]} testID="batch-banner">
      <FrostedBackdrop intensity={26} variant="elevated" highlightOpacity={0.22} />
      <Text style={styles.kicker}>{heading}</Text>
      <View style={styles.row}>
        <Text style={styles.label}>Batch ID</Text>
        <Text style={styles.code} testID="batch-banner-code">{batchCode}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Pickle</Text>
        <Text style={styles.value} numberOfLines={2}>{pickleName}</Text>
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Status</Text>
        <StatusBadge label={statusLabel} tone={tone as any} />
      </View>
      <View style={styles.row}>
        <Text style={styles.label}>Planned Production</Text>
        <Text style={styles.value}>{plannedKg != null && plannedKg > 0 ? `${plannedKg} KG` : 'Not entered yet'}</Text>
      </View>
      {(extra ?? []).map((e) => (
        <View key={e.label} style={styles.row}>
          <Text style={styles.label}>{e.label}</Text>
          <Text style={styles.value}>{e.value}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: Burgundy.glassElevated, borderWidth: 1, borderColor: Burgundy.glassBorderStrong, borderRadius: Radii.xl, padding: 16, gap: 8, overflow: 'hidden', position: 'relative' },
  kicker: { fontFamily: Fonts.sansBold, fontSize: 10, letterSpacing: 1.1, color: Burgundy.goldLight },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  label: { fontFamily: Fonts.sans, fontSize: 12, color: Burgundy.creamMuted },
  code: { fontFamily: Fonts.sansBold, fontSize: 16, color: Burgundy.goldLight, letterSpacing: 0.5 },
  value: { fontFamily: Fonts.sansBold, fontSize: 13, color: Burgundy.cream, flexShrink: 1, textAlign: 'right' },
});
