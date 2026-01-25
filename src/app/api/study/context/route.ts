import { NextRequest, NextResponse } from 'next/server';
import { requirePro } from '@/lib/server';
import { validateRequest, studyContextSchema, type StudyContextInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditStudyAccess } from '@/lib/server/audit-logger';

export async function POST(request: NextRequest) {
  const route = '/api/study/context';

  try {
    // Verse context insights require Pro subscription
    const protection = await requirePro(request, 'verse_insights');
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

    const validation = validateRequest(studyContextSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { reference, verseText, translation } = validation.data as StudyContextInput;

    // Audit log the study access
    auditStudyAccess(request, protection.user?.id || 'unknown', 'context');

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured' },
        { status: 500 }
      );
    }

    const prompt = `Explain the context of this Bible verse:

Reference: ${reference}
Text: "${verseText}"
Translation: ${translation || 'ESV'}

Provide a 200-300 word explanation covering:
1. Historical context (when written, what was happening)
2. Literary context (surrounding passages, purpose)
3. Cultural context (relevant background)
4. Key theological themes

Return a JSON object with this structure:
{
  "context": "your explanation here"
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
            content: 'You are a biblical scholar providing historical and contextual explanations of Scripture. Be accurate and educational.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 1000,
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

    const parsed = JSON.parse(content);
    return NextResponse.json({ context: parsed.context || content });
  } catch (error) {
    return handleError(error, { route });
  }
}
