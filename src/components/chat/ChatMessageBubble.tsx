'use client';

import { useMemo } from 'react';
import { BookOpen, Lightbulb, CheckCircle, MessageCircle } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ChatMessage, Citation, QuickMessage, BalancedMessage, DeepStudyMessage } from '@/types/models';

interface ChatMessageBubbleProps {
  message: ChatMessage;
  isStreaming?: boolean;
}

export function ChatMessageBubble({ message, isStreaming }: ChatMessageBubbleProps) {
  const isUser = message.role === 'user';

  // Parse structured message content
  const parsedContent = useMemo(() => {
    if (isUser || !message.content) return null;

    try {
      // Try to parse as JSON
      const trimmed = message.content.trim();
      if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        return JSON.parse(trimmed);
      }
    } catch {
      // Not JSON, return null
    }
    return null;
  }, [message.content, isUser]);

  // Determine message mode from parsed content or intendedResponseMode
  const messageMode = parsedContent?.mode || message.intendedResponseMode;

  if (isUser) {
    return <UserMessage content={message.content} />;
  }

  // While streaming structured responses, show a nice loading state
  // instead of raw JSON
  if (isStreaming && !parsedContent && message.content?.startsWith('{')) {
    return <StreamingMessageView responseMode={message.intendedResponseMode} />;
  }

  // Render based on message mode
  if (parsedContent) {
    switch (messageMode) {
      case 'quick':
        return <QuickMessageView data={parsedContent} isStreaming={isStreaming} />;
      case 'balanced':
        return <BalancedMessageView data={parsedContent} isStreaming={isStreaming} />;
      case 'deep':
        return <DeepMessageView data={parsedContent} isStreaming={isStreaming} />;
      default:
        // Fall through to general
    }
  }

  // General mode or unparsed content
  return (
    <GeneralMessageView
      content={message.content}
      citations={message.citations}
      isStreaming={isStreaming}
    />
  );
}

// User message bubble
function UserMessage({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[85%] rounded-2xl bg-primary px-4 py-3 text-primary-foreground">
        <p className="whitespace-pre-wrap text-sm">{content}</p>
      </div>
    </div>
  );
}

// Quick mode response
function QuickMessageView({
  data,
  isStreaming,
}: {
  data: QuickMessage;
  isStreaming?: boolean;
}) {
  return (
    <div className="flex justify-start">
      <Card className="max-w-[90%] overflow-hidden">
        <div className="p-4">
          {/* Answer */}
          <p className="text-sm leading-relaxed">
            {data.answer}
            {isStreaming && <StreamingCursor />}
          </p>

          {/* Verse */}
          {data.verse && (
            <div className="mt-4 rounded-lg bg-primary/5 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <BookOpen className="h-3.5 w-3.5" />
                {data.verse.reference || data.verse.ref}
              </div>
              <p className="mt-1 text-sm italic text-muted-foreground">
                &ldquo;{data.verse.text}&rdquo;
              </p>
            </div>
          )}

          {/* Takeaway */}
          {data.takeaway && (
            <div className="mt-4 flex items-start gap-2">
              <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
              <p className="text-sm font-medium">{data.takeaway}</p>
            </div>
          )}
        </div>

        <ModeBadge mode="quick" />
      </Card>
    </div>
  );
}

