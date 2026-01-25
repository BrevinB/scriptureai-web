import { OpenAI } from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import { protectRoute } from '@/lib/server';
import { validateRequest, devotionalGenerateSchema, type DevotionalGenerateInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditDevotionalGenerate } from '@/lib/server/audit-logger';

// Lazy initialize OpenAI client
let openaiClient: OpenAI | null = null;

function getOpenAI(): OpenAI {
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY,
      timeout: 60000, // 60 second timeout
      maxRetries: 2,
    });
  }
  return openaiClient;
}

interface DevotionalResponse {
  title: string;
  scripture: string;
  scriptureText: string;
  reflection: string;
  application: string;
  prayer: string;
  questions: string[];
}

export async function POST(request: NextRequest) {
  const route = '/api/devotional/generate';

  try {
    // Check authentication and devotional creation limits
    const protection = await protectRoute(request, {
      feature: 'devotional',
      checkDevotionalLimit: true,
    });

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

    const validation = validateRequest(devotionalGenerateSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { topic, numberOfDays, numberOfQuestions } = validation.data as DevotionalGenerateInput;

    // Audit log the devotional generation
    auditDevotionalGenerate(request, protection.user?.id || 'unknown', topic, numberOfDays);

    const openai = getOpenAI();

    if (numberOfDays === 1) {
      // Generate single devotional
      const devotional = await generateSingleDevotional(openai, topic, numberOfQuestions);
      return NextResponse.json({ devotionals: [devotional] });
    } else {
      // Generate series
      const devotionals = await generateDevotionalSeries(openai, topic, numberOfDays, numberOfQuestions);
      return NextResponse.json({ devotionals });
    }
  } catch (error) {
    return handleError(error, { route });
  }
}

async function generateSingleDevotional(
  _openai: OpenAI,
  topic: string,
  numberOfQuestions: number
): Promise<DevotionalResponse> {
  // Use fetch directly to avoid potential SDK issues
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    throw new Error('OpenAI API key not configured');
  }

  const requestBody = {
    model: 'gpt-4o-mini',
    messages: [
      {
        role: 'system',
        content: `You are a Christian devotional writer. Create a devotional about the given topic. Return JSON with these exact keys:
{
  "title": "short title (max 8 words)",
  "scripture": "Book Chapter:Verse",
  "scriptureText": "verse text (max 50 words)",
  "reflection": "reflection paragraph (max 100 words)",
  "application": "application paragraph (max 60 words)",
  "prayer": "prayer paragraph (max 60 words)",
  "questions": ["question 1", "question 2", ...]
}
Keep all text concise. Include exactly ${numberOfQuestions} questions.`,
      },
      {
        role: 'user',
        content: `Topic: ${topic}`,
      },
    ],
    temperature: 0.7,
    max_tokens: 1500,
    response_format: { type: 'json_object' },
  };

  console.log('Making OpenAI request for topic:', topic);

  const response = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    console.error('OpenAI API error:', response.status, errorText);
    throw new Error(`OpenAI API error: ${response.status}`);
  }

  const data = await response.json();
  console.log('OpenAI response received, finish_reason:', data.choices?.[0]?.finish_reason);

  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('No response content from AI');
  }

  console.log('Content length:', content.length);

  // Check if response was truncated
  if (data.choices?.[0]?.finish_reason === 'length') {
    console.error('Response was truncated due to token limit');
    throw new Error('AI response was truncated - try a simpler request');
  }

  // Parse JSON response
  try {
    const parsed = JSON.parse(content) as DevotionalResponse;
    // Validate required fields
    if (!parsed.title || !parsed.scripture || !parsed.reflection) {
      console.error('Missing required fields in parsed response:', Object.keys(parsed));
      throw new Error('Missing required fields');
    }
    console.log('Successfully parsed devotional:', parsed.title);
    return parsed;
  } catch {
    console.error('Failed to parse devotional JSON. First 500 chars:', content.substring(0, 500));
    console.error('Last 100 chars:', content.substring(content.length - 100));
    throw new Error('Failed to parse AI response as JSON');
  }
}

async function generateDevotionalSeries(
  openai: OpenAI,
  topic: string,
  numberOfDays: number,
  numberOfQuestions: number
): Promise<DevotionalResponse[]> {
  const prompt = `Create a ${numberOfDays}-day devotional series about "${topic}".

Return a JSON object with a "devotionals" array containing ${numberOfDays} items. Each item should have:
- title: devotional title for that day
- scripture: Book Chapter:Verse
- scriptureText: the full verse text (keep concise)
- reflection: 1-2 paragraphs of reflection
- application: practical application (1 paragraph)
- prayer: closing prayer (1 paragraph)
- questions: array of ${numberOfQuestions} reflection questions

Make each day build on the previous one. Keep each devotional concise.`;

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini', // Use mini for cost efficiency, works well with json_object mode
    messages: [
      {
        role: 'system',
        content: 'You are a thoughtful Christian devotional writer creating multi-day series. Return valid JSON only. Keep each devotional concise to fit within token limits.',
      },
      {
        role: 'user',
        content: prompt,
      },
    ],
    temperature: 0.7,
    max_tokens: 4000,
    response_format: { type: 'json_object' },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('No response from AI');
  }

  // Parse JSON response
  try {
    const parsed = JSON.parse(content);
    // Handle both array and object with devotionals key
    if (Array.isArray(parsed)) {
      return parsed as DevotionalResponse[];
    } else if (parsed.devotionals && Array.isArray(parsed.devotionals)) {
      return parsed.devotionals as DevotionalResponse[];
    } else {
      throw new Error('Unexpected response format');
    }
  } catch {
    console.error('Failed to parse series JSON:', content);
    throw new Error('Failed to parse AI response as JSON');
  }
}
