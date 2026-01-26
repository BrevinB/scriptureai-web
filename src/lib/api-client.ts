/**
 * Authenticated API client
 * Automatically includes auth headers with API requests
 */

import { useAuthStore } from '@/stores/authStore';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

// Debug mode storage key
const DEBUG_FREE_USER_KEY = 'debugFreeUser';

/**
 * Check if debug free user mode is enabled
 */
export function isDebugFreeUserEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(DEBUG_FREE_USER_KEY) === 'true';
}

/**
 * Toggle debug free user mode (development only)
 * When enabled, API requests will simulate a free user without subscription
 */
export function setDebugFreeUser(enabled: boolean): void {
  if (typeof window === 'undefined') return;

  if (enabled) {
    localStorage.setItem(DEBUG_FREE_USER_KEY, 'true');
    console.log('[DEBUG] Free user mode ENABLED - API calls will be treated as free tier');
  } else {
    localStorage.removeItem(DEBUG_FREE_USER_KEY);
    console.log('[DEBUG] Free user mode DISABLED - Using actual subscription status');
  }

  // Dispatch event so UI can react
  window.dispatchEvent(new CustomEvent('debugFreeUserChanged', { detail: { enabled } }));
}

/**
 * Toggle debug free user mode
 */
export function toggleDebugFreeUser(): boolean {
  const newValue = !isDebugFreeUserEnabled();
  setDebugFreeUser(newValue);
  return newValue;
}

/**
 * Get authentication headers for API requests
 */
export function getAuthHeaders(): HeadersInit {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };

  if (typeof window !== 'undefined') {
    // Get Apple auth token
    const appleAuthToken = localStorage.getItem('appleAuthToken');
    if (appleAuthToken) {
      headers['Authorization'] = `Bearer ${appleAuthToken}`;
      headers['X-Apple-Auth-Token'] = appleAuthToken;
    }

    // Get CloudKit web auth token
    const cloudKitToken = localStorage.getItem('ckWebAuthToken');
    if (cloudKitToken) {
      headers['X-CloudKit-Token'] = cloudKitToken;
    }

    // Get RevenueCat customer ID - prioritize CloudKit user ID for cross-platform sync
    // Read from in-memory stores first (most up-to-date), fall back to localStorage
    let customerId: string | null = null;

    // First try in-memory auth store (most current state)
    try {
      const authState = useAuthStore.getState();
      const userId = authState.user?.id;
      // CloudKit user IDs start with "_" - prefer these for cross-platform sync
      if (userId && userId.startsWith('_')) {
        customerId = userId;
      }
    } catch {
      // Store not available
    }

    // Try in-memory subscription store
    if (!customerId) {
      try {
        const subState = useSubscriptionStore.getState();
        const storedId = subState.customerId;
        // Skip anonymous RevenueCat IDs - they won't have iOS subscriptions
        if (storedId && !storedId.startsWith('$RCAnonymous')) {
          customerId = storedId;
        }
      } catch {
        // Store not available
      }
    }

    // Fall back to localStorage if stores not available
    if (!customerId) {
      try {
        const authData = localStorage.getItem('scripture-ai-auth');
        if (authData) {
          const parsed = JSON.parse(authData);
          const userId = parsed?.state?.user?.id;
          if (userId && userId.startsWith('_')) {
            customerId = userId;
          }
        }
      } catch {
        // Ignore parse errors
      }
    }

    if (customerId) {
      headers['X-RevenueCat-Customer-Id'] = customerId;
      console.log('[API Client] Sending X-RevenueCat-Customer-Id:', customerId);
    } else {
      console.log('[API Client] No customer ID found for X-RevenueCat-Customer-Id header');
    }

    // Add debug header if enabled (development only)
    if (isDebugFreeUserEnabled()) {
      headers['X-Debug-Free-User'] = 'true';
    }
  }

  return headers;
}

/**
 * Make an authenticated API request
 */
export async function apiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = {
    ...getAuthHeaders(),
    ...(options.headers || {}),
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));

    // Handle specific error codes
    if (response.status === 401) {
      throw new AuthError(error.error || 'Authentication required', 'AUTH_REQUIRED');
    }
    if (response.status === 403) {
      if (error.code === 'SUBSCRIPTION_REQUIRED') {
        throw new SubscriptionError(error.error || 'Premium subscription required', error.feature);
      }
      if (error.code?.includes('LIMIT_REACHED')) {
        throw new LimitError(error.error, error.code, error.limit, error.current);
      }
      throw new Error(error.error || 'Access denied');
    }

    throw new Error(error.error || `Request failed: ${response.status}`);
  }

  return response.json();
}

/**
 * Make an authenticated streaming API request
 */
export async function apiStreamRequest(
  url: string,
  body: unknown
): Promise<Response> {
  const headers = getAuthHeaders();

  const response = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));

    if (response.status === 401) {
      throw new AuthError(error.error || 'Authentication required', 'AUTH_REQUIRED');
    }
    if (response.status === 403) {
      if (error.code === 'SUBSCRIPTION_REQUIRED') {
        throw new SubscriptionError(error.error || 'Premium subscription required', error.feature);
      }
      if (error.code?.includes('LIMIT_REACHED')) {
        throw new LimitError(error.error, error.code, error.limit, error.current);
      }
      throw new Error(error.error || 'Access denied');
    }

    throw new Error(error.error || `Request failed: ${response.status}`);
  }

  return response;
}

/**
 * Custom error classes for handling API errors
 */
export class AuthError extends Error {
  code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'AuthError';
    this.code = code;
  }
}

export class SubscriptionError extends Error {
  feature: string;

  constructor(message: string, feature: string) {
    super(message);
    this.name = 'SubscriptionError';
    this.feature = feature;
  }
}

export class LimitError extends Error {
  code: string;
  limit: number;
  current: number;

  constructor(message: string, code: string, limit: number, current: number) {
    super(message);
    this.name = 'LimitError';
    this.code = code;
    this.limit = limit;
    this.current = current;
  }
}
