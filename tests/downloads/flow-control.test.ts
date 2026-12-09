import { describe, expect, it } from 'vitest';
import { ConnectionPool, RateLimiter, retryDelay } from '../../src/downloads/flow-control';

describe('shared flow control', () => {
  it('bounds and releases per-host permits and removes cancelled waiters', async () => {
    const pool = new ConnectionPool(1),
      signal = new AbortController().signal;
    const release = await pool.acquire('a.test', signal);
    const waiting = new AbortController();
    const second = pool.acquire('a.test', waiting.signal);
    const rejected = expect(second).rejects.toThrow();
    waiting.abort();
    await rejected;
    const other = await pool.acquire('b.test', signal);
    expect(pool.active).toBe(2);
    release();
    release();
    other();
    expect(pool.active).toBe(0);
    (await pool.acquire('a.test', signal))();
  });
  it('shares one speed budget between concurrent consumers', async () => {
    const limiter = new RateLimiter(128 * 1024),
      signal = new AbortController().signal;
    const start = performance.now();
    await Promise.all([limiter.consume(32 * 1024, signal), limiter.consume(32 * 1024, signal)]);
    expect(performance.now() - start).toBeGreaterThanOrEqual(450);
    expect(performance.now() - start).toBeLessThan(2500);
  });
  it('aborts a throttled consumer promptly and bounds exponential jitter', async () => {
    const controller = new AbortController();
    const waiting = new RateLimiter(1).consume(65536, controller.signal);
    const rejected = expect(waiting).rejects.toThrow();
    controller.abort();
    await rejected;
    expect(retryDelay(0, 0)).toBe(125);
    expect(retryDelay(1, 1)).toBe(500);
    expect(retryDelay(100, 1)).toBe(8000);
  });
});
