/**
 * Rate Limiter
 * In-memory sliding window rate limiting for API protection
 */

export interface RateLimitConfig {
  /** Maximum requests allowed in the window */
  maxRequests: number;
  /** Window size in milliseconds */
  windowMs: number;
}

interface RateLimitEntry {
  timestamps: number[];
}

// In-memory store for rate limiting
// In production, this could be replaced with Redis for distributed rate limiting
const rateLimitStore = new Map<string, RateLimitEntry>();

// Clean up old entries periodically (every 5 minutes)
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanupExpiredEntries(windowMs: number): void {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;

  lastCleanup = now;
  const cutoff = now - windowMs;

  const keysToDelete: string[] = [];

  rateLimitStore.forEach((entry, key) => {
    // Remove timestamps older than the window
    entry.timestamps = entry.timestamps.filter((t: number) => t > cutoff);

    // Mark for deletion if no timestamps remain
    if (entry.timestamps.length === 0) {
      keysToDelete.push(key);
    }
  });

  // Delete marked entries
  keysToDelete.forEach((key) => rateLimitStore.delete(key));
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetTime: number; // Unix timestamp when the oldest request expires
  retryAfter?: number; // Seconds until next request allowed (only if not allowed)
}

/**
 * Check rate limit for a given identifier (usually IP address or user ID)
 */
export function checkRateLimit(
  identifier: string,
  config: RateLimitConfig = { maxRequests: 60, windowMs: 60000 }
): RateLimitResult {
  const now = Date.now();
  const { maxRequests, windowMs } = config;

  // Clean up expired entries periodically
  cleanupExpiredEntries(windowMs);

  // Get or create entry for this identifier
  let entry = rateLimitStore.get(identifier);
  if (!entry) {
    entry = { timestamps: [] };
    rateLimitStore.set(identifier, entry);
  }

  // Remove timestamps outside the current window
  const windowStart = now - windowMs;
  entry.timestamps = entry.timestamps.filter((t) => t > windowStart);

  // Check if limit exceeded
  const currentCount = entry.timestamps.length;
  const remaining = Math.max(0, maxRequests - currentCount);

  if (currentCount >= maxRequests) {
    // Find when the oldest request will expire
    const oldestTimestamp = Math.min(...entry.timestamps);
    const resetTime = oldestTimestamp + windowMs;
    const retryAfter = Math.ceil((resetTime - now) / 1000);

    return {
      allowed: false,
      remaining: 0,
      resetTime,
      retryAfter: Math.max(1, retryAfter),
    };
  }

  // Add current request timestamp
  entry.timestamps.push(now);

  // Calculate reset time (when first request in window expires)
  const resetTime = entry.timestamps.length > 0
    ? Math.min(...entry.timestamps) + windowMs
    : now + windowMs;

  return {
    allowed: true,
    remaining: remaining - 1, // Subtract 1 for the current request
    resetTime,
  };
}

/**
 * Get rate limit headers for a response
 */
export function getRateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    'X-RateLimit-Remaining': String(result.remaining),
    'X-RateLimit-Reset': String(Math.floor(result.resetTime / 1000)),
  };

  if (!result.allowed && result.retryAfter) {
    headers['Retry-After'] = String(result.retryAfter);
  }

  return headers;
}

/**
 * Create a rate-limited response for when limit is exceeded
 */
export function createRateLimitResponse(result: RateLimitResult): Response {
  const headers = getRateLimitHeaders(result);

  return new Response(
    JSON.stringify({
      error: 'Too many requests. Please try again later.',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: result.retryAfter,
    }),
    {
      status: 429,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
      },
    }
  );
}

// Route-specific rate limit configurations
export const RATE_LIMIT_CONFIGS: Record<string, RateLimitConfig> = {
  // Chat endpoints - moderate limit
  '/api/chat/stream': { maxRequests: 30, windowMs: 60000 },
  '/api/chat/create': { maxRequests: 20, windowMs: 60000 },
  '/api/chat/title': { maxRequests: 30, windowMs: 60000 },

  // AI-intensive endpoints - stricter limit
  '/api/devotional/generate': { maxRequests: 10, windowMs: 60000 },
  '/api/prayer/scriptures': { maxRequests: 20, windowMs: 60000 },

  // Study endpoints - moderate limit
  '/api/study/context': { maxRequests: 30, windowMs: 60000 },
  '/api/study/word': { maxRequests: 30, windowMs: 60000 },
  '/api/study/original-language': { maxRequests: 30, windowMs: 60000 },
  '/api/study/related-verses': { maxRequests: 30, windowMs: 60000 },

  // Default for other API routes
  default: { maxRequests: 60, windowMs: 60000 },
};

/**
 * Get rate limit config for a specific route
 */
export function getRateLimitConfig(pathname: string): RateLimitConfig {
  return RATE_LIMIT_CONFIGS[pathname] || RATE_LIMIT_CONFIGS.default;
}
