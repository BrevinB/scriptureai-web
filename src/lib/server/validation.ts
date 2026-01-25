/**
 * API Request Validation Schemas
 * Production-grade validation with Zod
 */

import { z } from 'zod';

// Response mode enum matching the iOS app
const responseModeSchema = z.enum(['quick', 'balanced', 'deep', 'general']).default('balanced');

// Chat message schema
const chatMessageSchema = z.object({
  role: z.enum(['user', 'assistant', 'system']),
  content: z.string().min(1, 'Message content cannot be empty').max(50000, 'Message too long'),
});

// Chat stream request
export const chatStreamSchema = z.object({
  messages: z
    .array(chatMessageSchema)
    .min(1, 'At least one message is required')
    .max(100, 'Too many messages in conversation'),
  responseMode: responseModeSchema,
  bibleTranslation: z.string().min(1).max(20).default('ESV'),
  denomination: z.string().max(100).optional(),
  chatRecordName: z.string().max(100).optional(),
});

// Chat create request
export const chatCreateSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100, 'Title too long'),
  category: z.string().max(50).default('general'),
});

// Chat title generation request
export const chatTitleSchema = z.object({
  message: z.string().min(1, 'Message is required').max(5000, 'Message too long'),
});

// Devotional generation request
export const devotionalGenerateSchema = z.object({
  topic: z.string().min(1, 'Topic is required').max(500, 'Topic too long'),
  numberOfDays: z.number().int().min(1).max(30).default(1),
  numberOfQuestions: z.number().int().min(1).max(10).default(3),
});

// Prayer scriptures request
export const prayerScripturesSchema = z.object({
  prayerRequest: z.string().min(10, 'Prayer request must be at least 10 characters').max(2000, 'Prayer request too long'),
});

// Study context request
export const studyContextSchema = z.object({
  reference: z.string().min(1, 'Reference is required').max(100),
  verseText: z.string().min(1, 'Verse text is required').max(2000),
  translation: z.string().max(20).default('ESV'),
});

// Word study request
export const studyWordSchema = z.object({
  searchTerm: z.string().min(2, 'Search term must be at least 2 characters').max(100, 'Search term too long'),
});

// Original language request
export const studyOriginalLanguageSchema = z.object({
  reference: z.string().min(1, 'Reference is required').max(100),
  verseText: z.string().min(1, 'Verse text is required').max(2000),
});

// Related verses request
export const studyRelatedVersesSchema = z.object({
  reference: z.string().min(1, 'Reference is required').max(100),
  verseText: z.string().min(1, 'Verse text is required').max(2000),
  translation: z.string().max(20).default('ESV'),
});

// Validation result type
export interface ValidationResult<T> {
  success: boolean;
  data?: T;
  error?: string;
  details?: z.ZodIssue[];
}

/**
 * Validate request body against a Zod schema
 * Returns a typed result with the parsed data or error message
 */
export function validateRequest<T>(
  schema: z.ZodSchema<T>,
  data: unknown
): ValidationResult<T> {
  try {
    const result = schema.safeParse(data);

    if (result.success) {
      return {
        success: true,
        data: result.data,
      };
    }

    // Format validation errors for user-friendly message
    const errors = result.error.issues.map((issue) => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    });

    return {
      success: false,
      error: errors.join('; '),
      details: result.error.issues,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Validation failed',
    };
  }
}

// Type exports for use in route handlers
export type ChatStreamInput = z.infer<typeof chatStreamSchema>;
export type ChatCreateInput = z.infer<typeof chatCreateSchema>;
export type ChatTitleInput = z.infer<typeof chatTitleSchema>;
export type DevotionalGenerateInput = z.infer<typeof devotionalGenerateSchema>;
export type PrayerScripturesInput = z.infer<typeof prayerScripturesSchema>;
export type StudyContextInput = z.infer<typeof studyContextSchema>;
export type StudyWordInput = z.infer<typeof studyWordSchema>;
export type StudyOriginalLanguageInput = z.infer<typeof studyOriginalLanguageSchema>;
export type StudyRelatedVersesInput = z.infer<typeof studyRelatedVersesSchema>;
