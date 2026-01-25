import { NextRequest, NextResponse } from 'next/server';
import { requirePro } from '@/lib/server';
import { validateRequest, prayerScripturesSchema, type PrayerScripturesInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditPrayerScripture } from '@/lib/server/audit-logger';

interface ScriptureSuggestion {
  reference: string;
  text: string;
  relevance: string;
}

export async function POST(request: NextRequest) {
  const route = '/api/prayer/scriptures';

  try {
    // Prayer scripture suggestions require Pro subscription
    const protection = await requirePro(request, 'prayer_guidance');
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

    const validation = validateRequest(prayerScripturesSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { prayerRequest } = validation.data as PrayerScripturesInput;

    // Audit log the prayer scripture request
    auditPrayerScripture(request, protection.user?.id || 'unknown');

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured' },
        { status: 500 }
      );
    }

    const prompt = `For this prayer request: "${prayerRequest}"

Suggest 3-5 Bible verses that would be encouraging and relevant to pray alongside this request.

Return a JSON object with this exact structure:
{
  "suggestions": [
    {
      "reference": "Book Chapter:Verse",
      "text": "the verse text",
      "relevance": "brief explanation"
    }
  ]
}`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: 'You are a compassionate prayer guide helping believers find relevant Scripture. Return valid JSON with a "suggestions" array. Keep verse texts concise (under 100 characters) and relevance explanations brief (under 50 characters).',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 2000,
        response_format: { type: 'json_object' },
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('OpenAI API error:', response.status, errorText);
      return NextResponse.json(
        { error: `OpenAI API error: ${response.status}` },
        { status: 500 }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return NextResponse.json(
        { error: 'No response from AI' },
        { status: 500 }
      );
    }

    // Clean up any markdown formatting that might have snuck in
    let cleanContent = content.trim();
    if (cleanContent.startsWith('```json')) {
      cleanContent = cleanContent.slice(7);
    }
    if (cleanContent.startsWith('```')) {
      cleanContent = cleanContent.slice(3);
    }
    if (cleanContent.endsWith('```')) {
      cleanContent = cleanContent.slice(0, -3);
    }
    cleanContent = cleanContent.trim();

    // Parse JSON response
    try {
      const parsed = JSON.parse(cleanContent);

      // Handle both object wrapper format and direct array
      const suggestions: ScriptureSuggestion[] = Array.isArray(parsed)
        ? parsed
        : parsed.suggestions;

      // Validate the structure
      if (!Array.isArray(suggestions)) {
        throw new Error('Response does not contain suggestions array');
      }

      // Ensure each suggestion has required fields
      const validatedSuggestions = suggestions.map((s, index) => ({
        id: `suggestion-${index}`,
        reference: s.reference || 'Unknown Reference',
        text: s.text || '',
        relevance: s.relevance || '',
      }));

      return NextResponse.json({ suggestions: validatedSuggestions });
    } catch {
      console.error('Failed to parse scripture suggestions JSON:', cleanContent);
      return NextResponse.json(
        { error: 'Failed to parse AI response' },
        { status: 500 }
      );
    }
  } catch (error) {
    return handleError(error, { route });
  }
}
