import { NextRequest, NextResponse } from 'next/server';
import { requirePro } from '@/lib/server';
import { validateRequest, studyRelatedVersesSchema, type StudyRelatedVersesInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditStudyAccess } from '@/lib/server/audit-logger';

export async function POST(request: NextRequest) {
  const route = '/api/study/related-verses';

  try {
    // Related verses require Pro subscription (part of verse insights)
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

    const validation = validateRequest(studyRelatedVersesSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const { reference, verseText, translation } = validation.data as StudyRelatedVersesInput;

    // Audit log the study access
    auditStudyAccess(request, protection.user?.id || 'unknown', 'related-verses');

    const apiKey = process.env.OPENAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'OpenAI API key not configured' },
        { status: 500 }
      );
    }

    const prompt = `Find verses related to this Bible passage:

Reference: ${reference}
Text: "${verseText}"
Translation: ${translation || 'ESV'}

Return a JSON object with this structure:
{
  "relatedVerses": [
    {
      "reference": "verse reference",
      "text": "verse text in ${translation || 'ESV'}",
      "relationshipType": "Parallel" | "Cross-Reference" | "Theme" | "Fulfillment",
      "explanation": "brief 1-sentence explanation of the relationship"
    }
  ]
}

Include 5-7 related verses with diverse relationship types.`;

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
            content: 'You are a biblical scholar finding cross-references and related passages. Be accurate with verse references and provide concise explanations.',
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

    // Validate and add IDs
    const relatedVerses = (parsed.relatedVerses || []).map(
      (verse: { reference: string; text: string; relationshipType: string; explanation: string }, index: number) => ({
        id: `related-${index}`,
        reference: verse.reference || '',
        text: verse.text || '',
        relationshipType: verse.relationshipType || 'Cross-Reference',
        explanation: verse.explanation || '',
      })
    );

    return NextResponse.json({ relatedVerses });
  } catch (error) {
    return handleError(error, { route });
  }
}
