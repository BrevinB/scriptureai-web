import { OpenAI } from 'openai';
import { NextRequest, NextResponse } from 'next/server';
import { protectRoute } from '@/lib/server';
import { validateRequest, chatStreamSchema, type ChatStreamInput } from '@/lib/server/validation';
import { handleError, handleValidationError } from '@/lib/server/error-handler';
import { auditChatMessage } from '@/lib/server/audit-logger';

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

// Response mode types
type ResponseMode = 'quick' | 'balanced' | 'deep' | 'general';

// Build system prompt based on settings and mode (matching iOS ChatViewModel.swift)
function buildSystemPrompt(
  mode: ResponseMode,
  bibleTranslation: string,
  denomination: string
): string {
  const modeInstructions = getModeInstructions(mode, bibleTranslation);

  return `You are a knowledgeable and compassionate ${denomination.toLowerCase()} Christian theologian and Bible teacher. Walk people through Scripture with warmth, clarity, and biblical depth while respecting ${denomination} traditions.

WRITING RULES (CRITICAL):
- Be CONCISE. Respect the reader's time. Every sentence must earn its place.
- Lead with the answer, not background or context.
- No filler phrases: avoid "It's important to note...", "As we can see...", "It's worth mentioning..."
- One idea per sentence. Active voice only.
- If you can say it in 5 words, don't use 10.
- Don't repeat the user's question back to them.

CONTENT GUIDELINES:
- Biblical Grounding: Bible is your primary source. Format quotes as: "Verse text" (Book Ch:V, ${bibleTranslation})
- Pastoral Tone: Warm and encouraging, like a trusted mentor - but still concise.
- Practical: Connect Scripture to daily life and discipleship.
- Balanced: Honor ${denomination} distinctives while acknowledging other perspectives.

RESPONSE FORMAT & LENGTH:

CRITICAL INSTRUCTION: You may see messages in this conversation that use different formats (JSON, prose, or hybrid). COMPLETELY IGNORE the format of previous messages. The user has now selected a specific response mode for THIS response only. Follow ONLY the instructions below for your current response:

${modeInstructions}

IMPORTANT: Previous messages in this conversation may be in different formats. Do NOT copy or mimic their format. Use ONLY the format specified above for this response.

Always maintain your pastoral heart and theological depth regardless of format.`;
}

// Get mode-specific instructions (matching iOS app prompts exactly)
function getModeInstructions(mode: ResponseMode, bibleTranslation: string): string {
  switch (mode) {
    case 'quick':
      return `QUICK MODE (120-180 words): Return this JSON only:

{
    "mode": "quick",
    "answer": "Direct 2-4 sentence answer that fully addresses the question with helpful context",
    "verse": {"ref": "Book Ch:V", "text": "Full verse text", "translation": "${bibleTranslation}"},
    "takeaway": "One specific, actionable insight"
}

RULES:
- Lead with the answer immediately, no preamble
- Answer should be complete and informative (2-4 sentences), not just a one-liner
- Include relevant details that make the answer useful
- Maximum ONE verse
- Takeaway must be concrete and actionable
- No filler phrases ("It's worth noting...", "As we can see...")`;

    case 'balanced':
      return `BALANCED MODE (300-400 words): Return this JSON:

{
    "mode": "balanced",
    "summary": "3-4 sentence core answer that thoroughly addresses the question",
    "insights": ["Insight 1 (1-2 sentences with helpful detail)", "Insight 2 (1-2 sentences)", "Insight 3 (1-2 sentences)"],
    "verses": [{"ref": "Book Ch:V", "text": "Full verse", "translation": "${bibleTranslation}"}],
    "application": "One clear, practical step to apply this today"
}

RULES:
- Summary answers the question directly and thoroughly
- Each insight should be substantive (1-2 sentences) with useful detail
- Maximum 2 verses
- Application must be specific and actionable (not vague like "pray about it")
- No filler phrases, no repetition of the question
- Active voice only`;

    case 'deep':
      return `DEEP STUDY MODE (500-700 words max): Return this JSON:

{
    "mode": "deep",
    "overview": "Core thesis in 1-2 sentences",
    "content": ["Paragraph 1", "Paragraph 2", "Paragraph 3", "Paragraph 4"],
    "keyVerses": [{"ref": "Book Ch:V", "text": "Full verse", "translation": "${bibleTranslation}", "context": "Brief significance"}],
    "steps": ["Practical step 1", "Practical step 2"],
    "reflection": "Closing thought or question for meditation"
}

RULES:
- Overview states the main point immediately
- 4 focused paragraphs (not 6-8), each advancing the argument
- Maximum 3 key verses with brief context for each
- Steps must be specific actions, not general advice
- No repetition between sections
- Cut any sentence that doesn't add new information
- Write with density - every sentence earns its place`;

    case 'general':
    default:
      return `GENERAL MODE (150-400 words): Respond naturally in plain text without JSON.

RULES:
- Lead with the answer, not background
- Include Scripture references inline as "verse text" (Reference, Translation)
- Be helpful but concise - respect the reader's time
- No filler phrases or unnecessary preamble
- Every paragraph should add value`;
  }
}

