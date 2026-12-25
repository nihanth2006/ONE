import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';
import { Platform } from '@/theme/newThemedReactNative';
import { createConnectivityController, type ConnectivityState } from '@/services/newConnectivityController';
import { onNetworkFailure } from '@/services/newNetworkFailureBus';
import { PROBE_TIMEOUT_MS, buildReachabilityUrl, reachabilityTest } from '@/services/newConnectivityRules';

const reachabilityUrl = buildReachabilityUrl(
  process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL
);

// Point NetInfo's own internet check at our backend host (no third-party domain, CORS-safe on web).
if (reachabilityUrl) {
  NetInfo.configure({
    reachabilityUrl,
    reachabilityMethod: 'HEAD',
    reachabilityTest: async (response) => reachabilityTest(response),
    reachabilityShortTimeout: 5 * 1000,
    reachabilityLongTimeout: 30 * 1000,
    reachabilityRequestTimeout: 10 * 1000,
  });
}

const isWeb = Platform.OS === 'web' && typeof window !== 'undefined' && typeof navigator !== 'undefined';

/** In a browser, navigator.onLine === false is authoritative: NetInfo's web state would still say "connected". */
const toSnapshot = (s: NetInfoState) =>
  isWeb && navigator.onLine === false
    ? { isConnected: false, isInternetReachable: false }
    : { isConnected: s.isConnected, isInternetReachable: s.isInternetReachable };

/** A real round trip: any HTTP answer means the internet works; a thrown error or timeout means it does not. */
async function probeInternet(): Promise<boolean> {
  const url = reachabilityUrl ?? 'https://clients3.google.com/generate_204';
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = setTimeout(() => controller?.abort(), PROBE_TIMEOUT_MS);
  try {
    const separator = url.includes('?') ? '&' : '?';
    await fetch(`${url}${separator}_=${Date.now()}`, {
      method: 'HEAD',
      mode: 'no-cors',
      cache: 'no-store',
      signal: controller?.signal,
    });
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const connectivity = createConnectivityController({
  subscribe: (cb) => {
    const stopNetInfo = NetInfo.addEventListener((s) => cb(toSnapshot(s)));
    // Browsers only report a lost connection through NetInfo after its slow reachability fetch, so the
    // browser's own online/offline events are added to this same subscription for an instant reaction.
    if (isWeb) {
      const onOffline = () => cb({ isConnected: false, isInternetReachable: false });
      const onOnline = () => cb({ isConnected: true, isInternetReachable: null });
      window.addEventListener('offline', onOffline);
      window.addEventListener('online', onOnline);
      return () => {
        stopNetInfo();
        window.removeEventListener('offline', onOffline);
        window.removeEventListener('online', onOnline);
      };
    }
    return stopNetInfo;
  },
  refresh: async () => toSnapshot(await NetInfo.refresh()),
  probe: probeInternet,
});

// Requests that die with a network error ask the controller to verify the connection right away.
onNetworkFailure(() => connectivity.reportRequestFailure());

export function useConnectivity(): ConnectivityState {
  return useSyncExternalStore(
    (listener) => connectivity.subscribe(listener),
    () => connectivity.getState(),
    () => connectivity.getState()
  );
}
