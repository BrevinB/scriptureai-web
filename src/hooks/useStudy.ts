'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-client';
import { getAuthHeaders, SubscriptionError } from '@/lib/api-client';
import {
  fetchVerseStudies,
  fetchVerseStudy,
  createVerseStudy,
  toggleVerseStudyFavorite,
  deleteVerseStudy,
  fetchWordStudies,
  fetchWordStudy,
  createWordStudy,
  toggleWordStudyFavorite,
  deleteWordStudy,
} from '@/lib/cloudkit/queries/study';
import type { VerseStudy, WordStudy, OriginalWordData } from '@/types/models';

// ============================================
// Verse Study Hooks
// ============================================

/**
 * Hook to fetch all verse studies
 */
export function useVerseStudies(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.studies.verses.all,
    queryFn: fetchVerseStudies,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Hook to fetch a single verse study by ID
 */
export function useVerseStudy(studyId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.studies.verses.detail(studyId || ''),
    queryFn: () => fetchVerseStudy(studyId!),
    enabled: (options?.enabled ?? true) && !!studyId,
  });
}

/**
 * Hook to create a new verse study
 */
export function useCreateVerseStudy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (study: Omit<VerseStudy, 'id' | 'createdAt' | 'isFavorite'>) =>
      createVerseStudy(study),
    onSuccess: (newStudy) => {
      queryClient.setQueryData<VerseStudy[]>(
        queryKeys.studies.verses.all,
        (old) => [newStudy, ...(old || [])]
      );
      queryClient.setQueryData(queryKeys.studies.verses.detail(newStudy.id), newStudy);
    },
  });
}

/**
 * Hook to toggle favorite status for a verse study
 */
export function useToggleVerseStudyFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (studyId: string) => toggleVerseStudyFavorite(studyId),
    onMutate: async (studyId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.studies.verses.detail(studyId) });

      const previousStudy = queryClient.getQueryData<VerseStudy>(
        queryKeys.studies.verses.detail(studyId)
      );

      if (previousStudy) {
        queryClient.setQueryData<VerseStudy>(queryKeys.studies.verses.detail(studyId), {
          ...previousStudy,
          isFavorite: !previousStudy.isFavorite,
        });
      }

      return { previousStudy };
    },
    onError: (_, studyId, context) => {
      if (context?.previousStudy) {
        queryClient.setQueryData(
          queryKeys.studies.verses.detail(studyId),
          context.previousStudy
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.studies.verses.all });
    },
  });
}

/**
 * Hook to delete a verse study
 */
export function useDeleteVerseStudy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (studyId: string) => deleteVerseStudy(studyId),
    onSuccess: (_, studyId) => {
      queryClient.removeQueries({ queryKey: queryKeys.studies.verses.detail(studyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.studies.verses.all });
    },
  });
}

// ============================================
// Word Study Hooks
// ============================================

/**
 * Hook to fetch all word studies
 */
export function useWordStudies(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.studies.words.all,
    queryFn: fetchWordStudies,
    enabled: options?.enabled ?? true,
  });
}

/**
 * Hook to fetch a single word study by ID
 */
export function useWordStudy(studyId: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.studies.words.detail(studyId || ''),
    queryFn: () => fetchWordStudy(studyId!),
    enabled: (options?.enabled ?? true) && !!studyId,
  });
}

/**
 * Hook to create a new word study
 */
export function useCreateWordStudy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (study: Omit<WordStudy, 'id' | 'createdAt' | 'isFavorite'>) =>
      createWordStudy(study),
    onSuccess: (newStudy) => {
      queryClient.setQueryData<WordStudy[]>(
        queryKeys.studies.words.all,
        (old) => [newStudy, ...(old || [])]
      );
      queryClient.setQueryData(queryKeys.studies.words.detail(newStudy.id), newStudy);
    },
  });
}

/**
 * Hook to toggle favorite status for a word study
 */
