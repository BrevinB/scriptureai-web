'use client';

import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Send, MoreVertical, Pin, Trash2, Sparkles, Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useChat, useChatMessages, useAddMessage, useToggleChatPin, useDeleteChat, useUpdateChat } from '@/hooks/useChat';
import { useSettingsStore } from '@/stores/settingsStore';
import { ChatMessageBubble } from '@/components/chat/ChatMessageBubble';
import { ResponseModeSelector } from '@/components/chat/ResponseModeSelector';
import { cn } from '@/lib/utils';
import { getAuthHeaders } from '@/lib/api-client';
import type { ChatMessage, Citation, ResponseMode } from '@/types/models';

export default function ChatDetailPage() {
  const params = useParams();
  const router = useRouter();
  const chatId = params.id as string;

  // State
  const [inputValue, setInputValue] = useState('');
  const [responseMode, setResponseMode] = useState<ResponseMode>('balanced');
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamedContent, setStreamedContent] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Refs
  const scrollRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Queries and mutations
  const { data: chat, isLoading: chatLoading } = useChat(chatId);
  const { data: messages = [], isLoading: messagesLoading } = useChatMessages(chatId);
  const addMessage = useAddMessage();
  const togglePin = useToggleChatPin();
  const deleteChat = useDeleteChat();
  const updateChat = useUpdateChat();

  // Settings
  const { bibleTranslation, denomination } = useSettingsStore();

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, streamedContent]);

  // Generate chat title from first message
  const generateTitle = useCallback(async (firstMessage: string) => {
    try {
      const response = await fetch('/api/chat/title', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ message: firstMessage }),
      });

      if (response.ok) {
        const { title } = await response.json();
        if (title && chat) {
          updateChat.mutate({ chatId, updates: { title } });
        }
      }
    } catch (err) {
      // Ignore title generation errors
      console.error('Failed to generate title:', err);
    }
  }, [chat, chatId, updateChat]);

  // Handle sending a message
  const handleSend = useCallback(async () => {
    if (!inputValue.trim() || isStreaming) return;

    const userMessage = inputValue.trim();
    setInputValue('');
    setIsStreaming(true);
    setStreamedContent('');
    setError(null);

    abortControllerRef.current = new AbortController();

    // Add user message to CloudKit first
    try {
      await addMessage.mutateAsync({
        chatId,
        message: {
          role: 'user',
          content: userMessage,
        },
      });
    } catch (err) {
      console.error('Failed to save user message:', err);
      setError('Failed to save message');
      setInputValue(userMessage); // Restore input
      setIsStreaming(false);
      return;
    }

    // Prepare messages for API
    const apiMessages = [
      ...messages.map((m) => ({
        role: m.role,
        content: m.content,
      })),
      { role: 'user' as const, content: userMessage },
    ];

    try {
      // Call streaming API with auth headers
      const response = await fetch('/api/chat/stream', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          messages: apiMessages,
          responseMode,
          bibleTranslation: bibleTranslation?.abbreviation || 'ESV',
          denomination,
          chatRecordName: chat?.id, // For message limit checking
        }),
        signal: abortControllerRef.current.signal,
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        // Handle subscription/limit errors specially
        if (response.status === 401) {
          throw new Error('Please sign in to continue');
        }
        if (response.status === 403 && errorData.code?.includes('LIMIT_REACHED')) {
          throw new Error(errorData.error || 'You\'ve reached your free tier limit. Upgrade to Pro for unlimited access.');
        }
        throw new Error(errorData.error || 'Failed to get response');
      }

      const reader = response.body?.getReader();
      if (!reader) throw new Error('No reader available');

      const decoder = new TextDecoder();
      let fullContent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6);
            if (data === '[DONE]') continue;

            try {
              const parsed = JSON.parse(data);
              if (parsed.content) {
                fullContent += parsed.content;
                setStreamedContent(fullContent);
              }
              if (parsed.error) {
                throw new Error(parsed.error);
              }
            } catch {
              // Ignore JSON parse errors for partial chunks
            }
          }
        }
      }

      // Extract citations from content
      const citations = extractCitations(fullContent);

      // Save assistant message to CloudKit
      if (fullContent) {
        await addMessage.mutateAsync({
          chatId,
          message: {
            role: 'assistant',
            content: fullContent,
            citations,
            intendedResponseMode: responseMode,
          },
        });

        // Auto-generate title if this is the first exchange
        if (messages.length === 0) {
          generateTitle(userMessage);
        }
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        // User cancelled, ignore
        return;
      }
      console.error('Error sending message:', err);
      setError(err instanceof Error ? err.message : 'Failed to get response');
    } finally {
      setIsStreaming(false);
      setStreamedContent('');
      abortControllerRef.current = null;
    }
  }, [inputValue, isStreaming, chatId, chat?.id, messages, responseMode, bibleTranslation, denomination, addMessage, generateTitle]);

  // Retry last message
  const retryLastMessage = useCallback(() => {
    const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
    if (lastUserMessage) {
      setError(null);
      setInputValue(lastUserMessage.content);
    }
  }, [messages]);

  // Cancel streaming
  const cancelStreaming = useCallback(() => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    setStreamedContent('');
  }, []);

  // Handle keyboard shortcuts
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Handle delete
  const handleDelete = async () => {
    if (confirm('Are you sure you want to delete this chat?')) {
      await deleteChat.mutateAsync(chatId);
      router.push('/chat');
    }
  };

  // Loading state
  if (chatLoading || messagesLoading) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-4 border-b p-4">
          <Skeleton className="h-8 w-8" />
          <Skeleton className="h-6 w-48" />
        </div>
        <div className="flex-1 space-y-4 p-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  // Not found state
  if (!chat) {
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <p className="text-muted-foreground">Chat not found</p>
        <Button variant="link" onClick={() => router.push('/chat')}>
          Go back to chats
        </Button>
      </div>
    );
  }

  // Combine saved messages with streaming content
  const displayMessages: ChatMessage[] = [...messages];
  if (isStreaming && streamedContent) {
    displayMessages.push({
      id: 'streaming',
      role: 'assistant' as const,
      content: streamedContent,
      citations: [],
      createdAt: new Date(),
      intendedResponseMode: responseMode,
    });
  }

  return (
    <div className="flex h-[calc(100vh-5rem)] flex-col md:h-[calc(100vh-2rem)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b px-4 py-3">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => router.push('/chat')}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="font-semibold line-clamp-1">{chat.title}</h1>
            <p className="text-xs text-muted-foreground">
              {messages.length} message{messages.length !== 1 ? 's' : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ResponseModeSelector
            value={responseMode}
            onChange={setResponseMode}
            disabled={isStreaming}
          />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon">
                <MoreVertical className="h-5 w-5" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => togglePin.mutate(chatId)}>
                <Pin className="mr-2 h-4 w-4" />
                {chat.isPinned ? 'Unpin' : 'Pin'} Chat
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleDelete}
                className="text-destructive focus:text-destructive"
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete Chat
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Messages */}
      <ScrollArea ref={scrollRef} className="flex-1 p-4">
        <div className="space-y-4 pb-4">
          {displayMessages.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Sparkles className="mb-4 h-12 w-12 text-muted-foreground/50" />
              <p className="text-lg font-medium">Start a conversation</p>
              <p className="text-sm text-muted-foreground max-w-md">
                Ask questions about Scripture, explore theology, or discuss your faith journey.
              </p>
            </div>
          ) : (
            displayMessages.map((message) => (
              <ChatMessageBubble
                key={message.id}
                message={message}
                isStreaming={message.id === 'streaming'}
              />
            ))
          )}

          {/* Error state */}
          {error && !isStreaming && (
            <div className="flex items-center justify-center gap-2 p-4">
              <p className="text-sm text-destructive">{error}</p>
              <Button variant="outline" size="sm" onClick={retryLastMessage}>
                <RefreshCw className="mr-2 h-4 w-4" />
                Retry
              </Button>
            </div>
          )}
        </div>
      </ScrollArea>

      {/* Input area */}
      <div className="border-t p-4">
        <div className="flex items-end gap-2">
          <Textarea
            ref={textareaRef}
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about Scripture..."
            className="min-h-[44px] max-h-[200px] resize-none"
            disabled={isStreaming}
            rows={1}
          />
          <Button
            onClick={isStreaming ? cancelStreaming : handleSend}
            disabled={!inputValue.trim() && !isStreaming}
            size="icon"
            className={cn(
              'h-11 w-11 shrink-0',
              isStreaming && 'bg-destructive hover:bg-destructive/90'
            )}
          >
            {isStreaming ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Send className="h-5 w-5" />
            )}
          </Button>
        </div>
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {responseMode === 'quick' && 'Quick answers with key verse'}
          {responseMode === 'balanced' && 'Thorough insights with practical application'}
          {responseMode === 'deep' && 'In-depth theological study'}
          {responseMode === 'general' && 'Natural conversational response'}
        </p>
      </div>
    </div>
  );
}

// Extract citations from AI response
function extractCitations(content: string): Citation[] {
  const citations: Citation[] = [];

  // Pattern to match Bible verse references (e.g., "John 3:16", "Romans 8:28-30")
  const versePattern = /\b(\d?\s?[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\s+(\d+):(\d+)(?:-(\d+))?\b/g;

  const matches = Array.from(content.matchAll(versePattern));
  const seen = new Set<string>();

  for (const match of matches) {
    const reference = match[0];
    if (seen.has(reference)) continue;
    seen.add(reference);

    // Extract the verse text if it's quoted nearby
    const quotePattern = new RegExp(
      `"([^"]{10,200})"[^"]*${reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}|` +
      `${reference.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[^"]*"([^"]{10,200})"`,
      'i'
    );
    const quoteMatch = content.match(quotePattern);
    const passage = quoteMatch?.[1] || quoteMatch?.[2] || '';

    citations.push({
      id: crypto.randomUUID(),
      source: reference,
      passage,
    });
  }

  return citations.slice(0, 5); // Limit to 5 citations
}
