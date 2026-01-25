/**
 * Next.js Middleware
 * Security headers (CSP) and rate limiting
 */

import { NextRequest, NextResponse } from 'next/server';
import {
  checkRateLimit,
  getRateLimitConfig,
  getRateLimitHeaders,
  createRateLimitResponse,
} from '@/lib/server/rate-limiter';
import { auditRateLimitHit } from '@/lib/server/audit-logger';

// Content Security Policy configuration
const CSP_DIRECTIVES = {
  'default-src': ["'self'"],
  'script-src': [
    "'self'",
    "'unsafe-inline'", // Required for Next.js
    "'unsafe-eval'", // Required for Next.js in development
    'https://appleid.cdn-apple.com', // Apple Sign In SDK
    'https://js.stripe.com', // Stripe
  ],
  'style-src': [
    "'self'",
    "'unsafe-inline'", // Required for styled-components/emotion
  ],
  'img-src': [
    "'self'",
    'data:',
    'blob:',
    'https:', // Allow HTTPS images
  ],
  'font-src': ["'self'", 'data:'],
  'connect-src': [
    "'self'",
    'https://api.openai.com', // OpenAI API for chat
    'https://api.apple-cloudkit.com', // CloudKit
    'https://api.revenuecat.com', // RevenueCat API
    'https://e.revenue.cat', // RevenueCat events
    'https://appleid.cdn-apple.com', // Apple Sign In
    'https://api.stripe.com', // Stripe API
  ],
  'frame-src': [
    "'self'",
    'https://appleid.cdn-apple.com', // Apple Sign In iframe
    'https://js.stripe.com', // Stripe iframe
  ],
  'frame-ancestors': ["'none'"], // Prevent clickjacking
  'form-action': ["'self'"],
  'base-uri': ["'self'"],
  'object-src': ["'none'"],
  'upgrade-insecure-requests': [],
};

/**
 * Build CSP header string from directives
 */
function buildCSP(): string {
  return Object.entries(CSP_DIRECTIVES)
    .map(([key, values]) => {
      if (values.length === 0) return key;
      return `${key} ${values.join(' ')}`;
    })
    .join('; ');
}

/**
 * Security headers to add to all responses
 */
const SECURITY_HEADERS: Record<string, string> = {
  'Content-Security-Policy': buildCSP(),
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'X-XSS-Protection': '1; mode=block',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
};

/**
 * Get client identifier for rate limiting
 * Uses IP address with optional user ID for more accurate limiting
 */
function getClientIdentifier(request: NextRequest): string {
  // Try various headers for the real IP behind proxies
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }

  const realIP = request.headers.get('x-real-ip');
  if (realIP) {
    return realIP;
  }

  const vercelIP = request.headers.get('x-vercel-forwarded-for');
  if (vercelIP) {
    return vercelIP.split(',')[0].trim();
  }

  // Fallback to a default (useful for local development)
  return 'localhost';
}

export function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Only apply rate limiting to API routes
  if (pathname.startsWith('/api/')) {
    const identifier = getClientIdentifier(request);
    const config = getRateLimitConfig(pathname);
    const rateLimitResult = checkRateLimit(identifier, config);

    // If rate limit exceeded, return 429
    if (!rateLimitResult.allowed) {
      auditRateLimitHit(request, identifier);
      return createRateLimitResponse(rateLimitResult);
    }

    // Continue with rate limit headers added
    const response = NextResponse.next();

    // Add rate limit headers
    const rateLimitHeaders = getRateLimitHeaders(rateLimitResult);
    for (const [key, value] of Object.entries(rateLimitHeaders)) {
      response.headers.set(key, value);
    }

    // Add security headers
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      response.headers.set(key, value);
    }

    return response;
  }

  // For non-API routes, just add security headers
  const response = NextResponse.next();

  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }

  return response;
}

// Configure which paths the middleware runs on
export const config = {
  matcher: [
    // Apply to all routes except static files and images
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
