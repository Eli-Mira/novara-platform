/**
 * Small in-memory limiter for public endpoints (sign-up, sign-in, idea posting).
 * Production swaps the Map for Upstash/Redis or a Postgres table; the API contract
 * stays the same: check first, then reveal a generic retry message.
 */
export interface LimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterMs: number;
}

type Bucket = { startedAt: number; count: number };

export class RateLimiter {
  private buckets = new Map<string, Bucket>();
  private readonly limit: number;
  private readonly windowMs: number;
  private readonly now: () => number;

  constructor(limit = 10, windowMs = 60_000, now: () => number = Date.now) {
    this.limit = limit;
    this.windowMs = windowMs;
    this.now = now;
  }

  consume(key: string): LimitResult {
    const at = this.now();
    const existing = this.buckets.get(key);
    if (!existing || at - existing.startedAt >= this.windowMs) {
      this.buckets.set(key, { startedAt: at, count: 1 });
      return { allowed: true, remaining: this.limit - 1, retryAfterMs: 0 };
    }
    existing.count += 1;
    if (existing.count > this.limit) {
      return { allowed: false, remaining: 0, retryAfterMs: existing.startedAt + this.windowMs - at };
    }
    return { allowed: true, remaining: this.limit - existing.count, retryAfterMs: 0 };
  }

  reset(key?: string): void {
    if (key) this.buckets.delete(key);
    else this.buckets.clear();
  }
}

export const publicWriteLimiter = new RateLimiter(8, 60_000);
