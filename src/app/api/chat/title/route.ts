import { OpenAI } from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server';
import { validateRequest, chatTitleSchema, type ChatTitleInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';

// Lazy initialize OpenAI client
let openaiClient: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
    });
  }
  return openaiClient;
}

export async function POST(request: NextRequest) {
  const route = '/api/chat/title';

  try {
    // Title generation requires authentication
    const protection = await requireAuth(request);
    if (!protection.authorized) {
      return protection.error;
    }

    // Parse and validate request body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return handleValidationError('Invalid JSON in request body', route);
    }

    const validation = validateRequest(chatTitleSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { message } = validation.data as ChatTitleInput;

    // Generate a concise title (matching iOS app behavior)
    const response = await getOpenAI().chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: `Generate a very short, concise title (2-5 words) for this Bible/faith question.
The title should capture the essence of the question.
Do not use quotes. Do not include punctuation.
Return ONLY the title, nothing else.`,
        },
        {
          role: 'user',
          content: message,
        },
      ],
      temperature: 0.7,
      max_tokens: 20,
    });

    let title = response.choices[0]?.message?.content?.trim() || 'New Chat';

    // Clean up title (matching iOS optimizeTitleLength)
    title = title
      .replace(/"/g, '')
      .replace(/"/g, '')
      .replace(/"/g, '')
      .trim();

    // Limit to 25 characters
    if (title.length > 25) {
      const words = title.split(/\s+/);
      let result = '';
      for (const word of words) {
        const testTitle = result ? `${result} ${word}` : word;
        if (testTitle.length <= 25) {
          result = testTitle;
        } else {
          break;
        }
      }
      title = result || title.slice(0, 22) + '...';
    }

    return NextResponse.json({ title });
  } catch (error) {
    return handleError(error, { route });
  }
}
