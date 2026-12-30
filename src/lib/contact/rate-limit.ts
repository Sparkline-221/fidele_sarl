interface RateLimitBucket {
  timestamps: number[];
}

export interface RateLimitOptions {
  maxRequests?: number;
  windowMs?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
}

const DEFAULT_MAX_REQUESTS = 5;
const DEFAULT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
const MAX_TRACKED_KEYS = 5000;

/**
 * In-memory sliding-window rate limiter.
 *
 * Note: Suitable for single-instance Node.js deployments and baseline protection.
 * In multi-instance serverless production (e.g. Vercel with high concurrency),
 * back this check with a shared store such as Upstash Redis or Vercel KV.
 */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();

  private prune(now: number, windowMs: number): void {
    const cutoff = now - windowMs;
    for (const [key, bucket] of this.buckets.entries()) {
      const valid = bucket.timestamps.filter((ts) => ts > cutoff);
      if (valid.length === 0) {
        this.buckets.delete(key);
      } else {
        bucket.timestamps = valid;
      }
    }

    // Hard cap to avoid unbounded memory growth under spoofed-IP floods
    if (this.buckets.size > MAX_TRACKED_KEYS) {
      const overflow = this.buckets.size - MAX_TRACKED_KEYS;
      let removed = 0;
      for (const key of this.buckets.keys()) {
        this.buckets.delete(key);
        removed += 1;
        if (removed >= overflow) break;
      }
    }
  }

  check(key: string, options: RateLimitOptions = {}, now: number = Date.now()): RateLimitResult {
    const maxRequests = options.maxRequests ?? DEFAULT_MAX_REQUESTS;
    const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
    const cutoff = now - windowMs;

    if (this.buckets.size > 100 || this.buckets.size >= MAX_TRACKED_KEYS) {
      this.prune(now, windowMs);
    }

    const bucket = this.buckets.get(key) ?? { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((ts) => ts > cutoff);

    if (bucket.timestamps.length >= maxRequests) {
      const oldest = bucket.timestamps[0] ?? now;
      const resetAt = oldest + windowMs;
      const retryAfterSeconds = Math.max(1, Math.ceil((resetAt - now) / 1000));
      this.buckets.set(key, bucket);
      return {
        allowed: false,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
      };
    }

    bucket.timestamps.push(now);
    this.buckets.set(key, bucket);

    const oldest = bucket.timestamps[0] ?? now;
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - bucket.timestamps.length),
      resetAt: oldest + windowMs,
      retryAfterSeconds: 0,
    };
  }

  reset(): void {
    this.buckets.clear();
  }
}

export const contactRateLimiter = new InMemoryRateLimiter();
