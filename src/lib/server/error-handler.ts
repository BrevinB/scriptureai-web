/**
 * Centralized Error Handler
 * Structured error logging and consistent error responses
 */

import { NextResponse } from 'next/server';
import OpenAI from 'openai';

// Type guard for OpenAI API errors
interface OpenAIAPIError {
  status?: number;
  message: string;
  type?: string;
}

function isOpenAIError(error: unknown): error is OpenAIAPIError {
  return (
    error instanceof OpenAI.APIError ||
    (error !== null &&
      typeof error === 'object' &&
      'status' in error &&
      'message' in error)
  );
}

// Error codes for categorization
export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'AUTH_REQUIRED'
  | 'SUBSCRIPTION_REQUIRED'
  | 'RATE_LIMIT'
  | 'OPENAI_ERROR'
  | 'OPENAI_RATE_LIMIT'
  | 'OPENAI_AUTH_ERROR'
  | 'OPENAI_QUOTA_EXCEEDED'
  | 'PARSE_ERROR'
  | 'INTERNAL_ERROR'
  | 'NOT_FOUND'
  | 'BAD_REQUEST';

// Structured error log format
interface ErrorLogEntry {
  type: 'ERROR';
  timestamp: string;
  route: string;
  userId?: string;
  error: string;
  code: ErrorCode;
  statusCode: number;
  stack?: string;
  metadata?: Record<string, unknown>;
}

// Error response format sent to clients
interface ErrorResponse {
  error: string;
  code: ErrorCode;
  details?: string;
}

/**
 * Log error as structured JSON for log aggregation services
 */
function logError(entry: ErrorLogEntry): void {
  // In production, this would go to CloudWatch, Datadog, etc.
  // For now, output as JSON to console
  console.error(JSON.stringify(entry));
}

/**
 * Get anonymized user ID for logging (first 8 chars)
 */
function anonymizeUserId(userId?: string): string | undefined {
  if (!userId) return undefined;
  return userId.slice(0, 8) + '...';
}

/**
 * Handle OpenAI-specific errors
 */
function handleOpenAIError(
  error: OpenAIAPIError,
  route: string,
  userId?: string
): NextResponse<ErrorResponse> {
  let code: ErrorCode = 'OPENAI_ERROR';
  let message = 'An error occurred with the AI service';
  let statusCode = 500;

  if (error.status === 401) {
    code = 'OPENAI_AUTH_ERROR';
    message = 'AI service authentication failed';
    statusCode = 500; // Don't expose internal auth issues
  } else if (error.status === 429) {
    code = 'OPENAI_RATE_LIMIT';
    message = 'AI service is temporarily unavailable. Please try again in a moment.';
    statusCode = 503;
  } else if (error.status === 402 || error.message?.includes('quota')) {
    code = 'OPENAI_QUOTA_EXCEEDED';
    message = 'AI service quota exceeded. Please try again later.';
    statusCode = 503;
  }

  const logEntry: ErrorLogEntry = {
    type: 'ERROR',
    timestamp: new Date().toISOString(),
    route,
    userId: anonymizeUserId(userId),
    error: error.message,
    code,
    statusCode,
    metadata: {
      openaiStatus: error.status,
      openaiType: error.type,
    },
  };

  logError(logEntry);

  return NextResponse.json({ error: message, code }, { status: statusCode });
}

/**
 * Handle JSON parsing errors
 */
function handleParseError(
  error: Error,
  route: string,
  userId?: string
): NextResponse<ErrorResponse> {
  const logEntry: ErrorLogEntry = {
    type: 'ERROR',
    timestamp: new Date().toISOString(),
    route,
    userId: anonymizeUserId(userId),
    error: 'Failed to parse AI response',
    code: 'PARSE_ERROR',
    statusCode: 500,
    metadata: {
      originalError: error.message,
    },
  };

  logError(logEntry);

  return NextResponse.json(
    {
      error: 'Failed to process AI response. Please try again.',
      code: 'PARSE_ERROR',
    },
    { status: 500 }
  );
}

/**
 * Handle validation errors
 */
export function handleValidationError(
  message: string,
  route: string,
  userId?: string
): NextResponse<ErrorResponse> {
  const logEntry: ErrorLogEntry = {
    type: 'ERROR',
    timestamp: new Date().toISOString(),
    route,
    userId: anonymizeUserId(userId),
    error: message,
    code: 'VALIDATION_ERROR',
    statusCode: 400,
  };

  logError(logEntry);

  return NextResponse.json(
    {
      error: message,
      code: 'VALIDATION_ERROR',
    },
    { status: 400 }
  );
}

export interface HandleErrorOptions {
  route: string;
  userId?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Main error handler - determines error type and returns appropriate response
 */
export function handleError(
  error: unknown,
  options: HandleErrorOptions
): NextResponse<ErrorResponse> {
  const { route, userId, metadata } = options;

  // Handle OpenAI errors
  if (isOpenAIError(error)) {
    return handleOpenAIError(error, route, userId);
  }

  // Handle JSON parse errors
  if (error instanceof SyntaxError && error.message.includes('JSON')) {
    return handleParseError(error, route, userId);
  }

  // Handle standard errors
  const errorMessage = error instanceof Error ? error.message : 'An unexpected error occurred';
  const errorStack = error instanceof Error ? error.stack : undefined;

  // Check for specific error patterns
  let code: ErrorCode = 'INTERNAL_ERROR';
  let statusCode = 500;
  let clientMessage = 'An error occurred while processing your request';

  if (errorMessage.includes('parse') || errorMessage.includes('JSON')) {
    code = 'PARSE_ERROR';
    clientMessage = 'Failed to process response. Please try again.';
  } else if (errorMessage.includes('not found')) {
    code = 'NOT_FOUND';
    statusCode = 404;
    clientMessage = 'The requested resource was not found';
  }

  const logEntry: ErrorLogEntry = {
    type: 'ERROR',
    timestamp: new Date().toISOString(),
    route,
    userId: anonymizeUserId(userId),
    error: errorMessage,
    code,
    statusCode,
    stack: errorStack,
    metadata,
  };

  logError(logEntry);

  return NextResponse.json(
    {
      error: clientMessage,
      code,
    },
    { status: statusCode }
  );
}

/**
 * Create a success log entry (for important operations)
 */
export function logSuccess(
  route: string,
  operation: string,
  userId?: string,
  metadata?: Record<string, unknown>
): void {
  const entry = {
    type: 'SUCCESS',
    timestamp: new Date().toISOString(),
    route,
    operation,
    userId: anonymizeUserId(userId),
    metadata,
  };

  console.log(JSON.stringify(entry));
}
