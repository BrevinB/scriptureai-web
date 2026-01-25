/**
 * Server-side RevenueCat subscription validation
 * Uses RevenueCat's REST API to verify subscription status
 */

// RevenueCat API configuration
const REVENUECAT_API_KEY = process.env.REVENUECAT_API_KEY || '';
const REVENUECAT_PROJECT_ID = process.env.REVENUECAT_PROJECT_ID || '';
const REVENUECAT_API_URL_V1 = 'https://api.revenuecat.com/v1';
const REVENUECAT_API_URL_V2 = 'https://api.revenuecat.com/v2';

// Entitlement that grants Pro access (must match iOS and client)
const PRO_ENTITLEMENT_ID = 'monthly_tokens';

// Debug header name for testing free tier
export const DEBUG_FREE_USER_HEADER = 'X-Debug-Free-User';

// CloudKit configuration for fetching user record name
const CLOUDKIT_CONTAINER = process.env.NEXT_PUBLIC_CLOUDKIT_CONTAINER || 'iCloud.co.brevinb.ScriptureAI';
const CLOUDKIT_ENVIRONMENT = process.env.NEXT_PUBLIC_CLOUDKIT_ENVIRONMENT || 'development';
const CLOUDKIT_API_TOKEN = process.env.NEXT_PUBLIC_CLOUDKIT_API_TOKEN || '';
const CLOUDKIT_BASE_URL = `https://api.apple-cloudkit.com/database/1/${CLOUDKIT_CONTAINER}/${CLOUDKIT_ENVIRONMENT}`;

export interface SubscriptionStatus {
  isPro: boolean;
  hasUnlimitedChats: boolean;
  hasUnlimitedMessages: boolean;
  hasUnlimitedDevotionals: boolean;
  hasGreekHebrewAccess: boolean;
  hasVerseInsightsAccess: boolean;
  hasPrayerGuidanceAccess: boolean;
  hasJourneyAccess: boolean;
  expiresAt: Date | null;
  isInGracePeriod: boolean;
}

interface RevenueCatSubscriber {
  entitlements: {
    [key: string]: {
      expires_date: string | null;
      grace_period_expires_date: string | null;
      product_identifier: string;
      purchase_date: string;
    };
  };
  subscriptions: {
    [key: string]: {
      expires_date: string | null;
      grace_period_expires_date: string | null;
      is_sandbox: boolean;
      original_purchase_date: string;
      period_type: string;
      purchase_date: string;
      store: string;
      unsubscribe_detected_at: string | null;
    };
  };
}

interface RevenueCatResponse {
  subscriber: RevenueCatSubscriber;
}

// Cache subscription status to reduce API calls (5 minute TTL)
const subscriptionCache = new Map<string, { status: SubscriptionStatus; timestamp: number }>();
const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

/**
 * Get CloudKit user record name from web auth token
 * This is the same user ID format used by the iOS app for RevenueCat
 */
async function getCloudKitUserRecordName(webAuthToken: string): Promise<string | null> {
  try {
    const url = new URL(`${CLOUDKIT_BASE_URL}/private/users/current`);
    url.searchParams.set('ckAPIToken', CLOUDKIT_API_TOKEN);
    url.searchParams.set('ckWebAuthToken', webAuthToken);

    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      console.error('[RevenueCat] Failed to get CloudKit user:', response.status);
      return null;
    }

    const data = await response.json();
    console.log('[RevenueCat] CloudKit user record name:', data.userRecordName);
    return data.userRecordName || null;
  } catch (error) {
    console.error('[RevenueCat] Error fetching CloudKit user:', error);
    return null;
  }
}

/**
 * Check if debug free user mode is enabled from request headers
 * Only works in development mode for security
 */
export function isDebugFreeUserMode(request: Request): boolean {
  if (process.env.NODE_ENV !== 'development') {
    return false;
  }

  const debugHeader = request.headers.get(DEBUG_FREE_USER_HEADER);
  return debugHeader === 'true';
}

/**
 * Get subscription status for a user from RevenueCat
 * @param userId - The user's Apple Sign-In ID (fallback only)
 * @param request - Optional request to check for CloudKit token and debug headers
 */
