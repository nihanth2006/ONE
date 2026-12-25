import React from 'react';
import { StyleSheet, View } from '@/theme/newThemedReactNative';
import { LinearGradient } from 'expo-linear-gradient';
import { GlossyGradients } from '@/constants/newGlossyTheme';

/**
 * The single page background for every module (customer, supplier, manufacturer, admin, auth):
 * white that dominates, with two very soft orange glows for the glass-morphism depth.
 * Gradients use only white and orange. Replaces the older per-role illustration canvases.
 */
export function NewGlossyBackground() {
  return (
    <View pointerEvents="none" style={styles.fill} testID="glossy-background">
      <LinearGradient
        colors={GlossyGradients.canvas}
        locations={[0, 0.55, 1]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={styles.fill}
      />
      <View style={[styles.glow, styles.glowTop]} />
      <View style={[styles.glow, styles.glowBottom]} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  glow: { position: 'absolute', width: 340, height: 340, borderRadius: 170, backgroundColor: 'rgba(8, 123, 46, 0.07)' },
  glowTop: { top: -150, right: -110 },
  glowBottom: { bottom: -170, left: -130, backgroundColor: 'rgba(8, 123, 46, 0.05)' },
});