export function useToggleWordStudyFavorite() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (studyId: string) => toggleWordStudyFavorite(studyId),
    onMutate: async (studyId) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.studies.words.detail(studyId) });

      const previousStudy = queryClient.getQueryData<WordStudy>(
        queryKeys.studies.words.detail(studyId)
      );

      if (previousStudy) {
        queryClient.setQueryData<WordStudy>(queryKeys.studies.words.detail(studyId), {
          ...previousStudy,
          isFavorite: !previousStudy.isFavorite,
        });
      }

      return { previousStudy };
    },
    onError: (_, studyId, context) => {
      if (context?.previousStudy) {
        queryClient.setQueryData(
          queryKeys.studies.words.detail(studyId),
          context.previousStudy
        );
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.studies.words.all });
    },
  });
}

/**
 * Hook to delete a word study
 */
export function useDeleteWordStudy() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (studyId: string) => deleteWordStudy(studyId),
    onSuccess: (_, studyId) => {
      queryClient.removeQueries({ queryKey: queryKeys.studies.words.detail(studyId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.studies.words.all });
    },
  });
}

// ============================================
// API Hooks for AI-powered study features
// ============================================

interface OriginalLanguageResponse {
  language: string;
  originalText: string;
  transliteration: string;
  wordBreakdown: OriginalWordData[];
}

interface WordStudyResponse {
  searchTerm: string;
  strongsNumber: string;
  originalWord: string;
  transliteration: string;
  definition: string;
  occurrences: number;
  relatedVerses: string[];
}

interface RelatedVerse {
  id: string;
  reference: string;
  text: string;
  relationshipType: string;
  explanation: string;
}

/**
 * Hook to get verse context explanation (Pro feature)
 */
export function useVerseContext() {
  return useMutation({
    mutationFn: async ({
      reference,
      verseText,
      translation,
    }: {
      reference: string;
      verseText: string;
      translation: string;
    }): Promise<string> => {
      const response = await fetch('/api/study/context', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reference, verseText, translation }),
      });

      if (!response.ok) {
        const error = await response.json();
        if (response.status === 403 && error.code === 'SUBSCRIPTION_REQUIRED') {
          throw new SubscriptionError(error.error || 'Pro subscription required', error.feature);
        }
        throw new Error(error.error || 'Failed to get context');
      }

      const data = await response.json();
      return data.context;
    },
  });
}

/**
 * Hook to get original language analysis (Pro feature)
 */
export function useOriginalLanguage() {
  return useMutation({
    mutationFn: async ({
      reference,
      verseText,
    }: {
      reference: string;
      verseText: string;
    }): Promise<OriginalLanguageResponse> => {
      const response = await fetch('/api/study/original-language', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reference, verseText }),
      });

      if (!response.ok) {
        const error = await response.json();
        if (response.status === 403 && error.code === 'SUBSCRIPTION_REQUIRED') {
          throw new SubscriptionError(error.error || 'Pro subscription required', error.feature);
        }
        throw new Error(error.error || 'Failed to get original language');
      }

      return response.json();
    },
  });
}

/**
 * Hook to get word study data (Pro feature)
 */
export function useWordStudyLookup() {
  return useMutation({
    mutationFn: async (searchTerm: string): Promise<WordStudyResponse> => {
      const response = await fetch('/api/study/word', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ searchTerm }),
      });

      if (!response.ok) {
        const error = await response.json();
        if (response.status === 403 && error.code === 'SUBSCRIPTION_REQUIRED') {
          throw new SubscriptionError(error.error || 'Pro subscription required', error.feature);
        }
        throw new Error(error.error || 'Failed to get word study');
      }

      return response.json();
    },
  });
}

/**
 * Hook to get related verses (Pro feature)
 */
export function useRelatedVerses() {
  return useMutation({
    mutationFn: async ({
      reference,
      verseText,
      translation,
    }: {
      reference: string;
      verseText: string;
      translation: string;
    }): Promise<RelatedVerse[]> => {
      const response = await fetch('/api/study/related-verses', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ reference, verseText, translation }),
      });

      if (!response.ok) {
        const error = await response.json();
        if (response.status === 403 && error.code === 'SUBSCRIPTION_REQUIRED') {
          throw new SubscriptionError(error.error || 'Pro subscription required', error.feature);
        }
        throw new Error(error.error || 'Failed to get related verses');
      }

      const data = await response.json();
      return data.relatedVerses;
    },
  });
}
