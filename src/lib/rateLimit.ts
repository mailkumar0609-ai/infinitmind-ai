/**
 * Small in-memory sliding-window limiter (pure, clock injected). It protects ONE server instance only: on Vercel each
 * instance has its own memory, so treat it as a brake on accidental or lazy abuse of heavy routes, not as the real
 * defence. The real layer for public routes is Vercel Firewall rate limiting (docs/LAUNCH.md).
 */
export interface Limiter {
  /** true when this call is allowed (and counted); false when `key` already used `max` calls in the last `windowMs`. */
  take(key: string, now?: number): boolean;
}

export function makeLimiter(max: number, windowMs: number): Limiter {
  const hits = new Map<string, number[]>();
  return {
    take(key, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(now);
      hits.set(key, recent);
      if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
      return true;
    },
  };
}
