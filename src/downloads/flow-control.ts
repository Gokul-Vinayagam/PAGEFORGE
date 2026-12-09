import { CHUNK_BYTES, MAX_CONNECTIONS } from './types';

export function delay(ms: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const onAbort = (): void => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    signal.addEventListener('abort', onAbort, { once: true });
  });
}
export function retryDelay(attempt: number, random = Math.random()): number {
  return Math.round(Math.min(8000, 250 * 2 ** attempt) * (0.5 + random * 0.5));
}
interface Waiter {
  host: string;
  signal: AbortSignal;
  grant: (release: () => void) => void;
  reject: (error: unknown) => void;
  abort: () => void;
}
/** One pool covers probes, retries and all jobs, not just one segment group. */
export class ConnectionPool {
  private hosts = new Map<string, number>();
  private waiting: Waiter[] = [];
  active = 0;
  peak = 0;
  constructor(private perHost: number) {}
  setLimit(limit: number): void {
    this.perHost = limit;
    this.pump();
  }
  acquire(host: string, signal: AbortSignal): Promise<() => void> {
    signal.throwIfAborted();
    return new Promise((grant, reject) => {
      const waiter: Waiter = {
        host,
        signal,
        grant,
        reject,
        abort: () => {
          this.waiting = this.waiting.filter((item) => item !== waiter);
          reject(signal.reason);
        },
      };
      this.waiting.push(waiter);
      signal.addEventListener('abort', waiter.abort, { once: true });
      this.pump();
    });
  }
  private pump(): void {
    for (const waiter of [...this.waiting]) {
      if (this.active >= MAX_CONNECTIONS) return;
      const current = this.hosts.get(waiter.host) ?? 0;
      if (current >= this.perHost) continue;
      this.waiting = this.waiting.filter((item) => item !== waiter);
      waiter.signal.removeEventListener('abort', waiter.abort);
      if (waiter.signal.aborted) {
        waiter.reject(waiter.signal.reason);
        continue;
      }
      this.hosts.set(waiter.host, current + 1);
      this.active++;
      this.peak = Math.max(this.peak, this.active);
      let released = false;
      waiter.grant(() => {
        if (released) return;
        released = true;
        this.hosts.set(waiter.host, (this.hosts.get(waiter.host) ?? 1) - 1);
        this.active--;
        this.pump();
      });
    }
  }
}
/** Global token bucket. Application reads are paced; browser/TCP prefetch is not controllable. */
export class RateLimiter {
  private tokens = 0;
  private updated = performance.now();
  constructor(private rate: number) {}
  setRate(rate: number): void {
    this.rate = rate;
    this.tokens = 0;
    this.updated = performance.now();
  }
  async consume(bytes: number, signal: AbortSignal): Promise<void> {
    let remaining = bytes;
    while (remaining > 0) {
      signal.throwIfAborted();
      if (this.rate === 0) return;
      const now = performance.now();
      const capacity = Math.min(CHUNK_BYTES, this.rate);
      this.tokens = Math.min(capacity, this.tokens + ((now - this.updated) * this.rate) / 1000);
      this.updated = now;
      const granted = Math.min(remaining, Math.floor(this.tokens));
      this.tokens -= granted;
      remaining -= granted;
      if (remaining > 0)
        await delay(Math.min(100, Math.max(1, (remaining / this.rate) * 1000)), signal);
    }
  }
}
