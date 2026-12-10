export class GateFull extends Error {}

/** Lets at most maxRunning tasks run at once, queues up to maxWaiting more, and refuses beyond that. */
export function createGate(maxRunning: number, maxWaiting: number) {
  let running = 0;
  const waiters: (() => void)[] = [];

  return {
    async run<T>(fn: () => Promise<T>): Promise<T> {
      if (running >= maxRunning) {
        if (waiters.length >= maxWaiting) throw new GateFull();
        // The finishing task hands its slot straight to us, so `running` stays as it is.
        await new Promise<void>((resolve) => waiters.push(resolve));
      } else {
        running++;
      }
      try {
        return await fn();
      } finally {
        const next = waiters.shift();
        if (next) next();
        else running--;
      }
    },
  };
}
