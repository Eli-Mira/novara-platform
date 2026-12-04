import { describe, expect, it } from 'vitest';
import { RateLimiter } from './rateLimit';

describe('RateLimiter', () => {
  it('allows the burst limit then blocks with a retry hint', () => {
    let now = 0;
    const limiter = new RateLimiter(2, 1000, () => now);
    expect(limiter.consume('ip').allowed).toBe(true);
    expect(limiter.consume('ip').allowed).toBe(true);
    now = 500;
    const blocked = limiter.consume('ip');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(500);
  });
  it('starts a new window and isolates keys', () => {
    let now = 0;
    const limiter = new RateLimiter(1, 1000, () => now);
    limiter.consume('a');
    expect(limiter.consume('b').allowed).toBe(true);
    now = 1000;
    expect(limiter.consume('a').allowed).toBe(true);
  });
});
