'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-client';
import {
  fetchDevotionals,
  fetchDevotional,
  createDevotional,
  updateDevotional,
  deleteDevotional,
  toggleDevotionalFavorite,
  completeDevotional,
  fetchSharedCollections,
  fetchSharedCollection,
  fetchSharedDevotionals,
  fetchUserMemberships,
  fetchUserSharedDevotionals,
  joinCollection,
  completeSharedDevotional,
} from '@/lib/cloudkit/queries/devotional';
import type { Devotional } from '@/types/models';

// ============================================
// Personal Devotionals
// ============================================

/**
 * Hook to fetch all personal devotionals
 */
export function useDevotionals(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.devotionals.lists(),
    queryFn: fetchDevotionals,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Hook to fetch a single devotional by ID
 */
export function useDevotional(devotionalId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.devotionals.detail(devotionalId || ''),
    queryFn: () => fetchDevotional(devotionalId!),
    enabled: (options?.enabled ?? true) && !!devotionalId,
  });
}

/**
 * Hook to create a new devotional
 */
export function useCreateDevotional() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (devotional: Omit<Devotional, 'id' | 'createdAt' | 'updatedAt'>) =>
      createDevotional(devotional),
    onSuccess: (newDevotional) => {
      // Add to list cache immediately (at the beginning since it's newest)
      queryClient.setQueryData<Devotional[]>(
        queryKeys.devotionals.lists(),
        (old) => [newDevotional, ...(old || [])]
      );
      // Also cache the detail
      queryClient.setQueryData(queryKeys.devotionals.detail(newDevotional.id), newDevotional);
    },
  });
}

/**
 * Hook to update a devotional
 */
export function useUpdateDevotional() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      devotionalId,
      updates,
    }: {
      devotionalId: string;
      updates: Partial<Pick<Devotional, 'title' | 'isFavorite' | 'isCompleted' | 'completedAt'>>;
    }) => updateDevotional(devotionalId, updates),
    onSuccess: (updatedDevotional) => {
      if (updatedDevotional) {
        queryClient.setQueryData(
          queryKeys.devotionals.detail(updatedDevotional.id),
          updatedDevotional
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.devotionals.lists() });
      }
    },
  });
}

/**
 * Hook to delete a devotional
 */
export function useDeleteDevotional() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (devotionalId: string) => deleteDevotional(devotionalId),
    onSuccess: (_, devotionalId) => {
      queryClient.removeQueries({ queryKey: queryKeys.devotionals.detail(devotionalId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.devotionals.lists() });
    },
  });
}

/**
 * Hook to toggle favorite status
 */
export function useToggleDevotionalFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (devotionalId: string) => toggleDevotionalFavorite(devotionalId),
    onMutate: async (devotionalId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.devotionals.detail(devotionalId) });

      const previousDevotional = queryClient.getQueryData<Devotional>(
        queryKeys.devotionals.detail(devotionalId)
      );

      if (previousDevotional) {
        queryClient.setQueryData<Devotional>(queryKeys.devotionals.detail(devotionalId), {
          ...previousDevotional,
          isFavorite: !previousDevotional.isFavorite,
        });
      }

      return { previousDevotional };
    },
    onError: (_, devotionalId, context) => {
      if (context?.previousDevotional) {
        queryClient.setQueryData(
          queryKeys.devotionals.detail(devotionalId),
          context.previousDevotional
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.devotionals.lists() });
    },
  });
}

/**
 * Hook to mark a devotional as completed
 */
export function useCompleteDevotional() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (devotionalId: string) => completeDevotional(devotionalId),
    onSuccess: (updatedDevotional) => {
      if (updatedDevotional) {
        queryClient.setQueryData(
          queryKeys.devotionals.detail(updatedDevotional.id),
          updatedDevotional
        );
        queryClient.invalidateQueries({ queryKey: queryKeys.devotionals.lists() });
      }
    },
  });
}

// ============================================
// Shared Collections
// ============================================

/**
 * Hook to fetch all active shared collections
 */
export function useSharedCollections(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.sharedCollections.lists(),
    queryFn: fetchSharedCollections,
    enabled: options?.enabled ?? true,
    // Public data can be cached longer
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Hook to fetch a single shared collection
 */
export function useSharedCollection(collectionId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.sharedCollections.detail(collectionId || ''),
    queryFn: () => fetchSharedCollection(collectionId!),
    enabled: (options?.enabled ?? true) && !!collectionId,
  });
}

/**
 * Hook to fetch devotionals for a shared collection
 */
export function useSharedDevotionals(collectionId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.sharedCollections.devotionals(collectionId || ''),
    queryFn: () => fetchSharedDevotionals(collectionId!),
    enabled: (options?.enabled ?? true) && !!collectionId,
  });
}

// ============================================
// User Progress
// ============================================

/**
 * Hook to fetch user's collection memberships
 */
export function useUserMemberships(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.userMemberships.lists(),
    queryFn: fetchUserMemberships,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Hook to fetch user's progress for a collection
 */
export function useUserCollectionProgress(collectionId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.userMemberships.progress(collectionId || ''),
    queryFn: () => fetchUserSharedDevotionals(collectionId!),
    enabled: (options?.enabled ?? true) && !!collectionId,
  });
}

/**
 * Hook to join a shared collection
 */
export function useJoinCollection() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (collectionId: string) => joinCollection(collectionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.userMemberships.lists() });
    },
  });
}

/**
 * Hook to complete a shared devotional
 */
export function useCompleteSharedDevotional() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      sharedDevotionalId,
      collectionId,
    }: {
      sharedDevotionalId: string;
      collectionId: string;
    }) => completeSharedDevotional(sharedDevotionalId, collectionId),
    onSuccess: (_, { collectionId }) => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.userMemberships.progress(collectionId),
      });
    },
  });
}
