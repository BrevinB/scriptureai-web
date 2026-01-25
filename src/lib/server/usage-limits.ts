/**
 * Server-side usage limits validation
 * Queries CloudKit to count user's resources and enforce free tier limits
 */

import { NextRequest } from 'next/server';

// Free tier limits (must match iOS and client)
export const FREE_TIER_LIMITS = {
  MAX_CHATS: 7,
  MAX_MESSAGES_PER_CHAT: 20,
  MAX_DEVOTIONALS: 7,
};

// CloudKit configuration
const CLOUDKIT_CONTAINER = process.env.NEXT_PUBLIC_CLOUDKIT_CONTAINER || 'iCloud.co.brevinb.ScriptureAI';
const CLOUDKIT_ENVIRONMENT = process.env.NEXT_PUBLIC_CLOUDKIT_ENVIRONMENT || 'development';
const CLOUDKIT_API_TOKEN = process.env.NEXT_PUBLIC_CLOUDKIT_API_TOKEN || '';

const CLOUDKIT_BASE_URL = `https://api.apple-cloudkit.com/database/1/${CLOUDKIT_CONTAINER}/${CLOUDKIT_ENVIRONMENT}`;

export interface UsageCounts {
  chatCount: number;
  devotionalCount: number;
}

export interface UsageValidation {
  canCreateChat: boolean;
  canCreateDevotional: boolean;
  canSendMessage: (messageCount: number) => boolean;
  chatCount: number;
  devotionalCount: number;
}

/**
 * Query CloudKit for record count
 */
async function queryRecordCount(
  recordType: string,
  webAuthToken: string
): Promise<number> {
  try {
    const url = new URL(`${CLOUDKIT_BASE_URL}/private/records/query`);
    url.searchParams.set('ckAPIToken', CLOUDKIT_API_TOKEN);
    url.searchParams.set('ckWebAuthToken', webAuthToken);

    console.log('[Usage Limits] Querying CloudKit for', recordType);

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: {
          recordType,
        },
        // Only fetch record names, not full records (more efficient)
        desiredKeys: [],
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      // NOT_FOUND is expected if user has no records yet
      if (error.serverErrorCode === 'NOT_FOUND') {
        console.log('[Usage Limits]', recordType, 'count: 0 (not found)');
        return 0;
      }
      console.error('[Usage Limits] CloudKit query error for', recordType, ':', error);
      return 0;
    }

    const data = await response.json();
    const count = data.records?.length || 0;
    console.log('[Usage Limits]', recordType, 'count:', count);
    return count;
  } catch (error) {
    console.error('[Usage Limits] Failed to query CloudKit for', recordType, ':', error);
    return 0;
  }
}

/**
 * Get message count for a specific chat
 */
async function getMessageCountForChat(
  chatRecordName: string,
  webAuthToken: string
): Promise<number> {
  try {
    const url = new URL(`${CLOUDKIT_BASE_URL}/private/records/query`);
    url.searchParams.set('ckAPIToken', CLOUDKIT_API_TOKEN);
    url.searchParams.set('ckWebAuthToken', webAuthToken);

    const response = await fetch(url.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: {
          recordType: 'CD_ChatMessageSD',
          filterBy: [
            {
              fieldName: 'CD_chat',
              comparator: 'EQUALS',
              fieldValue: { value: chatRecordName },
            },
          ],
        },
        desiredKeys: [],
      }),
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      if (error.serverErrorCode === 'NOT_FOUND') {
        return 0;
      }
      console.error('CloudKit message query error:', error);
      return 0;
    }

    const data = await response.json();
    return data.records?.length || 0;
  } catch (error) {
    console.error('Failed to query message count:', error);
    return 0;
  }
}

/**
 * Get CloudKit web auth token from request
 */
export function getCloudKitToken(request: NextRequest): string | null {
  // Check header first
  const headerToken = request.headers.get('X-CloudKit-Token');
  if (headerToken) return headerToken;

  // Check cookie
  const cookieToken = request.cookies.get('ckWebAuthToken')?.value;
  if (cookieToken) return cookieToken;

  return null;
}

/**
 * Get usage counts for a user
 */
export async function getUsageCounts(webAuthToken: string): Promise<UsageCounts> {
  const [chatCount, devotionalCount] = await Promise.all([
    queryRecordCount('CD_ChatSD', webAuthToken),
    queryRecordCount('CD_DevotionalSD', webAuthToken),
  ]);

  return {
    chatCount,
    devotionalCount,
  };
}

/**
 * Validate if user can perform actions based on their usage and subscription
 */
export async function validateUsageLimits(
  webAuthToken: string,
  isPro: boolean
): Promise<UsageValidation> {
  if (isPro) {
    // Pro users have no limits
    return {
      canCreateChat: true,
      canCreateDevotional: true,
      canSendMessage: () => true,
      chatCount: 0,
      devotionalCount: 0,
    };
  }

  const counts = await getUsageCounts(webAuthToken);

  return {
    canCreateChat: counts.chatCount < FREE_TIER_LIMITS.MAX_CHATS,
    canCreateDevotional: counts.devotionalCount < FREE_TIER_LIMITS.MAX_DEVOTIONALS,
    canSendMessage: (messageCount: number) => messageCount < FREE_TIER_LIMITS.MAX_MESSAGES_PER_CHAT,
    chatCount: counts.chatCount,
    devotionalCount: counts.devotionalCount,
  };
}

/**
 * Check if user can send a message to a specific chat
 */
export async function canSendMessageToChat(
  chatRecordName: string,
  webAuthToken: string,
  isPro: boolean
): Promise<{ allowed: boolean; messageCount: number }> {
  if (isPro) {
    return { allowed: true, messageCount: 0 };
  }

  const messageCount = await getMessageCountForChat(chatRecordName, webAuthToken);
  return {
    allowed: messageCount < FREE_TIER_LIMITS.MAX_MESSAGES_PER_CHAT,
    messageCount,
  };
}
