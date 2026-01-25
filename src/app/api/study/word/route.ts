import { NextRequest, NextResponse } from 'next/server';
import { requirePro } from '@/lib/server';
import { validateRequest, studyWordSchema, type StudyWordInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditStudyAccess } from '@/lib/server/audit-logger';

export async function POST(request: NextRequest) {
  const route = '/api/study/word';

  try {
    // Word study (Greek/Hebrew) requires Pro subscription
    const protection = await requirePro(request, 'greek_hebrew');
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

    const validation = validateRequest(studyWordSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { searchTerm } = validation.data as StudyWordInput;

    // Audit log the study access
    auditStudyAccess(request, protection.user?.id || 'unknown', 'word');

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured' },
        { status: 500 }
      );
    }

    const prompt = `Provide a comprehensive word study for: "${searchTerm}"

This could be:
- An English word (e.g., "love", "faith", "grace")
- A Greek word (e.g., "agape", "pistis")
- A Hebrew word (e.g., "shalom", "hesed")
- A Strong's number (e.g., "G26", "H3068")

Return a JSON object with this exact structure:
{
  "searchTerm": "original search term",
  "strongsNumber": "Strong's number (G#### or H####)",
  "originalWord": "word in Greek/Hebrew characters",
  "transliteration": "transliteration in English letters",
  "definition": "comprehensive 2-3 sentence definition",
  "occurrences": approximate number of occurrences in Scripture,
  "relatedVerses": ["verse reference 1", "verse reference 2", "verse reference 3", "verse reference 4", "verse reference 5"]
}

Include 5-7 key verses where this word appears prominently.`;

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
            content: 'You are a biblical languages expert providing accurate word studies with Strong\'s numbers. Be precise with definitions and verse references.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
        max_tokens: 1500,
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

    return NextResponse.json({
      searchTerm: parsed.searchTerm || searchTerm,
      strongsNumber: parsed.strongsNumber || '',
      originalWord: parsed.originalWord || '',
      transliteration: parsed.transliteration || '',
      definition: parsed.definition || '',
      occurrences: parsed.occurrences || 0,
      relatedVerses: parsed.relatedVerses || [],
    });
  } catch (error) {
    return handleError(error, { route });
  }
}