// Balanced mode response
function BalancedMessageView({
  data,
  isStreaming,
}: {
  data: BalancedMessage;
  isStreaming?: boolean;
}) {
  return (
    <div className="flex justify-start">
      <Card className="max-w-[90%] overflow-hidden">
        <div className="p-4">
          {/* Summary */}
          <p className="text-sm leading-relaxed">
            {data.summary}
            {isStreaming && !data.insights?.length && <StreamingCursor />}
          </p>

          {/* Insights */}
          {data.insights && data.insights.length > 0 && (
            <div className="mt-4 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Key Insights
              </h4>
              <ul className="space-y-2">
                {data.insights.map((insight, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm">
                    <span className="mt-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-medium text-primary">
                      {index + 1}
                    </span>
                    <span>{insight}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Verses */}
          {data.verses && data.verses.length > 0 && (
            <div className="mt-4 space-y-2">
              {data.verses.map((verse, index) => (
                <div key={index} className="rounded-lg bg-primary/5 p-3">
                  <div className="flex items-center gap-2 text-xs font-medium text-primary">
                    <BookOpen className="h-3.5 w-3.5" />
                    {verse.reference || verse.ref}
                  </div>
                  <p className="mt-1 text-sm italic text-muted-foreground">
                    &ldquo;{verse.text}&rdquo;
                  </p>
                </div>
              ))}
            </div>
          )}

          {/* Application */}
          {data.application && (
            <div className="mt-4 flex items-start gap-2 rounded-lg bg-green-500/10 p-3">
              <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
              <div>
                <p className="text-xs font-semibold text-green-700 dark:text-green-400">
                  Apply It
                </p>
                <p className="mt-1 text-sm">{data.application}</p>
              </div>
            </div>
          )}

          {isStreaming && data.insights?.length && <StreamingCursor />}
        </div>

        <ModeBadge mode="balanced" />
      </Card>
    </div>
  );
}

// Deep study mode response
function DeepMessageView({
  data,
  isStreaming,
}: {
  data: DeepStudyMessage;
  isStreaming?: boolean;
}) {
  return (
    <div className="flex justify-start">
      <Card className="max-w-[90%] overflow-hidden">
        <div className="p-4">
          {/* Overview */}
          {data.overview && (
            <div className="mb-4">
              <h3 className="text-base font-semibold">{data.overview}</h3>
            </div>
          )}

          {/* Content paragraphs */}
          {data.content && data.content.length > 0 && (
            <div className="space-y-3">
              {data.content.map((paragraph, index) => (
                <p key={index} className="text-sm leading-relaxed">
                  {paragraph}
                </p>
              ))}
            </div>
          )}

          {/* Key Verses */}
          {data.keyVerses && data.keyVerses.length > 0 && (
            <div className="mt-6">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Key Scriptures
              </h4>
              <div className="space-y-3">
                {data.keyVerses.map((verse, index) => (
                  <div key={index} className="rounded-lg bg-primary/5 p-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-primary">
                      <BookOpen className="h-3.5 w-3.5" />
                      {verse.reference || verse.ref}
                    </div>
                    <p className="mt-1 text-sm italic text-muted-foreground">
                      &ldquo;{verse.text}&rdquo;
                    </p>
                    {verse.context && (
                      <p className="mt-2 text-xs text-muted-foreground">
                        {verse.context}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Practical Steps */}
          {data.steps && data.steps.length > 0 && (
            <div className="mt-6">
              <h4 className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Practical Steps
              </h4>
              <ul className="space-y-2">
                {data.steps.map((step, index) => (
                  <li key={index} className="flex items-start gap-2 text-sm">
                    <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Reflection */}
          {data.reflection && (
            <div className="mt-6 rounded-lg bg-amber-500/10 p-3">
              <div className="flex items-start gap-2">
                <MessageCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Reflection
                  </p>
                  <p className="mt-1 text-sm italic">{data.reflection}</p>
                </div>
              </div>
            </div>
          )}

          {isStreaming && <StreamingCursor />}
        </div>

        <ModeBadge mode="deep" />
      </Card>
    </div>
  );
}

// General mode response (plain text)
function GeneralMessageView({
  content,
  citations,
  isStreaming,
}: {
  content: string;
  citations?: Citation[];
  isStreaming?: boolean;
}) {
  return (
    <div className="flex justify-start">
      <Card className="max-w-[90%] overflow-hidden">
        <div className="p-4">
          <div className="prose prose-sm dark:prose-invert max-w-none">
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {content}
              {isStreaming && <StreamingCursor />}
            </p>
          </div>

          {/* Citations */}
          {citations && citations.length > 0 && (
            <div className="mt-4 space-y-2 border-t pt-3">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Scripture References
              </h4>
              {citations.map((citation) => (
                <div key={citation.id} className="rounded-lg bg-primary/5 p-2">
                  <p className="text-xs font-medium text-primary">{citation.source}</p>
                  {citation.passage && (
                    <p className="mt-1 text-xs italic text-muted-foreground line-clamp-2">
                      &ldquo;{citation.passage}&rdquo;
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <ModeBadge mode="general" />
      </Card>
    </div>
  );
}

// Mode badge component
function ModeBadge({ mode }: { mode: string }) {
  const modeConfig = {
    quick: { label: 'Quick', color: 'bg-blue-500/10 text-blue-600' },
    balanced: { label: 'Balanced', color: 'bg-purple-500/10 text-purple-600' },
    deep: { label: 'Deep Study', color: 'bg-orange-500/10 text-orange-600' },
    general: { label: 'General', color: 'bg-gray-500/10 text-gray-600' },
  };

  const config = modeConfig[mode as keyof typeof modeConfig] || modeConfig.general;

  return (
    <div className="border-t bg-muted/30 px-4 py-2">
      <Badge variant="secondary" className={cn('text-xs', config.color)}>
        {config.label}
      </Badge>
    </div>
  );
}

// Streaming cursor animation
function StreamingCursor() {
  return (
    <span className="ml-1 inline-block h-4 w-1 animate-pulse bg-current align-middle" />
  );
}

// Loading view while streaming structured JSON responses
function StreamingMessageView({ responseMode }: { responseMode?: string }) {
  const modeLabels = {
    quick: 'Quick Answer',
    balanced: 'Balanced Response',
    deep: 'Deep Study',
    general: 'Response',
  };

  const label = modeLabels[responseMode as keyof typeof modeLabels] || 'Response';

  return (
    <div className="flex justify-start">
      <Card className="max-w-[90%] overflow-hidden">
        <div className="p-4">
          <div className="flex items-center gap-3">
            <div className="flex gap-1">
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.3s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary [animation-delay:-0.15s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-primary" />
            </div>
            <span className="text-sm text-muted-foreground">
              Generating {label.toLowerCase()}...
            </span>
          </div>
        </div>
        {responseMode && responseMode !== 'general' && <ModeBadge mode={responseMode} />}
      </Card>
    </div>
  );
}
