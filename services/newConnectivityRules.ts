/**
 * Pure connectivity rules (no React, no native modules) so they can be unit tested.
 *
 * NetInfo reports two flags:
 *  - isConnected: the device has a network link (Wi-Fi / mobile). Can be null while unknown.
 *  - isInternetReachable: the internet can actually be reached. Can be null while unknown.
 * A link alone does not mean the internet works, and "unknown" must never flash the offline screen.
 */

export type NetSnapshot = {
  isConnected: boolean | null | undefined;
  isInternetReachable: boolean | null | undefined;
};

/** Offline must persist this long before the screen appears (ignores Wi-Fi <-> mobile hand-over blips). */
export const OFFLINE_CONFIRM_MS = 1500;
/** While the offline screen is showing, silently re-check this often. */
export const OFFLINE_RECHECK_MS = 6000;
/** The TRY AGAIN spinner is shown for at least this long so the check is visible. */
export const MIN_CHECK_MS = 700;
/** A reachability probe that takes longer than this counts as "unreachable". */
export const PROBE_TIMEOUT_MS = 6000;

export type ConnectivityVerdict = 'online' | 'offline' | 'unknown';

export function judgeSnapshot(snap: NetSnapshot): ConnectivityVerdict {
  if (snap.isConnected === false) return 'offline';
  if (snap.isInternetReachable === false) return 'offline';
  if (snap.isConnected === true) return 'online'; // reachable === true or still unknown (null)
  if (snap.isInternetReachable === true) return 'online';
  return 'unknown'; // both null/undefined: keep whatever we showed before
}

/** Health URL used to confirm that the internet (our backend host) is really reachable. */
export function buildReachabilityUrl(supabaseUrl: string | undefined | null): string | null {
  const base = (supabaseUrl ?? '').trim().replace(/\/+$/, '');
  if (!base.startsWith('http')) return null;
  return `${base}/auth/v1/health`;
}

/** Any HTTP answer (even 401/404/5xx) proves the network path works; only a thrown error means offline. */
export function reachabilityTest(response: { status: number } | null | undefined): boolean {
  return Boolean(response) && typeof response?.status === 'number' && response.status > 0;
}

/** Messages shown on the offline screen (single source of truth for UI and tests). */
export const OFFLINE_COPY = {
  oops: 'OOPS!',
  title: 'NO INTERNET CONNECTION',
  message:
    'Looks like your pickle journey has lost its connection. Please check your internet and try again.',
  button: 'TRY AGAIN',
  checking: 'Checking your connection…',
  stillOffline: 'Still no connection. Please check your Wi-Fi or mobile data.',
} as const;
