/**
 * API Route Protection
 * Combined authentication, subscription, and usage validation for API routes
 */

import { NextRequest, NextResponse } from 'next/server';
import { validateAuth, type AuthUser } from './auth';
import { getSubscriptionStatus, type SubscriptionStatus } from './revenuecat';
import { getCloudKitToken, validateUsageLimits, canSendMessageToChat, FREE_TIER_LIMITS } from './usage-limits';
import { auditAuthFailed, auditSubscriptionCheck } from './audit-logger';

export type FeatureType =
  | 'chat'
  | 'message'
  | 'devotional'
  | 'greek_hebrew'
  | 'verse_insights'
  | 'prayer_guidance'
  | 'journey';

export interface ProtectionResult {
  authorized: boolean;
  user: AuthUser | null;
  subscription: SubscriptionStatus | null;
  error?: NextResponse;
}

export interface ProtectionOptions {
  /** Feature being accessed - used to check subscription requirements */
  feature?: FeatureType;
  /** Check if user can create a new chat (for chat creation endpoints) */
  checkChatLimit?: boolean;
  /** Check if user can send message to specific chat */
  checkMessageLimit?: {
    chatRecordName: string;
  };
  /** Check if user can create a new devotional */
  checkDevotionalLimit?: boolean;
  /** Skip subscription check (for always-free features) */
  skipSubscriptionCheck?: boolean;
}

/**
 * Protect an API route with authentication and subscription validation
 *
 * Usage:
 * ```typescript
 * const protection = await protectRoute(request, { feature: 'greek_hebrew' });
 * if (!protection.authorized) return protection.error;
 * // Use protection.user and protection.subscription as needed
 * ```
 */
export async function protectRoute(
  request: NextRequest,
  options: ProtectionOptions = {}
): Promise<ProtectionResult> {
  // Step 1: Validate authentication
  const auth = await validateAuth(request);

  if (!auth.isAuthenticated || !auth.user) {
    auditAuthFailed(request, 'No valid authentication');
    return {
      authorized: false,
      user: null,
      subscription: null,
      error: NextResponse.json(
        { error: 'Authentication required', code: 'AUTH_REQUIRED' },
        { status: 401 }
      ),
    };
  }

  // Step 2: Get subscription status (pass request for debug header check)
  const subscription = await getSubscriptionStatus(auth.user.id, request);

  // Audit log subscription check
  auditSubscriptionCheck(request, auth.user.id, subscription.isPro);

  // Step 3: Check feature access for premium features
  if (options.feature && !options.skipSubscriptionCheck) {
    const hasAccess = checkFeatureAccess(options.feature, subscription);
    if (!hasAccess) {
      return {
        authorized: false,
        user: auth.user,
        subscription,
        error: NextResponse.json(
          {
            error: 'Premium subscription required',
            code: 'SUBSCRIPTION_REQUIRED',
            feature: options.feature,
          },
          { status: 403 }
        ),
      };
    }
  }

  // Step 4: Check usage limits for free users
  if (!subscription.isPro) {
    const cloudKitToken = getCloudKitToken(request);
    console.log('[API Protection] User is not Pro, checking limits. CloudKit token present:', !!cloudKitToken);

    // Check chat creation limit
    if (options.checkChatLimit && cloudKitToken) {
      const usageLimits = await validateUsageLimits(cloudKitToken, false);
      console.log('[API Protection] Chat limit check:', {
        canCreateChat: usageLimits.canCreateChat,
        chatCount: usageLimits.chatCount,
        maxChats: FREE_TIER_LIMITS.MAX_CHATS,
      });
      if (!usageLimits.canCreateChat) {
        return {
          authorized: false,
          user: auth.user,
          subscription,
          error: NextResponse.json(
            {
              error: `You've reached the free limit of ${FREE_TIER_LIMITS.MAX_CHATS} saved chats. Upgrade to Pro for unlimited chats.`,
              code: 'CHAT_LIMIT_REACHED',
              limit: FREE_TIER_LIMITS.MAX_CHATS,
              current: usageLimits.chatCount,
            },
            { status: 403 }
          ),
        };
      }
    } else if (options.checkChatLimit && !cloudKitToken) {
      console.log('[API Protection] Warning: checkChatLimit requested but no CloudKit token available');
    }

    // Check message limit for specific chat
    if (options.checkMessageLimit && cloudKitToken) {
      const messageCheck = await canSendMessageToChat(
        options.checkMessageLimit.chatRecordName,
        cloudKitToken,
        false
      );
      if (!messageCheck.allowed) {
        return {
          authorized: false,
          user: auth.user,
          subscription,
          error: NextResponse.json(
            {
              error: `You've reached the free limit of ${FREE_TIER_LIMITS.MAX_MESSAGES_PER_CHAT} messages in this chat. Upgrade to Pro for unlimited messages.`,
              code: 'MESSAGE_LIMIT_REACHED',
              limit: FREE_TIER_LIMITS.MAX_MESSAGES_PER_CHAT,
              current: messageCheck.messageCount,
            },
            { status: 403 }
          ),
        };
      }
    }

    // Check devotional creation limit
    if (options.checkDevotionalLimit && cloudKitToken) {
      const usageLimits = await validateUsageLimits(cloudKitToken, false);
      if (!usageLimits.canCreateDevotional) {
        return {
          authorized: false,
          user: auth.user,
          subscription,
          error: NextResponse.json(
            {
              error: `You've reached the free limit of ${FREE_TIER_LIMITS.MAX_DEVOTIONALS} saved devotionals. Upgrade to Pro for unlimited devotionals.`,
              code: 'DEVOTIONAL_LIMIT_REACHED',
              limit: FREE_TIER_LIMITS.MAX_DEVOTIONALS,
              current: usageLimits.devotionalCount,
            },
            { status: 403 }
          ),
        };
      }
    }
  }

  // All checks passed
  return {
    authorized: true,
    user: auth.user,
    subscription,
  };
}

/**
 * Check if user has access to a specific feature based on subscription
 */
function checkFeatureAccess(feature: FeatureType, subscription: SubscriptionStatus): boolean {
  switch (feature) {
    case 'greek_hebrew':
      return subscription.hasGreekHebrewAccess;
    case 'verse_insights':
      return subscription.hasVerseInsightsAccess;
    case 'prayer_guidance':
      return subscription.hasPrayerGuidanceAccess;
    case 'journey':
      return subscription.hasJourneyAccess;
    case 'chat':
    case 'message':
    case 'devotional':
      // These are allowed for everyone, but with limits for free users
      // Limits are checked separately via checkChatLimit, checkMessageLimit, etc.
      return true;
    default:
      return true;
  }
}

/**
 * Simple auth-only protection (no subscription check)
 * Use for endpoints that just need authentication
 */
export async function requireAuth(request: NextRequest): Promise<ProtectionResult> {
  return protectRoute(request, { skipSubscriptionCheck: true });
}

/**
 * Require Pro subscription
 * Use for premium-only endpoints
 */
export async function requirePro(request: NextRequest, feature: FeatureType): Promise<ProtectionResult> {
  return protectRoute(request, { feature });
}
