import { NextRequest, NextResponse } from 'next/server';
import { requirePro } from '@/lib/server';
import { validateRequest, studyOriginalLanguageSchema, type StudyOriginalLanguageInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditStudyAccess } from '@/lib/server/audit-logger';

interface WordBreakdown {
  original: string;
  transliteration: string;
  strongs?: string;
  meaning: string;
}

export async function POST(request: NextRequest) {
  const route = '/api/study/original-language';

  try {
    // Greek/Hebrew studies require Pro subscription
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

    const validation = validateRequest(studyOriginalLanguageSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { reference, verseText } = validation.data as StudyOriginalLanguageInput;

    // Audit log the study access
    auditStudyAccess(request, protection.user?.id || 'unknown', 'original-language');

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured' },
        { status: 500 }
      );
    }

    const prompt = `Provide the original language analysis for this Bible verse:

Reference: ${reference}
English Text: "${verseText}"

Determine if this is Old Testament (Hebrew) or New Testament (Greek).

Return a JSON object with this exact structure:
{
  "language": "Hebrew" or "Greek",
  "originalText": "the complete verse in original language",
  "transliteration": "complete transliteration",
  "wordBreakdown": [
    {
      "original": "original word",
      "transliteration": "transliteration",
      "strongs": "Strong's number (H#### or G####)",
      "meaning": "brief definition"
    }
  ]
}

Include 5-8 key words in the breakdown, focusing on theologically significant terms.`;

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
            content: 'You are a biblical languages expert providing accurate Greek and Hebrew analysis with Strong\'s numbers. Be precise with transliterations and definitions.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.3,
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

    const parsed = JSON.parse(content);

    // Validate and add IDs to word breakdown
    const wordBreakdown: WordBreakdown[] = (parsed.wordBreakdown || []).map(
      (word: WordBreakdown, index: number) => ({
        id: `word-${index}`,
        original: word.original || '',
        transliteration: word.transliteration || '',
        strongs: word.strongs || undefined,
        meaning: word.meaning || '',
      })
    );

    return NextResponse.json({
      language: parsed.language || 'Unknown',
      originalText: parsed.originalText || '',
      transliteration: parsed.transliteration || '',
      wordBreakdown,
    });
  } catch (error) {
    return handleError(error, { route });
  }
}