export async function getSubscriptionStatus(userId: string, request?: Request): Promise<SubscriptionStatus> {
  // Default free tier status
  const freeStatus: SubscriptionStatus = {
    isPro: false,
    hasUnlimitedChats: false,
    hasUnlimitedMessages: false,
    hasUnlimitedDevotionals: false,
    hasGreekHebrewAccess: false,
    hasVerseInsightsAccess: false,
    hasPrayerGuidanceAccess: false,
    hasJourneyAccess: false,
    expiresAt: null,
    isInGracePeriod: false,
  };

  // Check for debug mode (development only)
  if (request && isDebugFreeUserMode(request)) {
    console.log('[DEBUG] Simulating free user mode for:', userId);
    return freeStatus;
  }

  // Try multiple user ID sources for RevenueCat lookup:
  // 1. CloudKit user record name (for cross-platform iOS subscriptions) - starts with "_"
  // 2. Non-anonymous RevenueCat customer ID from frontend
  // 3. CloudKit token lookup
  // 4. Apple Sign-In ID (fallback)
  let revenueCatUserId = userId;
  let frontendCustomerId: string | null = null;

  if (request) {
    frontendCustomerId = request.headers.get('X-RevenueCat-Customer-Id');

    // Prioritize CloudKit user IDs (start with "_") for cross-platform sync
    if (frontendCustomerId?.startsWith('_')) {
      revenueCatUserId = frontendCustomerId;
    } else if (frontendCustomerId && !frontendCustomerId.startsWith('$RCAnonymous')) {
      // Use non-anonymous customer IDs
      revenueCatUserId = frontendCustomerId;
    } else {
      // Fall back to CloudKit user record name lookup
      const cloudKitToken = request.headers.get('X-CloudKit-Token') ||
                            (request.headers.get('cookie')?.match(/ckWebAuthToken=([^;]+)/)?.[1]);
      if (cloudKitToken) {
        const cloudKitUserRecordName = await getCloudKitUserRecordName(cloudKitToken);
        if (cloudKitUserRecordName) {
          revenueCatUserId = cloudKitUserRecordName;
        }
      }
    }
  }

  // Check cache first (using RevenueCat user ID)
  const cached = subscriptionCache.get(revenueCatUserId);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL) {
    return cached.status;
  }

  if (!REVENUECAT_API_KEY) {
    console.warn('[RevenueCat] API key not configured - defaulting to free tier');
    return freeStatus;
  }

  try {
    // Use V2 API (required for sk_ keys)
    const apiUrl = `${REVENUECAT_API_URL_V2}/projects/${REVENUECAT_PROJECT_ID}/customers/${encodeURIComponent(revenueCatUserId)}`;

    const response = await fetch(apiUrl, {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${REVENUECAT_API_KEY}`,
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        // User not found in RevenueCat - they're a free user
        subscriptionCache.set(revenueCatUserId, { status: freeStatus, timestamp: Date.now() });
        return freeStatus;
      }
      console.error('[RevenueCat] API error:', response.status);
      return freeStatus;
    }

    const data = await response.json();

    // V2 API returns { active_entitlements: { items: [...] }, ... }
    const activeEntitlements = data.active_entitlements?.items || [];

    if (activeEntitlements.length === 0) {
      subscriptionCache.set(revenueCatUserId, { status: freeStatus, timestamp: Date.now() });
      return freeStatus;
    }

    // User has active entitlements - they're Pro
    // Find the entitlement with the latest expiration
    const now = new Date();
    let latestExpiresAt: Date | null = null;
    let hasLifetime = false;

    for (const entitlement of activeEntitlements) {
      if (entitlement.expires_at === null) {
        hasLifetime = true;
      } else {
        const expiresAt = new Date(entitlement.expires_at);
        if (!latestExpiresAt || expiresAt > latestExpiresAt) {
          latestExpiresAt = expiresAt;
        }
      }
    }

    const expiresAt = hasLifetime ? null : latestExpiresAt;
    const isActive = hasLifetime || (expiresAt ? expiresAt > now : false);
    const isInGracePeriod = false; // V2 API doesn't provide grace period info directly
    const isPro = isActive;

    const proStatus: SubscriptionStatus = {
      isPro,
      hasUnlimitedChats: isPro,
      hasUnlimitedMessages: isPro,
      hasUnlimitedDevotionals: isPro,
      hasGreekHebrewAccess: isPro,
      hasVerseInsightsAccess: isPro,
      hasPrayerGuidanceAccess: isPro,
      hasJourneyAccess: isPro,
      expiresAt,
      isInGracePeriod,
    };

    subscriptionCache.set(revenueCatUserId, { status: proStatus, timestamp: Date.now() });
    return proStatus;
  } catch (error) {
    console.error('Failed to fetch subscription status:', error);
    return freeStatus;
  }
}

/**
 * Clear subscription cache for a user (call after purchase/restore)
 */
export function clearSubscriptionCache(userId: string): void {
  subscriptionCache.delete(userId);
}

/**
 * Clear entire subscription cache
 */
export function clearAllSubscriptionCache(): void {
  subscriptionCache.clear();
}