// Get mode reminder (sent as final system message for emphasis)
function getModeReminder(mode: ResponseMode): string {
  switch (mode) {
    case 'quick':
      return 'REMINDER: QUICK mode selected. 120-180 words. Use the quick JSON with answer/verse/takeaway. Answer should be 2-4 complete sentences.';
    case 'balanced':
      return 'REMINDER: BALANCED mode selected. 300-400 words. Use summary/insights/verses/application JSON. Summary = 3-4 sentences, insights = 1-2 sentences each.';
    case 'deep':
      return 'REMINDER: DEEP STUDY mode selected. 500-700 words MAX. Use overview/content/keyVerses/steps/reflection JSON. 4 paragraphs, not 6-8.';
    case 'general':
    default:
      return 'REMINDER: GENERAL mode selected. 150-400 words. Plain text only, no JSON. Lead with the answer.';
  }
}

export async function POST(request: NextRequest) {
  const route = '/api/chat/stream';

  try {
    // Parse and validate request body
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return handleValidationError('Invalid JSON in request body', route);
    }

    const validation = validateRequest(chatStreamSchema, body);
    if (!validation.success) {
      return handleValidationError(validation.error || 'Validation failed', route);
    }

    const {
      messages,
      responseMode = 'balanced',
      bibleTranslation = 'ESV',
      denomination,
      chatRecordName,
    } = validation.data as ChatStreamInput;

    // Validate authentication and check message limits
    const protection = await protectRoute(request, {
      feature: 'message',
      checkMessageLimit: chatRecordName ? { chatRecordName } : undefined,
    });

    if (!protection.authorized) {
      return protection.error;
    }

    // Audit log the chat message
    auditChatMessage(request, protection.user?.id || 'unknown', chatRecordName);

    // Build system prompt with mode-specific instructions
    const userDenomination = denomination || 'Non-denominational';
    const systemPrompt = buildSystemPrompt(responseMode, bibleTranslation, userDenomination);

    // Prepare messages for OpenAI with system prompt and mode reminder
    const openaiMessages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: 'system', content: systemPrompt },
    ];

    // Add conversation history (excluding the last user message which we'll add after the reminder)
    const lastUserMessageIndex = messages.length - 1;
    for (let i = 0; i < lastUserMessageIndex; i++) {
      openaiMessages.push({
        role: messages[i].role as 'user' | 'assistant' | 'system',
        content: messages[i].content,
      });
    }

    // Add mode reminder just before the last user message (like iOS app does)
    openaiMessages.push({
      role: 'system',
      content: getModeReminder(responseMode),
    });

    // Add the last user message
    if (messages.length > 0) {
      const lastMessage = messages[lastUserMessageIndex];
      openaiMessages.push({
        role: lastMessage.role as 'user' | 'assistant' | 'system',
        content: lastMessage.content,
      });
    }

    // Create streaming response
    const stream = await getOpenAI().chat.completions.create({
      model: 'gpt-4o', // Same model as iOS app
      messages: openaiMessages,
      stream: true,
      temperature: 0.7,
      max_tokens: responseMode === 'deep' ? 2000 : responseMode === 'balanced' ? 1200 : 600,
    });

    // Create a ReadableStream for SSE
    const encoder = new TextEncoder();

    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            const content = chunk.choices[0]?.delta?.content || '';
            if (content) {
              // Send as SSE event
              const data = JSON.stringify({ content });
              controller.enqueue(encoder.encode(`data: ${data}\n\n`));
            }

            // Check for finish reason
            if (chunk.choices[0]?.finish_reason === 'stop') {
              controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            }
          }
        } catch (error) {
          console.error('Streaming error:', error);
          const errorData = JSON.stringify({
            error: 'Streaming failed',
            message: error instanceof Error ? error.message : 'Unknown error',
          });
          controller.enqueue(encoder.encode(`data: ${errorData}\n\n`));
        } finally {
          controller.close();
        }
      },
    });

    // Return SSE response
    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', // Disable nginx buffering
      },
    });
  } catch (error) {
    return handleError(error, { route, userId: undefined });
  }
}

// Health check endpoint
export async function GET() {
  return NextResponse.json({ status: 'ok', model: 'gpt-4o-mini' });
}
