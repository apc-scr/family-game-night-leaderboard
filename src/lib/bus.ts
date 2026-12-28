type Listener = (revision: number) => void;

const cache = globalThis as unknown as { gameNightListeners?: Set<Listener> };

function listeners(): Set<Listener> {
  cache.gameNightListeners ??= new Set();
  return cache.gameNightListeners;
}

export function notifyRevision(revision: number): void {
  for (const listener of listeners()) {
    try {
      listener(revision);
    } catch {
      // Ignore a dropped client.
    }
  }
}

export function subscribeRevision(listener: Listener): () => void {
  listeners().add(listener);
  return () => {
    listeners().delete(listener);
  };
}
