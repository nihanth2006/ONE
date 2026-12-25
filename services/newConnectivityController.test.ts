import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createConnectivityController,
  type ConnectivitySource,
  type ControllerTimers,
} from './newConnectivityController';
import {
  MIN_CHECK_MS,
  OFFLINE_CONFIRM_MS,
  OFFLINE_COPY,
  OFFLINE_RECHECK_MS,
  PROBE_TIMEOUT_MS,
  buildReachabilityUrl,
  judgeSnapshot,
  reachabilityTest,
  type NetSnapshot,
} from './newConnectivityRules';
import { emitNetworkFailure, isNetworkFetchError, onNetworkFailure } from './newNetworkFailureBus';

/** Manual clock so tests never wait for real time. */
function fakeTimers() {
  let now = 0;
  let seq = 0;
  const pending = new Map<number, { at: number; fn: () => void; every?: number }>();
  const timers: ControllerTimers = {
    setTimeout: (fn, ms) => {
      pending.set(++seq, { at: now + ms, fn });
      return seq;
    },
    clearTimeout: (id) => void pending.delete(id as number),
    setInterval: (fn, ms) => {
      pending.set(++seq, { at: now + ms, fn, every: ms });
      return seq;
    },
    clearInterval: (id) => void pending.delete(id as number),
  };
  const advance = async (ms: number) => {
    const end = now + ms;
    for (;;) {
      const due = [...pending.entries()].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, t] = due;
      now = t.at;
      if (t.every) t.at += t.every;
      else pending.delete(id);
      t.fn();
      await new Promise((r) => setImmediate(r));
    }
    now = end;
    await new Promise((r) => setImmediate(r));
  };
  return { timers, advance, pendingCount: () => pending.size };
}

const settle = () => new Promise<void>((r) => setImmediate(r));

function fakeSource(initialProbe = true) {
  let emit: ((s: NetSnapshot) => void) | null = null;
  let subscribeCalls = 0;
  let unsubscribeCalls = 0;
  const net = { probeOk: initialProbe, refresh: { isConnected: true, isInternetReachable: true } as NetSnapshot, probes: 0 };
  const source: ConnectivitySource = {
    subscribe: (cb) => {
      subscribeCalls += 1;
      emit = cb;
      return () => {
        unsubscribeCalls += 1;
        emit = null;
      };
    },
    refresh: async () => net.refresh,
    probe: async () => {
      net.probes += 1;
      return net.probeOk;
    },
  };
  return {
    source,
    net,
    send: (s: NetSnapshot) => emit?.(s),
    counts: () => ({ subscribeCalls, unsubscribeCalls }),
  };
}

const ONLINE: NetSnapshot = { isConnected: true, isInternetReachable: true };
const OFFLINE: NetSnapshot = { isConnected: false, isInternetReachable: false };
const NO_INTERNET: NetSnapshot = { isConnected: true, isInternetReachable: false };

test('judgeSnapshot handles connected, unreachable and unknown (null) states', () => {
  assert.equal(judgeSnapshot(ONLINE), 'online');
  assert.equal(judgeSnapshot(OFFLINE), 'offline');
  assert.equal(judgeSnapshot(NO_INTERNET), 'offline', 'Wi-Fi without internet is offline');
  assert.equal(judgeSnapshot({ isConnected: true, isInternetReachable: null }), 'online', 'reachability still unknown');
  assert.equal(judgeSnapshot({ isConnected: null, isInternetReachable: null }), 'unknown');
  assert.equal(judgeSnapshot({ isConnected: undefined, isInternetReachable: undefined }), 'unknown');
  assert.equal(judgeSnapshot({ isConnected: false, isInternetReachable: null }), 'offline');
});

test('reachability helpers: backend health URL and "any HTTP answer is reachable"', () => {
  assert.equal(buildReachabilityUrl('https://abc.supabase.co/'), 'https://abc.supabase.co/auth/v1/health');
  assert.equal(buildReachabilityUrl(''), null);
  assert.equal(buildReachabilityUrl(undefined), null);
  assert.equal(reachabilityTest({ status: 200 }), true);
  assert.equal(reachabilityTest({ status: 401 }), true);
  assert.equal(reachabilityTest({ status: 503 }), true);
  assert.equal(reachabilityTest(null), false);
});

