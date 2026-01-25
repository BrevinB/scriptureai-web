import { NextRequest, NextResponse } from 'next/server';
import { protectRoute, getCloudKitToken, getUsageCounts, FREE_TIER_LIMITS, isDebugFreeUserMode } from '@/lib/server';
import { validateRequest, chatCreateSchema, type ChatCreateInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditChatCreate } from '@/lib/server/audit-logger';

export async function POST(request: NextRequest) {
  const route = '/api/chat/create';

  try {
    // Log debug mode status
    const isDebugMode = isDebugFreeUserMode(request);
    console.log('[Chat Create] Debug free user mode:', isDebugMode);

    // Check auth and chat limit for free users
    const protection = await protectRoute(request, {
      checkChatLimit: true,
    });

    // Log protection result for debugging
    console.log('[Chat Create] Protection result:', {
      authorized: protection.authorized,
      isPro: protection.subscription?.isPro,
      userId: protection.user?.id?.slice(0, 8) + '...',
    });

    if (!protection.authorized) {
      // Log why it was denied
      const cloudKitToken = getCloudKitToken(request);
      if (cloudKitToken && !protection.subscription?.isPro) {
        const counts = await getUsageCounts(cloudKitToken);
        console.log('[Chat Create] Denied - Current counts:', counts, 'Limits:', FREE_TIER_LIMITS);
      }
      return protection.error;
    }

    // Parse and validate request body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return handleValidationError('Invalid JSON in request body', route);
    }

    const validation = validateRequest(chatCreateSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { title, category } = validation.data as ChatCreateInput;

    // Audit log the chat creation
    auditChatCreate(request, protection.user?.id || 'unknown');

    // Return success - the actual CloudKit save will happen client-side
    // This endpoint is just for limit validation
    return NextResponse.json({
      allowed: true,
      title,
      category,
    });
  } catch (error) {
    return handleError(error, { route });
  }
}
