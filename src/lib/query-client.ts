import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Data is considered fresh for 30 seconds
      staleTime: 30 * 1000,
      // Cache data for 5 minutes
      gcTime: 5 * 60 * 1000,
      // Retry failed requests 2 times
      retry: 2,
      // Don't refetch on window focus in development
      refetchOnWindowFocus: process.env.NODE_ENV === 'production',
    },
    mutations: {
      // Retry mutations once
      retry: 1,
    },
  },
});

// Query keys factory for type-safe cache invalidation
export const queryKeys = {
  // Chat queries
  chats: {
    all: ['chats'] as const,
    lists: () => [...queryKeys.chats.all, 'list'] as const,
    list: (filters?: { category?: string; search?: string }) =>
      [...queryKeys.chats.lists(), filters] as const,
    details: () => [...queryKeys.chats.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.chats.details(), id] as const,
    messages: (chatId: string) => [...queryKeys.chats.detail(chatId), 'messages'] as const,
  },

  // Devotional queries
  devotionals: {
    all: ['devotionals'] as const,
    lists: () => [...queryKeys.devotionals.all, 'list'] as const,
    list: (filters?: { completed?: boolean; favorite?: boolean }) =>
      [...queryKeys.devotionals.lists(), filters] as const,
    details: () => [...queryKeys.devotionals.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.devotionals.details(), id] as const,
  },

  // Shared collections (public database)
  sharedCollections: {
    all: ['sharedCollections'] as const,
    lists: () => [...queryKeys.sharedCollections.all, 'list'] as const,
    details: () => [...queryKeys.sharedCollections.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.sharedCollections.details(), id] as const,
    devotionals: (collectionId: string) => [...queryKeys.sharedCollections.detail(collectionId), 'devotionals'] as const,
  },

  // User collection memberships (private database)
  userMemberships: {
    all: ['userMemberships'] as const,
    lists: () => [...queryKeys.userMemberships.all, 'list'] as const,
    progress: (collectionId: string) => [...queryKeys.userMemberships.all, 'progress', collectionId] as const,
  },

  // Journey queries
  journeys: {
    all: ['journeys'] as const,
    lists: () => [...queryKeys.journeys.all, 'list'] as const,
    list: (filters?: { status?: 'in-progress' | 'completed' | 'available' }) =>
      [...queryKeys.journeys.lists(), filters] as const,
    details: () => [...queryKeys.journeys.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.journeys.details(), id] as const,
    day: (journeyId: string, dayNumber: number) =>
      [...queryKeys.journeys.detail(journeyId), 'day', dayNumber] as const,
    progress: () => [...queryKeys.journeys.all, 'progress'] as const,
  },

  // Prayer queries
  prayers: {
    all: ['prayers'] as const,
    lists: () => [...queryKeys.prayers.all, 'list'] as const,
    list: (filters?: { status?: 'Ongoing' | 'Answered'; favorite?: boolean }) =>
      [...queryKeys.prayers.lists(), filters] as const,
    details: () => [...queryKeys.prayers.all, 'detail'] as const,
    detail: (id: string) => [...queryKeys.prayers.details(), id] as const,
  },

  // Verse of the day
  verseOfTheDay: {
    all: ['verseOfTheDay'] as const,
    today: () => [...queryKeys.verseOfTheDay.all, 'today'] as const,
  },

  // Study queries
  studies: {
    verses: {
      all: ['verseStudies'] as const,
      detail: (id: string) => [...queryKeys.studies.verses.all, id] as const,
    },
    words: {
      all: ['wordStudies'] as const,
      detail: (id: string) => [...queryKeys.studies.words.all, id] as const,
    },
  },
};
