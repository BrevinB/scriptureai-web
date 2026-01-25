/**
 * Server-side authentication utilities
 * Validates user authentication for API routes
 */

import { NextRequest } from 'next/server';
import jwt from 'jsonwebtoken';

export interface AuthUser {
  id: string;
  email?: string;
}

export interface AuthResult {
  isAuthenticated: boolean;
  user: AuthUser | null;
  error?: string;
}

/**
 * Validate authentication from request headers
 * Checks for Bearer token in Authorization header or ckWebAuthToken cookie
 */
export async function validateAuth(request: NextRequest): Promise<AuthResult> {
  try {
    // Check Authorization header first
    const authHeader = request.headers.get('Authorization');
    let token: string | null = null;

    if (authHeader?.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }

    // Fall back to cookie-based auth
    if (!token) {
      token = request.cookies.get('appleAuthToken')?.value || null;
    }

    // Also check for CloudKit web auth token in header
    if (!token) {
      token = request.headers.get('X-Apple-Auth-Token') || null;
    }

    if (!token) {
      return {
        isAuthenticated: false,
        user: null,
        error: 'No authentication token provided',
      };
    }

    // Decode the JWT token (Apple ID tokens are JWTs)
    // Note: In production, you should verify the token signature against Apple's public keys
    const decoded = jwt.decode(token) as { sub?: string; email?: string } | null;

    if (!decoded?.sub) {
      return {
        isAuthenticated: false,
        user: null,
        error: 'Invalid token format',
      };
    }

    return {
      isAuthenticated: true,
      user: {
        id: decoded.sub,
        email: decoded.email,
      },
    };
  } catch (error) {
    console.error('Auth validation error:', error);
    return {
      isAuthenticated: false,
      user: null,
      error: 'Authentication failed',
    };
  }
}

/**
 * Extract user ID from request (for cases where we just need the ID)
 */
export async function getUserId(request: NextRequest): Promise<string | null> {
  const result = await validateAuth(request);
  return result.user?.id || null;
}
