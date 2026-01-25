'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Pin, MessageSquare, Trash2, Cloud } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useChats, useCreateChat, useDeleteChat, useToggleChatPin } from '@/hooks/useChat';
import { useAuthStore } from '@/stores/authStore';
import { cloudKitRestClient } from '@/lib/cloudkit/rest-client';
import { useSubscription } from '@/hooks/useSubscription';
import { LimitError } from '@/lib/api-client';
import { toast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import type { Chat } from '@/types/models';

const CATEGORY_COLORS: Record<string, string> = {
  bibleStudy: 'bg-blue-500/10 text-blue-600 dark:text-blue-400',
  prayer: 'bg-purple-500/10 text-purple-600 dark:text-purple-400',
  theology: 'bg-green-500/10 text-green-600 dark:text-green-400',
  personalGrowth: 'bg-orange-500/10 text-orange-600 dark:text-orange-400',
  devotional: 'bg-pink-500/10 text-pink-600 dark:text-pink-400',
  general: 'bg-gray-500/10 text-gray-600 dark:text-gray-400',
};

const CATEGORY_LABELS: Record<string, string> = {
  bibleStudy: 'Bible Study',
  prayer: 'Prayer',
  theology: 'Theology',
  personalGrowth: 'Growth',
  devotional: 'Devotional',
  general: 'General',
};

export default function ChatListPage() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const { isPro, canSaveChat, showChatLimitPaywall } = useSubscription();

  // State
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  // Queries and mutations
  const { data: chats = [], isLoading, error } = useChats({ enabled: isAuthenticated });
  const createChat = useCreateChat();
  const deleteChat = useDeleteChat();
  const togglePin = useToggleChatPin();

  // Check if user can create more chats
  const canCreateChat = isPro || canSaveChat(chats.length);

  // Filter chats by search query
  const filteredChats = chats.filter(
    (chat) =>
      chat.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      chat.preview?.lastMessagePreview?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Sort: pinned first, then by updatedAt
  const sortedChats = [...filteredChats].sort((a, b) => {
    if (a.isPinned && !b.isPinned) return -1;
    if (!a.isPinned && b.isPinned) return 1;
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  // Handle creating a new chat (immediate, like iOS)
  const handleCreateChat = async () => {
    if (!canCreateChat) {
      showChatLimitPaywall();
      return;
    }

    if (isCreating) return;
    setIsCreating(true);

    try {
      const chat = await createChat.mutateAsync({ title: 'New Chat' });
      router.push(`/chat/${chat.id}`);
    } catch (error) {
      console.error('Failed to create chat:', error);

      // Check if it's a limit error and show the paywall
      if (error instanceof LimitError) {
        showChatLimitPaywall();
        return;
      }

      toast({
        title: 'Failed to create chat',
        description: error instanceof Error ? error.message : 'Please try again',
        variant: 'destructive',
      });
    } finally {
      setIsCreating(false);
    }
  };

  // Handle deleting a chat
  const handleDeleteChat = async (chatId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this chat?')) {
      try {
        await deleteChat.mutateAsync(chatId);
        toast({
          title: 'Chat deleted',
          description: 'The chat has been removed',
        });
      } catch (error) {
        console.error('Failed to delete chat:', error);
        toast({
          title: 'Failed to delete chat',
          description: 'Please try again',
          variant: 'destructive',
        });
      }
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-24" />
          <Skeleton className="h-9 w-28" />
        </div>
        <Skeleton className="h-10 w-full" />
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 w-full" />
          ))}
        </div>
      </div>
    );
  }

  // Error state - check if it's a CloudKit auth error
  if (error) {
    const isCloudKitAuthError = error.message === 'CLOUDKIT_AUTH_REQUIRED' ||
      error.message?.includes('AUTHENTICATION_REQUIRED');
    const redirectURL = (error as Error & { redirectURL?: string }).redirectURL;

    if (isCloudKitAuthError && redirectURL) {
      return (
        <div className="flex flex-col items-center justify-center py-12">
          <Cloud className="mb-4 h-12 w-12 text-muted-foreground" />
          <p className="text-lg font-medium">Connect to iCloud</p>
          <p className="mb-4 text-sm text-muted-foreground text-center max-w-md">
            To access your chats, you need to authorize this app to access your iCloud data.
          </p>
          <Button
            onClick={() => cloudKitRestClient.startOAuthFlow(redirectURL)}
            className="gap-2"
          >
            <Cloud className="h-4 w-4" />
            Connect to iCloud
          </Button>
        </div>
      );
    }

    return (
      <div className="flex flex-col items-center justify-center py-12">
        <p className="text-destructive">Failed to load chats</p>
        <p className="text-sm text-muted-foreground">{error.message}</p>
        <Button variant="outline" className="mt-4" onClick={() => window.location.reload()}>
          Try Again
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Chats</h1>
        <Button
          size="sm"
          className="gap-2"
          onClick={handleCreateChat}
          disabled={isCreating}
        >
          <Plus className="h-4 w-4" />
          {isCreating ? 'Creating...' : 'New Chat'}
        </Button>
      </div>

      {/* Search */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Search chats..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-10"
        />
      </div>

      {/* Chat list */}
      <ScrollArea className="h-[calc(100vh-280px)]">
        <div className="space-y-3">
          {sortedChats.length === 0 ? (
            <EmptyState onCreateChat={handleCreateChat} hasSearch={!!searchQuery} />
          ) : (
            sortedChats.map((chat) => (
              <ChatCard
                key={chat.id}
                chat={chat}
                onClick={() => router.push(`/chat/${chat.id}`)}
                onPin={(e) => {
                  e.stopPropagation();
                  const wasPinned = chat.isPinned;
                  togglePin.mutate(chat.id, {
                    onSuccess: () => {
                      toast({
                        title: wasPinned ? 'Chat unpinned' : 'Chat pinned',
                        description: wasPinned
                          ? 'Chat removed from pinned'
                          : 'Chat will appear at the top',
                      });
                    },
                    onError: () => {
                      toast({
                        title: 'Failed to update pin',
                        description: 'Please try again',
                        variant: 'destructive',
                      });
                    },
                  });
                }}
                onDelete={(e) => handleDeleteChat(chat.id, e)}
              />
            ))
          )}
        </div>
      </ScrollArea>

      {/* Sync note */}
      {chats.length > 0 && (
        <p className="text-center text-xs text-muted-foreground">
          {chats.length} chat{chats.length !== 1 ? 's' : ''} synced via iCloud
        </p>
      )}
    </div>
  );
}

// Chat card component
function ChatCard({
  chat,
  onClick,
  onPin,
  onDelete,
}: {
  chat: Chat;
  onClick: () => void;
  onPin: (e: React.MouseEvent) => void;
  onDelete: (e: React.MouseEvent) => void;
}) {
  return (
    <Card
      className={cn(
        'cursor-pointer transition-all hover:bg-muted/50',
        chat.isPinned && 'border-primary/30 bg-primary/5'
      )}
      onClick={onClick}
    >
      <CardHeader className="p-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <CardTitle className="truncate text-base">
                {chat.title}
              </CardTitle>
              {chat.isPinned && (
                <Pin className="h-3 w-3 fill-primary text-primary" />
              )}
            </div>
            <CardDescription className="mt-1 line-clamp-2">
              {chat.preview?.lastMessagePreview ||
                chat.preview?.scriptureReference ||
                'No messages yet'}
            </CardDescription>
          </div>

          <div className="flex items-start gap-2">
            <Badge
              variant="secondary"
              className={cn(
                'shrink-0',
                CATEGORY_COLORS[chat.category] || CATEGORY_COLORS.general
              )}
            >
              {CATEGORY_LABELS[chat.category] || chat.category}
            </Badge>

            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <svg
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <circle cx="12" cy="12" r="1" />
                    <circle cx="12" cy="5" r="1" />
                    <circle cx="12" cy="19" r="1" />
                  </svg>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={onPin}>
                  <Pin className="mr-2 h-4 w-4" />
                  {chat.isPinned ? 'Unpin' : 'Pin'}
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={onDelete}
                  className="text-destructive focus:text-destructive"
                >
                  <Trash2 className="mr-2 h-4 w-4" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <p className="mt-2 text-xs text-muted-foreground">
          {formatRelativeTime(chat.updatedAt)}
        </p>
      </CardHeader>
    </Card>
  );
}

// Empty state component
function EmptyState({
  onCreateChat,
  hasSearch,
}: {
  onCreateChat: () => void;
  hasSearch: boolean;
}) {
  if (hasSearch) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-center">
        <Search className="mb-4 h-12 w-12 text-muted-foreground/50" />
        <p className="text-lg font-medium">No chats found</p>
        <p className="text-sm text-muted-foreground">
          Try a different search term
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center py-12 text-center">
      <MessageSquare className="mb-4 h-12 w-12 text-muted-foreground/50" />
      <p className="text-lg font-medium">No chats yet</p>
      <p className="mb-4 text-sm text-muted-foreground">
        Start a conversation to explore Scripture with AI
      </p>
      <Button onClick={onCreateChat}>
        <Plus className="mr-2 h-4 w-4" />
        Start Your First Chat
      </Button>
    </div>
  );
}

// Format relative time
function formatRelativeTime(date: Date | string): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMins = Math.floor(diffMs / (1000 * 60));
  const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString();
}
