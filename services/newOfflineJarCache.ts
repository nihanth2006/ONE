import { Platform, type ImageSourcePropType } from '@/theme/newThemedReactNative';
import { getOfflineJarSource } from '@/constants/newBrandAssets';

/**
 * The offline screen must be able to draw its picture with no network at all.
 * - Native (Android/iOS): the picture is bundled inside the app, nothing to do.
 * - Web: the picture is a file the browser downloads from the server, so it is fetched once while the
 *   app is online and kept in memory as a blob URL that keeps working offline.
 */
let cachedWebUri: string | null = null;
let inFlight: Promise<void> | null = null;

/** On web the bundler hands back `{ uri }`; on native it is an opaque asset id (nothing to download). */
export function webUriOf(source: ImageSourcePropType): string | null {
  if (source && typeof source === 'object' && !Array.isArray(source) && typeof (source as { uri?: unknown }).uri === 'string') {
    return (source as { uri: string }).uri;
  }
  return null;
}

export function preloadOfflineJar(): Promise<void> {
  if (Platform.OS !== 'web' || cachedWebUri) return Promise.resolve();
  if (inFlight) return inFlight;
  inFlight = (async () => {
    try {
      const uri = webUriOf(getOfflineJarSource());
      if (!uri || typeof fetch === 'undefined' || typeof URL === 'undefined') return;
      const response = await fetch(uri);
      if (!response.ok) return;
      cachedWebUri = URL.createObjectURL(await response.blob());
    } catch {
      // Best effort: without the cache the screen simply loads the picture normally.
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function getOfflineJarDisplaySource(): ImageSourcePropType {
  return cachedWebUri ? { uri: cachedWebUri } : getOfflineJarSource();
}
