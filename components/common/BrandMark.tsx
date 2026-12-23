import React from 'react';
import { StyleSheet, View } from '@/theme/newThemedReactNative';
import NewBrandLogo from '@/components/brand/newBrandLogo';

interface BrandMarkProps {
  light?: boolean;
  size?: 'sm' | 'md';
  centered?: boolean;
}

/**
 * Legacy entry point kept so existing screens compile. It now renders the exact uploaded
 * MA INTI PACHALLU logo asset (never a redrawn or retyped version).
 */
export function BrandMark({ size = 'md', centered = false }: BrandMarkProps) {
  return (
    <View style={[styles.row, centered && styles.centered]}>
      <NewBrandLogo height={size === 'sm' ? 34 : 64} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  centered: { justifyContent: 'center', alignSelf: 'center' },
});
