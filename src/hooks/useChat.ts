'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-client';
import { getAuthHeaders, LimitError } from '@/lib/api-client';
import {
  fetchChats,
  fetchChat,
  fetchMessages,
  createChat,
  updateChat,
  deleteChat,
  addMessage,
  toggleChatPin,
  updateChatCategory,
} from '@/lib/cloudkit/queries/chat';
import type { Chat, ChatMessage, ChatCategory, Citation, ResponseMode } from '@/types/models';

/**
 * Hook to fetch all chats
 */
export function useChats(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.chats.lists(),
    queryFn: fetchChats,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Hook to fetch a single chat by ID
 */
export function useChat(chatId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.chats.detail(chatId || ''),
    queryFn: () => fetchChat(chatId!),
    enabled: (options?.enabled ?? true) && !!chatId,
  });
}

/**
 * Hook to fetch messages for a chat
 */
export function useChatMessages(chatId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.chats.messages(chatId || ''),
    queryFn: () => fetchMessages(chatId!),
    enabled: (options?.enabled ?? true) && !!chatId,
  });
}

/**
 * Hook to create a new chat
 * Validates limits through API before creating in CloudKit
 */
export function useCreateChat() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ title, category }: { title: string; category?: ChatCategory }) => {
      // First validate through API (checks auth and limits)
      const response = await fetch('/api/chat/create', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ title, category }),
      });

      if (!response.ok) {
        const error = await response.json();
        // Handle limit errors specially
        if (response.status === 403 && error.code?.includes('LIMIT_REACHED')) {
          throw new LimitError(
            error.error || 'You\'ve reached your chat limit. Upgrade to Pro for unlimited chats.',
            error.code,
            error.limit,
            error.current
          );
        }
        if (response.status === 401) {
          throw new Error('Please sign in to create chats');
        }
        throw new Error(error.error || 'Failed to create chat');
      }

      // Validation passed, create the chat in CloudKit
      return createChat(title, category);
    },
    onSuccess: (newChat) => {
      // Invalidate chat list to refetch
      queryClient.invalidateQueries({ queryKey: queryKeys.chats.lists() });
      // Optimistically add to cache
      queryClient.setQueryData(queryKeys.chats.detail(newChat.id), newChat);
    },
  });
}

/**
 * Hook to update a chat
 */
export function useUpdateChat() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      chatId,
      updates,
    }: {
      chatId: string;
      updates: Partial<Pick<Chat, 'title' | 'category' | 'isPinned' | 'preview'>>;
    }) => updateChat(chatId, updates),
    onSuccess: (updatedChat) => {
      if (updatedChat) {
        // Update cache
        queryClient.setQueryData(queryKeys.chats.detail(updatedChat.id), updatedChat);
        // Invalidate list to refresh
        queryClient.invalidateQueries({ queryKey: queryKeys.chats.lists() });
      }
    },
  });
}

/**
 * Hook to delete a chat
 */
export function useDeleteChat() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (chatId: string) => deleteChat(chatId),
    onSuccess: (_, chatId) => {
      // Remove from cache
      queryClient.removeQueries({ queryKey: queryKeys.chats.detail(chatId) });
      queryClient.removeQueries({ queryKey: queryKeys.chats.messages(chatId) });
      // Invalidate list
      queryClient.invalidateQueries({ queryKey: queryKeys.chats.lists() });
    },
  });
}

/**
 * Hook to add a message to a chat
 */
export function useAddMessage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      chatId,
      message,
    }: {
      chatId: string;
      message: {
        role: 'user' | 'assistant' | 'system';
        content: string;
        citations?: Citation[];
        intendedResponseMode?: ResponseMode;
      };
    }) => addMessage(chatId, message),
    onMutate: async ({ chatId, message }) => {
      // Cancel outgoing refetches
      await queryClient.cancelQueries({ queryKey: queryKeys.chats.messages(chatId) });

      // Snapshot previous value
      const previousMessages = queryClient.getQueryData<ChatMessage[]>(
        queryKeys.chats.messages(chatId)
      );

      // Optimistically add the message
      const optimisticMessage: ChatMessage = {
        id: `temp-${Date.now()}`,
        role: message.role,
        content: message.content,
        citations: message.citations || [],
        createdAt: new Date(),
        intendedResponseMode: message.intendedResponseMode,
      };

      queryClient.setQueryData<ChatMessage[]>(
        queryKeys.chats.messages(chatId),
        (old) => [...(old || []), optimisticMessage]
      );

      return { previousMessages };
    },
    onError: (_, { chatId }, context) => {
      // Rollback on error
      if (context?.previousMessages) {
        queryClient.setQueryData(
          queryKeys.chats.messages(chatId),
          context.previousMessages
        );
      }
    },
    onSuccess: (newMessage, { chatId }) => {
      if (newMessage) {
        // Replace optimistic message with real one
        queryClient.setQueryData<ChatMessage[]>(
          queryKeys.chats.messages(chatId),
          (old) => {
            if (!old) return [newMessage];
            // Remove temp message and add real one
            return [
              ...old.filter((m) => !m.id.startsWith('temp-')),
              newMessage,
            ];
          }
        );
      }
      // Invalidate chat detail to update preview - use exact match to avoid invalidating messages
      queryClient.invalidateQueries({ queryKey: queryKeys.chats.detail(chatId), exact: true });
      queryClient.invalidateQueries({ queryKey: queryKeys.chats.lists() });
    },
  });
}

/**
 * Hook to toggle chat pin status
 */
export function useToggleChatPin() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (chatId: string) => toggleChatPin(chatId),
    onMutate: async (chatId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.chats.detail(chatId) });

      const previousChat = queryClient.getQueryData<Chat>(
        queryKeys.chats.detail(chatId)
      );

      if (previousChat) {
        queryClient.setQueryData<Chat>(queryKeys.chats.detail(chatId), {
          ...previousChat,
          isPinned: !previousChat.isPinned,
        });
      }

      return { previousChat };
    },
    onError: (_, chatId, context) => {
      if (context?.previousChat) {
        queryClient.setQueryData(
          queryKeys.chats.detail(chatId),
          context.previousChat
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.chats.lists() });
    },
  });
}

/**
 * Hook to update chat category
 */
export function useUpdateChatCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ chatId, category }: { chatId: string; category: ChatCategory }) =>
      updateChatCategory(chatId, category),
    onSuccess: (updatedChat) => {
      if (updatedChat) {
        queryClient.setQueryData(queryKeys.chats.detail(updatedChat.id), updatedChat);
        queryClient.invalidateQueries({ queryKey: queryKeys.chats.lists() });
      }
    },
  });
}