test('copy matches the requested wording exactly', () => {
  assert.equal(OFFLINE_COPY.oops, 'OOPS!');
  assert.equal(OFFLINE_COPY.title, 'NO INTERNET CONNECTION');
  assert.equal(
    OFFLINE_COPY.message,
    'Looks like your pickle journey has lost its connection. Please check your internet and try again.'
  );
  assert.equal(OFFLINE_COPY.button, 'TRY AGAIN');
});

test('1. app opens online: stays online, no offline screen', async () => {
  const f = fakeSource();
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(ONLINE);
  await t.advance(10_000);
  assert.equal(c.getState().status, 'online');
  c.stop();
});

test('2. internet drops: offline screen appears after the confirm delay, not instantly', async () => {
  const f = fakeSource();
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS - 100);
  assert.equal(c.getState().status, 'online');
  await t.advance(200);
  assert.equal(c.getState().status, 'offline');
  c.stop();
});

test('7a. a short blip (Wi-Fi to mobile hand-over) never shows the offline screen', async () => {
  const f = fakeSource();
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  const seen: string[] = [];
  c.subscribe((s) => seen.push(s.status));
  c.start();
  f.send(OFFLINE);
  await t.advance(400);
  f.send(ONLINE);
  await t.advance(5000);
  assert.deepEqual(seen, []);
  assert.equal(c.getState().status, 'online');
  c.stop();
});

test('wifi connected but no internet shows offline; unknown (null) flags never flip the state', async () => {
  const f = fakeSource();
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send({ isConnected: null, isInternetReachable: null });
  await t.advance(5000);
  assert.equal(c.getState().status, 'online');
  f.send(NO_INTERNET);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  assert.equal(c.getState().status, 'offline');
  f.send({ isConnected: null, isInternetReachable: null });
  await t.advance(100);
  assert.equal(c.getState().status, 'offline', 'unknown does not dismiss the offline screen');
  c.stop();
});

test('3. TRY AGAIN without internet: shows checking, then stays offline with a message', async () => {
  const f = fakeSource(false);
  f.net.refresh = OFFLINE;
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  const p = c.retry();
  await settle();
  assert.equal(c.getState().checking, true);
  await t.advance(MIN_CHECK_MS + 50);
  const result = await p;
  assert.equal(result, false);
  assert.deepEqual(c.getState(), { status: 'offline', checking: false, lastRetryFailed: true });
  c.stop();
});

test('TRY AGAIN: link says connected but the real request fails, so it stays offline', async () => {
  const f = fakeSource(false);
  f.net.refresh = ONLINE;
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(NO_INTERNET);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  const p = c.retry();
  await settle();
  await t.advance(MIN_CHECK_MS + 50);
  assert.equal(await p, false);
  assert.equal(c.getState().status, 'offline');
  c.stop();
});

test('4/5. internet returns: offline screen goes away automatically, same screen preserved (no navigation involved)', async () => {
  const f = fakeSource(true);
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  assert.equal(c.getState().status, 'offline');
  f.send(ONLINE);
  await t.advance(50);
  assert.equal(c.getState().status, 'online');
  c.stop();
});

test('an "online" event is not trusted until a real request succeeds', async () => {
  const f = fakeSource(false);
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  f.send(ONLINE);
  await t.advance(50);
  assert.equal(c.getState().status, 'offline');
  f.net.probeOk = true;
  await t.advance(OFFLINE_RECHECK_MS + 50);
  assert.equal(c.getState().status, 'online', 'background re-check recovers by itself');
  c.stop();
});

test('TRY AGAIN with internet restored: dismisses the offline screen', async () => {
  const f = fakeSource(true);
  f.net.refresh = ONLINE;
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  const p = c.retry();
  await settle();
  await t.advance(MIN_CHECK_MS + 50);
  assert.equal(await p, true);
  assert.deepEqual(c.getState(), { status: 'online', checking: false, lastRetryFailed: false });
  c.stop();
});

test('7b. repeated retry presses do not stack checks; repeated flaps give one offline entry', async () => {
  const f = fakeSource(false);
  f.net.refresh = OFFLINE;
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  const seen: string[] = [];
  c.subscribe((s) => seen.push(`${s.status}/${s.checking}`));
  c.start();
  for (let i = 0; i < 5; i += 1) {
    f.send(OFFLINE);
    await t.advance(100);
  }
  await t.advance(OFFLINE_CONFIRM_MS);
  assert.equal(seen.filter((s) => s === 'offline/false').length, 1);
  const before = f.net.probes;
  const a = c.retry();
  const b = c.retry();
  const d = c.retry();
  await settle();
  await t.advance(MIN_CHECK_MS + 50);
  await Promise.all([a, b, d]);
  assert.equal(f.net.probes - before <= 1, true, 'only one check ran');
  c.stop();
});

