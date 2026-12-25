import {
  MIN_CHECK_MS,
  PROBE_TIMEOUT_MS,
  OFFLINE_CONFIRM_MS,
  OFFLINE_RECHECK_MS,
  judgeSnapshot,
  type NetSnapshot,
} from '@/services/newConnectivityRules';

export type ConnectivityState = {
  /** What the UI should show. Starts online so a normal launch never flashes the offline screen. */
  status: 'online' | 'offline';
  /** True while TRY AGAIN is verifying the connection. */
  checking: boolean;
  /** Set after a TRY AGAIN that found no internet; cleared when the user retries again or we recover. */
  lastRetryFailed: boolean;
};

export type ConnectivitySource = {
  /** Subscribe to link changes. Must return an unsubscribe function. */
  subscribe: (cb: (snap: NetSnapshot) => void) => () => void;
  /** Force a fresh reading from the OS / network stack. */
  refresh: () => Promise<NetSnapshot>;
  /** Real round-trip check (true = something answered). */
  probe: () => Promise<boolean>;
};

export type ControllerTimers = {
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (id: unknown) => void;
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (id: unknown) => void;
};

const realTimers: ControllerTimers = {
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (id) => clearTimeout(id as ReturnType<typeof setTimeout>),
  setInterval: (fn, ms) => setInterval(fn, ms),
  clearInterval: (id) => clearInterval(id as ReturnType<typeof setInterval>),
};

/**
 * One controller = one network listener for the whole app. start()/stop() are reference counted so
 * React StrictMode double-mounts or a second consumer can never create a duplicate listener.
 */
export function createConnectivityController(source: ConnectivitySource, timers: ControllerTimers = realTimers) {
  let state: ConnectivityState = { status: 'online', checking: false, lastRetryFailed: false };
  const listeners = new Set<(s: ConnectivityState) => void>();
  let users = 0;
  let unsubscribeSource: (() => void) | null = null;
  let confirmTimer: unknown = null;
  let recheckTimer: unknown = null;
  let retrying = false;
  let probing = false;

  const set = (patch: Partial<ConnectivityState>) => {
    const next = { ...state, ...patch };
    if (next.status === state.status && next.checking === state.checking && next.lastRetryFailed === state.lastRetryFailed) {
      return;
    }
    state = next;
    listeners.forEach((l) => l(state));
  };

  const clearConfirm = () => {
    if (confirmTimer != null) {
      timers.clearTimeout(confirmTimer);
      confirmTimer = null;
    }
  };

  const stopRecheck = () => {
    if (recheckTimer != null) {
      timers.clearInterval(recheckTimer);
      recheckTimer = null;
    }
  };

  const goOnline = () => {
    clearConfirm();
    stopRecheck();
    set({ status: 'online', checking: false, lastRetryFailed: false });
  };

  const startRecheck = () => {
    if (recheckTimer != null) return;
    recheckTimer = timers.setInterval(() => {
      if (state.status !== 'offline' || retrying || probing) return;
      probing = true;
      source
        .probe()
        .then((ok) => {
          if (ok && state.status === 'offline') goOnline();
        })
        .catch(() => {})
        .finally(() => {
          probing = false;
        });
    }, OFFLINE_RECHECK_MS);
  };

  const goOffline = () => {
    clearConfirm();
    set({ status: 'offline' });
    startRecheck();
  };

  /** Offline is confirmed only after it has lasted OFFLINE_CONFIRM_MS; online is applied immediately. */
  const apply = (snap: NetSnapshot) => {
    const verdict = judgeSnapshot(snap);
    if (verdict === 'unknown') return;
    if (verdict === 'online') {
      if (state.status === 'offline') {
        // The OS says we are back. Only trust it if a real request also gets through.
        source
          .probe()
          .then((ok) => {
            if (ok) goOnline();
          })
          .catch(() => {});
      } else {
        clearConfirm();
      }
      return;
    }
    if (state.status === 'offline' || confirmTimer != null) return;
    confirmTimer = timers.setTimeout(() => {
      confirmTimer = null;
      goOffline();
    }, OFFLINE_CONFIRM_MS);
  };

  /** Resolves with the value, or with `fallback` if it takes longer than `ms` (a hung check must never block the UI). */
  const withTimeout = <T,>(promise: Promise<T>, ms: number, fallback: T): Promise<T> =>
    new Promise<T>((resolve) => {
      const id = timers.setTimeout(() => resolve(fallback), ms);
      promise.then(
        (v) => {
          timers.clearTimeout(id);
          resolve(v);
        },
        () => {
          timers.clearTimeout(id);
          resolve(fallback);
        }
      );
    });

  return {
    getState: () => state,
    subscribe(listener: (s: ConnectivityState) => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Reference-counted start: only the first caller attaches the network listener. */
    start() {
      users += 1;
      if (users > 1 || unsubscribeSource) return;
      unsubscribeSource = source.subscribe(apply);
    },
    stop() {
      users = Math.max(0, users - 1);
      if (users > 0) return;
      unsubscribeSource?.();
      unsubscribeSource = null;
      clearConfirm();
      stopRecheck();
    },
    /** For tests / diagnostics: is the single network listener attached? */
    isListening: () => unsubscribeSource != null,
    /**
     * A request failed with a network error. If the failure is real we show the offline screen straight
     * away (no confirm delay); if a probe still succeeds we stay as we are.
     */
    reportRequestFailure() {
      if (state.status === 'offline' || probing) return;
      probing = true;
      source
        .probe()
        .then((ok) => {
          if (!ok) goOffline();
        })
        .catch(() => goOffline())
        .finally(() => {
          probing = false;
        });
    },
    /** TRY AGAIN: refresh, verify with a real request, and only then leave the offline screen. */
    async retry(): Promise<boolean> {
      if (retrying) return state.status === 'online';
      retrying = true;
      const started = Date.now();
      const startedStatus = state.status;
      set({ checking: true, lastRetryFailed: false });
      let online = false;
      try {
        const snap = await withTimeout<NetSnapshot>(source.refresh(), PROBE_TIMEOUT_MS, {
          isConnected: null,
          isInternetReachable: null,
        });
        online = judgeSnapshot(snap) === 'offline' ? false : await withTimeout(source.probe(), PROBE_TIMEOUT_MS + 1000, false);
      } catch {
        online = false;
      }
      const wait = MIN_CHECK_MS - (Date.now() - started);
      if (wait > 0) await new Promise<void>((resolve) => timers.setTimeout(resolve, wait));
      retrying = false;
      if (online) {
        goOnline();
      } else if (startedStatus === 'offline' && state.status === 'online') {
        // The connection came back (and was verified) while this check was running: keep it that way.
        set({ checking: false });
      } else {
        set({ status: 'offline', checking: false, lastRetryFailed: true });
        startRecheck();
      }
      return online || state.status === 'online';
    },
  };
}

export type ConnectivityController = ReturnType<typeof createConnectivityController>;
