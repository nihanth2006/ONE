/**
 * Tiny dependency-free bus: the Supabase fetch wrapper emits here when a request dies with a network
 * error, and the connectivity service listens. Keeping it separate means lib/supabase.ts never imports
 * a native module.
 */
type Listener = () => void;
const listeners = new Set<Listener>();

export function onNetworkFailure(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True for the errors fetch throws when there is no network (not for aborts or HTTP error statuses). */
export function isNetworkFetchError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const name = (error as { name?: string }).name;
  if (name === 'AbortError') return false;
  const message = String((error as { message?: string }).message ?? '').toLowerCase();
  return (
    name === 'TypeError' ||
    message.includes('network request failed') ||
    message.includes('failed to fetch') ||
    message.includes('network error') ||
    message.includes('load failed')
  );
}

export function emitNetworkFailure(): void {
  listeners.forEach((l) => l());
}