test('single listener: start/stop are reference counted and clean up timers', async () => {
  const f = fakeSource();
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  c.start();
  c.start();
  assert.equal(f.counts().subscribeCalls, 1);
  c.stop();
  assert.equal(c.isListening(), true);
  c.stop();
  c.stop();
  assert.equal(c.isListening(), false);
  assert.equal(f.counts().unsubscribeCalls, 1);
  f.send(OFFLINE); // listener removed: ignored
  assert.equal(t.pendingCount(), 0);
  c.start();
  assert.equal(f.counts().subscribeCalls, 2, 'can be started again after a full stop');
  c.stop();
});

test('stopping while offline clears the background re-check timer', async () => {
  const f = fakeSource();
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  assert.equal(c.getState().status, 'offline');
  c.stop();
  assert.equal(t.pendingCount(), 0);
});

test('6. a request fails with a network error: verified, then offline screen shown; input stays (no unmount)', async () => {
  const f = fakeSource(false);
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  c.reportRequestFailure();
  await t.advance(10);
  assert.equal(c.getState().status, 'offline');
  c.stop();
});

test('6b. a failed request while the internet still works (server hiccup) does not show offline', async () => {
  const f = fakeSource(true);
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  c.reportRequestFailure();
  await t.advance(10);
  assert.equal(c.getState().status, 'online');
  c.stop();
});

test('network failure bus: only real network errors are reported, listeners clean up', () => {
  assert.equal(isNetworkFetchError(new TypeError('Failed to fetch')), true);
  assert.equal(isNetworkFetchError(new TypeError('Network request failed')), true);
  const abort = new Error('x');
  abort.name = 'AbortError';
  assert.equal(isNetworkFetchError(abort), false);
  assert.equal(isNetworkFetchError(new Error('Invalid login credentials')), false);
  assert.equal(isNetworkFetchError(null), false);
  let hits = 0;
  const off = onNetworkFailure(() => {
    hits += 1;
  });
  emitNetworkFailure();
  off();
  emitNetworkFailure();
  assert.equal(hits, 1);
});

test('a hung refresh() cannot freeze TRY AGAIN: it times out and the real probe decides', async () => {
  const f = fakeSource(true);
  f.source.refresh = () => new Promise<NetSnapshot>(() => {}); // never resolves
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  const p = c.retry();
  await settle();
  assert.equal(c.getState().checking, true);
  await t.advance(PROBE_TIMEOUT_MS + MIN_CHECK_MS + 100);
  assert.equal(await p, true);
  assert.equal(c.getState().status, 'online');
  assert.equal(c.getState().checking, false);
  c.stop();
});

test('connection recovers by itself while TRY AGAIN is still checking: stays online, no stale "offline" flip', async () => {
  const f = fakeSource(true);
  let releaseRefresh: (s: NetSnapshot) => void = () => {};
  f.source.refresh = () => new Promise<NetSnapshot>((r) => { releaseRefresh = r; });
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  f.send(OFFLINE);
  await t.advance(OFFLINE_CONFIRM_MS + 50);
  const p = c.retry();
  await settle();
  f.send(ONLINE); // the OS reports recovery and a real probe confirms it
  await t.advance(50);
  assert.equal(c.getState().status, 'online');
  f.net.probeOk = false; // a flaky probe in the retry must not push us back offline
  releaseRefresh(ONLINE);
  await settle();
  await t.advance(MIN_CHECK_MS + 50);
  await p;
  assert.equal(c.getState().status, 'online');
  assert.equal(c.getState().checking, false);
  c.stop();
});

test('a request failure is still verified while an older TRY AGAIN check is pending', async () => {
  const f = fakeSource(false);
  f.source.refresh = () => new Promise<NetSnapshot>(() => {});
  const t = fakeTimers();
  const c = createConnectivityController(f.source, t.timers);
  c.start();
  void c.retry();
  await settle();
  f.send(ONLINE);
  c.reportRequestFailure();
  await settle();
  await t.advance(10);
  assert.equal(c.getState().status, 'offline');
  c.stop();
});
