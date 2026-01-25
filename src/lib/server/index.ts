/**
 * Server-side utilities
 * Re-exports all server-side validation and protection utilities
 */

export { validateAuth, getUserId, type AuthUser, type AuthResult } from './auth';
export { getSubscriptionStatus, clearSubscriptionCache, clearAllSubscriptionCache, isDebugFreeUserMode, DEBUG_FREE_USER_HEADER, type SubscriptionStatus } from './revenuecat';
export { getUsageCounts, validateUsageLimits, canSendMessageToChat, getCloudKitToken, FREE_TIER_LIMITS, type UsageCounts, type UsageValidation } from './usage-limits';
export { protectRoute, requireAuth, requirePro, type FeatureType, type ProtectionResult, type ProtectionOptions } from './api-protection';

// Production hardening utilities
export { validateRequest, chatStreamSchema, chatCreateSchema, chatTitleSchema, devotionalGenerateSchema, prayerScripturesSchema, studyContextSchema, studyWordSchema, studyOriginalLanguageSchema, studyRelatedVersesSchema } from './validation';
export { checkRateLimit, getRateLimitConfig, getRateLimitHeaders, createRateLimitResponse, type RateLimitConfig, type RateLimitResult } from './rate-limiter';
export { handleError, handleValidationError, logSuccess, type ErrorCode, type HandleErrorOptions } from './error-handler';
export { audit, auditAuthLogin, auditAuthFailed, auditChatCreate, auditChatMessage, auditDevotionalGenerate, auditStudyAccess, auditPrayerScripture, auditSubscriptionCheck, auditRateLimitHit, auditValidationFailed, auditApiError, type AuditAction, type AuditContext } from './audit-logger';
