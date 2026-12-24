import React, { useCallback, useEffect } from 'react';
import { StyleSheet, View } from '@/theme/newThemedReactNative';
import { preloadOfflineJar } from '@/services/newOfflineJarCache';
import NewOfflineScreen from '@/components/common/newOfflineScreen';
import { connectivity, useConnectivity } from '@/services/newConnectivityService';

/**
 * Mounted once in the root layout. It owns the single connectivity listener and, while the internet is
 * down, covers the app with the offline screen. Nothing underneath is unmounted or navigated away, so
 * the current route and any typed input are exactly where the user left them when the connection returns.
 */
export default function NewOfflineOverlay() {
  const state = useConnectivity();

  useEffect(() => {
    // Keep the crying-jar picture in memory while online so it can be shown with no network.
    preloadOfflineJar().catch(() => {});
    connectivity.start();
    return () => connectivity.stop();
  }, []);

  const retry = useCallback(() => {
    connectivity.retry().catch(() => {});
  }, []);

  if (state.status !== 'offline') return null;

  return (
    <View style={styles.cover} testID="offline-overlay">
      <NewOfflineScreen checking={state.checking} lastRetryFailed={state.lastRetryFailed} onRetry={retry} />
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    ...StyleSheet.absoluteFill as object,
    zIndex: 10000,
    elevation: 10000,
    backgroundColor: '#F1FBEA',
  },
});
