import React, { useEffect, useRef } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from '@/theme/newThemedReactNative';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '@/constants/theme';
import { OfflineJarAspect } from '@/constants/newBrandAssets';
import { getOfflineJarDisplaySource } from '@/services/newOfflineJarCache';
import { OFFLINE_COPY } from '@/services/newConnectivityRules';

type Props = {
  checking: boolean;
  lastRetryFailed: boolean;
  onRetry: () => void;
};

/**
 * Full-screen "No internet" view. It is rendered as an overlay on top of the app (see
 * newOfflineOverlay) so the screens underneath stay mounted and keep their state and typed input.
 */
export default function NewOfflineScreen({ checking, lastRetryFailed, onRetry }: Props) {
  const insets = useSafeAreaInsets();
  const bob = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [bob]);

  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -6] });

  return (
    <View
      style={[styles.root, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 16) + 8 }]}
      testID="offline-screen"
      accessibilityRole="alert"
      accessibilityLiveRegion="assertive"
    >
      <View style={styles.content}>
        <Animated.View style={[styles.artWrap, { transform: [{ translateY }] }]}>
          <Image
            source={getOfflineJarDisplaySource()}
            style={styles.art}
            resizeMode="cover"
            accessibilityLabel="A crying terracotta pickle jar"
            testID="offline-jar-image"
          />
        </Animated.View>

        <View style={styles.textBlock}>
          <Text style={styles.oops} testID="offline-oops">{OFFLINE_COPY.oops}</Text>
          <Text style={styles.title} testID="offline-title">{OFFLINE_COPY.title}</Text>
          <Text style={styles.message} testID="offline-message">{OFFLINE_COPY.message}</Text>
          <Text
            style={[styles.status, !checking && !lastRetryFailed && styles.statusHidden]}
            testID="offline-status"
            accessibilityLiveRegion="polite"
          >
            {checking ? OFFLINE_COPY.checking : lastRetryFailed ? OFFLINE_COPY.stillOffline : ' '}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={onRetry}
        disabled={checking}
        accessibilityRole="button"
        accessibilityLabel={OFFLINE_COPY.button}
        accessibilityState={{ disabled: checking, busy: checking }}
        testID="offline-try-again"
        style={({ pressed }) => [styles.button, checking && styles.buttonBusy, pressed && !checking && styles.buttonPressed]}
      >
        {checking ? (
          <ActivityIndicator color="#FFFFFF" testID="offline-spinner" />
        ) : (
          <Text style={styles.buttonText}>{OFFLINE_COPY.button}</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F1FBEA',
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
  },
  content: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  artWrap: {
    width: '100%',
    maxWidth: 340,
    aspectRatio: OfflineJarAspect,
    borderRadius: 28,
    backgroundColor: '#FFFFFF',
    ...Platform.select({
      web: { boxShadow: '0px 14px 34px rgba(23, 59, 34, 0.22)' } as object,
      default: {
        shadowColor: '#173B22',
        shadowOffset: { width: 0, height: 12 },
        shadowOpacity: 0.2,
        shadowRadius: 22,
        elevation: 8,
      },
    }),
  },
  art: { width: '100%', height: '100%', borderRadius: 28 },
  textBlock: { width: '100%', marginTop: 28 },
  oops: {
    fontFamily: Fonts.serif,
    fontSize: 30,
    lineHeight: 36,
    color: '#075B25',
    letterSpacing: 0.5,
  },
  title: {
    fontFamily: Fonts.sansBold,
    fontSize: 22,
    lineHeight: 28,
    color: '#0D3B1A',
    letterSpacing: 0.4,
    marginTop: 2,
  },
  message: {
    fontFamily: Fonts.sans,
    fontSize: 15,
    lineHeight: 22,
    color: '#3F5B47',
    marginTop: 10,
  },
  status: {
    fontFamily: Fonts.sansMedium,
    fontSize: 13,
    lineHeight: 18,
    color: '#8A4B00',
    marginTop: 12,
    minHeight: 18,
  },
  statusHidden: { opacity: 0 },
  button: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#0B7A2C',
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { boxShadow: '0px 8px 18px rgba(8, 123, 46, 0.32)', cursor: 'pointer' } as object,
      default: {
        shadowColor: '#087B2E',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.3,
        shadowRadius: 12,
        elevation: 5,
      },
    }),
  },
  buttonBusy: { backgroundColor: '#3E9A5C' },
  buttonPressed: { backgroundColor: '#075B25', transform: [{ scale: 0.99 }] },
  buttonText: {
    fontFamily: Fonts.sansBold,
    fontSize: 16,
    letterSpacing: 1.2,
    color: '#FFFFFF',
  },
});
