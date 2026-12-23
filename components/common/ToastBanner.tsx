import React, { useEffect } from 'react';
import { StyleSheet, Text } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  BrandPalette,
  Fonts,
  Radii,
  Shadows,
} from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';

export function ToastBanner() {
  const toastMessage = useAppStore((s) => s.toastMessage);
  const toastTone = useAppStore((s) => s.toastTone);
  const clearToast = useAppStore((s) => s.clearToast);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => {
      clearToast();
    }, toastTone === 'error' ? 3600 : 2400);
    return () => clearTimeout(timer);
  }, [toastMessage, toastTone, clearToast]);

  if (!toastMessage) return null;

  const isError = toastTone === 'error';
  const isInfo = toastTone === 'info';
  const iconName = isError ? 'alert-circle' : isInfo ? 'information-circle' : 'checkmark-circle';
  const iconColor = isError ? '#FFFFFF' : isInfo ? '#DDF5D0' : '#7BE08F';
  const borderColor = isError
    ? 'rgba(191, 227, 178, 0.45)'
    : isInfo
    ? 'rgba(191, 227, 178, 0.4)'
    : 'rgba(255, 255, 255, 0.14)';

  return (
    <Animated.View
      entering={FadeInDown.duration(220)}
      exiting={FadeOutDown.duration(180)}
      accessibilityRole="alert"
      style={[
        styles.toast,
        { bottom: Math.max(insets.bottom, 16) + 78, borderColor },
      ]}
      pointerEvents="none"
    >
      <Ionicons name={iconName} size={18} color={iconColor} />
      <Text style={styles.text} numberOfLines={2}>
        {toastMessage}
      </Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    maxWidth: 428,
    alignSelf: 'center',
    minHeight: 46,
    borderRadius: Radii.pill,
    backgroundColor: '#173B22',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    zIndex: 120,
    overflow: 'hidden',
    ...Shadows.toast,
  },
  text: {
    flex: 1,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    color: '#FFFFFF',
  },
});
