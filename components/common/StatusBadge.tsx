import React from 'react';
import { StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import { Fonts, Radii, StatusColors, StatusTone, UltraGlass } from '@/constants/theme';

/** Status is never conveyed by colour alone: every tone carries its own icon. */
const TONE_ICON: Record<StatusTone, React.ComponentProps<typeof Ionicons>['name'] | null> = {
  green: 'checkmark-circle',
  amber: 'time-outline',
  red: 'alert-circle',
  blue: 'information-circle-outline',
  purple: 'ellipse-outline',
  grey: null,
};

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
}

export function StatusBadge({ label, tone = 'green' }: StatusBadgeProps) {
  const palette = StatusColors[tone] ?? StatusColors.green;
  return (
    <View
      style={[
        styles.badge,
        UltraGlass.pill(),
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      {TONE_ICON[tone] ? <Ionicons name={TONE_ICON[tone]!} size={11} color={palette.text} style={styles.icon} /> : null}
      <Text style={[styles.text, { color: palette.text }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    minHeight: 22,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    borderWidth: 1.2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  icon: { marginRight: 4 },
  text: {
    fontFamily: Fonts.sansBold,
    fontSize: 10,
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
});
