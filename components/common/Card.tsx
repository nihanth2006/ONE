import React from 'react';
import { Pressable, StyleProp, StyleSheet, View, ViewStyle } from '@/theme/newThemedReactNative';
import {
  BrandPalette,
  GLASS_PALETTE,
  Radii,
  Shadows,
  WebGlassStyle,
} from '@/constants/theme';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  variant?: 'default' | 'elevated' | 'highlighted' | 'dark';
  style?: StyleProp<ViewStyle>;
}

export function Card({
  children,
  onPress,
  variant = 'default',
  style,
}: CardProps) {
  const isDark = variant === 'dark';
  const cardStyles: StyleProp<ViewStyle> = [
    styles.base,
    isDark
      ? WebGlassStyle.darkForest()
      : variant === 'highlighted' || variant === 'elevated'
      ? WebGlassStyle.elevated()
      : WebGlassStyle.card(),
    variant === 'elevated' && Shadows.elevated,
    variant === 'highlighted' && styles.highlighted,
    isDark && styles.dark,
    style,
  ];

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={(state) => [
          cardStyles,
          Boolean((state as any).hovered) && styles.hovered,
          state.pressed && styles.pressed,
        ]}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={cardStyles}>{children}</View>;
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: GLASS_PALETTE.lightGlassBg,
    borderWidth: 1,
    borderColor: '#D5EBCB',
    borderRadius: Radii.xl,
    padding: 15,
    overflow: 'hidden',
    position: 'relative',
    ...Shadows.card,
  },
  highlighted: {
    backgroundColor: GLASS_PALETTE.elevatedGlassBg,
    borderColor: BrandPalette.emeraldBorder,
  },
  dark: {
    backgroundColor: BrandPalette.emerald,
    borderColor: BrandPalette.emeraldDark,
    borderRadius: Radii.xl,
    padding: 18,
  },
  // Hover elevation (web): a 2px lift with a warmer, deeper shadow.
  hovered: {
    transform: [{ translateY: -2 }],
    borderColor: '#BFE3B2',
    ...(typeof document !== 'undefined'
      ? ({ boxShadow: '0 12px 30px rgba(7, 91, 37, 0.10), 0 0 0 1px rgba(8, 123, 46, 0.12)' } as any)
      : null),
  },
  pressed: {
    opacity: 0.94,
    transform: [{ scale: 0.985 }],
  },
});
