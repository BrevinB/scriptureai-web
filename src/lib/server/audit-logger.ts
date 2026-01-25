/**
 * Audit Logger
 * Compliance-ready logging for security and operational events
 */

import { NextRequest } from 'next/server';

// Audit action types
export type AuditAction =
  | 'AUTH_LOGIN'
  | 'AUTH_LOGOUT'
  | 'AUTH_FAILED'
  | 'CHAT_CREATE'
  | 'CHAT_MESSAGE'
  | 'DEVOTIONAL_GENERATE'
  | 'STUDY_ACCESS'
  | 'PRAYER_SCRIPTURE'
  | 'SUBSCRIPTION_CHECK'
  | 'SUBSCRIPTION_VALIDATED'
  | 'RATE_LIMIT_HIT'
  | 'VALIDATION_FAILED'
  | 'API_ERROR';

// Audit log entry format (compliant with common log aggregation standards)
interface AuditLogEntry {
  type: 'AUDIT';
  timestamp: string;
  action: AuditAction;
  userId?: string;
  ip?: string;
  userAgent?: string;
  route?: string;
  success: boolean;
  metadata?: Record<string, unknown>;
}

/**
 * Get client IP from request headers
 * Handles various proxy configurations
 */
function getClientIP(request: NextRequest): string {
  // Check common proxy headers
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    // x-forwarded-for can contain multiple IPs; first one is the client
    return forwardedFor.split(',')[0].trim();
  }

  const realIP = request.headers.get('x-real-ip');
  if (realIP) {
    return realIP;
  }

  // Vercel-specific header
  const vercelIP = request.headers.get('x-vercel-forwarded-for');
  if (vercelIP) {
    return vercelIP.split(',')[0].trim();
  }

  // Fallback - may be localhost in development
  return 'unknown';
}

/**
 * Get user agent from request
 */
function getUserAgent(request: NextRequest): string {
  return request.headers.get('user-agent') || 'unknown';
}

/**
 * Anonymize user ID for logging (GDPR/privacy compliance)
 * Shows first 8 characters for correlation without full exposure
 */
function anonymizeUserId(userId?: string): string | undefined {
  if (!userId) return undefined;
  if (userId.length <= 8) return userId;
  return userId.slice(0, 8) + '...';
}

/**
 * Log an audit entry as structured JSON
 * In production, this would be sent to a log aggregation service
 */
function logAuditEntry(entry: AuditLogEntry): void {
  // Output as JSON for log aggregation (CloudWatch, Datadog, etc.)
  console.log(JSON.stringify(entry));
}

export interface AuditContext {
  request?: NextRequest;
  userId?: string;
  route?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Log an audit event
 */
export function audit(
  action: AuditAction,
  success: boolean,
  context: AuditContext = {}
): void {
  const { request, userId, route, metadata } = context;

  const entry: AuditLogEntry = {
    type: 'AUDIT',
    timestamp: new Date().toISOString(),
    action,
    userId: anonymizeUserId(userId),
    ip: request ? getClientIP(request) : undefined,
    userAgent: request ? getUserAgent(request) : undefined,
    route: route || (request ? new URL(request.url).pathname : undefined),
    success,
    metadata,
  };

  logAuditEntry(entry);
}

// Convenience methods for common audit events

export function auditAuthLogin(request: NextRequest, userId: string, success: boolean): void {
  audit('AUTH_LOGIN', success, { request, userId });
}

export function auditAuthFailed(request: NextRequest, reason: string): void {
  audit('AUTH_FAILED', false, { request, metadata: { reason } });
}

export function auditChatCreate(request: NextRequest, userId: string, chatId?: string): void {
  audit('CHAT_CREATE', true, { request, userId, metadata: { chatId } });
}

export function auditChatMessage(request: NextRequest, userId: string, chatId?: string): void {
  audit('CHAT_MESSAGE', true, { request, userId, metadata: { chatId } });
}

export function auditDevotionalGenerate(
  request: NextRequest,
  userId: string,
  topic: string,
  days: number
): void {
  audit('DEVOTIONAL_GENERATE', true, {
    request,
    userId,
    metadata: { topic: topic.slice(0, 50), days },
  });
}

export function auditStudyAccess(
  request: NextRequest,
  userId: string,
  studyType: 'context' | 'word' | 'original-language' | 'related-verses'
): void {
  audit('STUDY_ACCESS', true, { request, userId, metadata: { studyType } });
}

export function auditPrayerScripture(request: NextRequest, userId: string): void {
  audit('PRAYER_SCRIPTURE', true, { request, userId });
}

export function auditSubscriptionCheck(
  request: NextRequest,
  userId: string,
  isPro: boolean
): void {
  audit('SUBSCRIPTION_CHECK', true, {
    request,
    userId,
    metadata: { isPro },
  });
}

export function auditRateLimitHit(request: NextRequest, identifier: string): void {
  audit('RATE_LIMIT_HIT', false, {
    request,
    metadata: { identifier: anonymizeUserId(identifier) },
  });
}

export function auditValidationFailed(
  request: NextRequest,
  route: string,
  errors: string
): void {
  audit('VALIDATION_FAILED', false, {
    request,
    route,
    metadata: { errors },
  });
}

export function auditApiError(
  request: NextRequest,
  userId: string | undefined,
  route: string,
  errorCode: string
): void {
  audit('API_ERROR', false, {
    request,
    userId,
    route,
    metadata: { errorCode },
  });
}
