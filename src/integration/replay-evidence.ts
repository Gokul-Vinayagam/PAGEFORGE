/** Volatile method-only evidence. No request bodies, cookies or headers are requested. */
export class ReplayEvidence {
  private requests = new Map<string, { get: number; unsafe: number }>();
  observe(url: string, method: string, now = Date.now()): void {
    const old = this.requests.get(url) ?? { get: 0, unsafe: 0 };
    if (method === 'GET') old.get = now;
    else old.unsafe = now;
    this.requests.delete(url);
    this.requests.set(url, old);
    for (const [key, value] of this.requests)
      if (now - Math.max(value.get, value.unsafe) > 60000) this.requests.delete(key);
    while (this.requests.size > 512) {
      const key = this.requests.keys().next().value;
      if (key === undefined) break;
      this.requests.delete(key);
    }
  }
  clear(): void {
    this.requests.clear();
  }
  canReplay(url: string, now = Date.now()): boolean {
    const value = this.requests.get(url);
    return Boolean(
      value &&
      value.get > 0 &&
      now - value.get < 60000 &&
      (value.unsafe === 0 || now - value.unsafe >= 60000),
    );
  }
}
