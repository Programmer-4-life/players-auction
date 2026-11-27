/**
 * In-memory token-bucket rate limiter.
 * Good enough for a single Node process (the default custom server). For multi-instance
 * deployments swap the store for Redis/Upstash — the interface stays the same.
 */
interface Bucket {
  tokens: number;
  updatedAt: number;
}

const globalForRl = globalThis as unknown as { __rateBuckets?: Map<string, Bucket> };
const buckets = (globalForRl.__rateBuckets ??= new Map<string, Bucket>());

export interface RateLimitOptions {
  /** Max burst size. */
  capacity: number;
  /** Tokens refilled per second. */
  refillPerSecond: number;
}

export function rateLimit(key: string, { capacity, refillPerSecond }: RateLimitOptions): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { tokens: capacity, updatedAt: now };
  const elapsed = (now - bucket.updatedAt) / 1000;
  bucket.tokens = Math.min(capacity, bucket.tokens + elapsed * refillPerSecond);
  bucket.updatedAt = now;
  if (bucket.tokens < 1) {
    buckets.set(key, bucket);
    return false;
  }
  bucket.tokens -= 1;
  buckets.set(key, bucket);
  if (buckets.size > 10_000) {
    // crude cleanup of stale buckets
    for (const [k, b] of buckets) if (now - b.updatedAt > 60_000) buckets.delete(k);
  }
  return true;
}

export const BID_LIMIT: RateLimitOptions = { capacity: 5, refillPerSecond: 3 };
export const PUBLIC_LIMIT: RateLimitOptions = { capacity: 30, refillPerSecond: 10 };
export const JOIN_LIMIT: RateLimitOptions = { capacity: 8, refillPerSecond: 0.2 };
