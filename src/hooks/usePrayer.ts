'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-client';
import {
  fetchPrayerRequests,
  fetchPrayerRequest,
  createPrayerRequest,
  updatePrayerRequest,
  deletePrayerRequest,
  togglePrayerFavorite,
  markPrayerAnswered,
  addPrayerSession,
} from '@/lib/cloudkit/queries/prayer';
import type { PrayerRequest } from '@/types/models';

// ============================================
// Prayer Request Hooks
// ============================================

/**
 * Hook to fetch all prayer requests
 */
export function usePrayerRequests(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.prayers.lists(),
    queryFn: fetchPrayerRequests,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Hook to fetch a single prayer request by ID
 */
export function usePrayerRequest(prayerId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.prayers.detail(prayerId || ''),
    queryFn: () => fetchPrayerRequest(prayerId!),
    enabled: (options?.enabled ?? true) && !!prayerId,
  });
}

/**
 * Hook to create a new prayer request
 */
export function useCreatePrayerRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (
      prayer: Omit<PrayerRequest, 'id' | 'createdAt' | 'prayerCount' | 'lastPrayedAt' | 'prayerSessions' | 'updates'>
    ) => createPrayerRequest(prayer),
    onSuccess: (newPrayer) => {
      // Add to list cache immediately (at the beginning since it's newest)
      queryClient.setQueryData<PrayerRequest[]>(
        queryKeys.prayers.lists(),
        (old) => [newPrayer, ...(old || [])]
      );
      // Also cache the detail
      queryClient.setQueryData(queryKeys.prayers.detail(newPrayer.id), newPrayer);
    },
  });
}

/**
 * Hook to update a prayer request
 */
export function useUpdatePrayerRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      prayerId,
      updates,
    }: {
      prayerId: string;
      updates: Partial<Pick<PrayerRequest, 'title' | 'prayerDescription' | 'category' | 'status' | 'isFavorite' | 'answeredAt' | 'answeredTestimony' | 'relatedScriptures'>>;
    }) => updatePrayerRequest(prayerId, updates),
    onSuccess: (updatedPrayer) => {
      if (updatedPrayer) {
        queryClient.setQueryData(
          queryKeys.prayers.detail(updatedPrayer.id),
          updatedPrayer
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.prayers.lists() });
      }
    },
  });
}

/**
 * Hook to delete a prayer request
 */
export function useDeletePrayerRequest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (prayerId: string) => deletePrayerRequest(prayerId),
    onSuccess: (_, prayerId) => {
      queryClient.removeQueries({ queryKey: queryKeys.prayers.detail(prayerId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.prayers.lists() });
    },
  });
}

/**
 * Hook to toggle favorite status
 */
export function useTogglePrayerFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (prayerId: string) => togglePrayerFavorite(prayerId),
    onMutate: async (prayerId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.prayers.detail(prayerId) });

      const previousPrayer = queryClient.getQueryData<PrayerRequest>(
        queryKeys.prayers.detail(prayerId)
      );

      if (previousPrayer) {
        queryClient.setQueryData<PrayerRequest>(queryKeys.prayers.detail(prayerId), {
          ...previousPrayer,
          isFavorite: !previousPrayer.isFavorite,
        });
      }

      return { previousPrayer };
    },
    onError: (_, prayerId, context) => {
      if (context?.previousPrayer) {
        queryClient.setQueryData(
          queryKeys.prayers.detail(prayerId),
          context.previousPrayer
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.prayers.lists() });
    },
  });
}

/**
 * Hook to mark a prayer as answered
 */
export function useMarkPrayerAnswered() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ prayerId, testimony }: { prayerId: string; testimony?: string }) =>
      markPrayerAnswered(prayerId, testimony),
    onSuccess: (updatedPrayer) => {
      if (updatedPrayer) {
        queryClient.setQueryData(
          queryKeys.prayers.detail(updatedPrayer.id),
          updatedPrayer
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.prayers.lists() });
      }
    },
  });
}

// ============================================
// Prayer Session Hooks
// ============================================

/**
 * Hook to add a prayer session (record that user prayed)
 */
export function useAddPrayerSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ prayerId, notes }: { prayerId: string; notes?: string }) =>
      addPrayerSession(prayerId, notes),
    onSuccess: (newSession, { prayerId }) => {
      // Update the prayer request in cache with new session
      const currentPrayer = queryClient.getQueryData<PrayerRequest>(
        queryKeys.prayers.detail(prayerId)
      );

      if (currentPrayer) {
        queryClient.setQueryData<PrayerRequest>(queryKeys.prayers.detail(prayerId), {
          ...currentPrayer,
          prayerCount: currentPrayer.prayerCount + 1,
          lastPrayedAt: newSession.prayedAt,
          prayerSessions: [newSession, ...currentPrayer.prayerSessions],
        });
      }

      queryClient.invalidateQueries({ queryKey: queryKeys.prayers.lists() });
    },
  });
}
