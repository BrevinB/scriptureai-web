'use client';

import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/lib/query-client';
import { fetchVerseOfTheDay, fetchVerseForDate } from '@/lib/cloudkit/queries/verse';

/**
 * Hook to fetch today's verse of the day
 */
export function useVerseOfTheDay(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.verseOfTheDay.today(),
    queryFn: fetchVerseOfTheDay,
    enabled: options?.enabled ?? true,
    // Verse of the day doesn't change often, cache for longer
    staleTime: 5 * 60 * 1000, // 5 minutes
    gcTime: 30 * 60 * 1000,   // 30 minutes
  });
}

/**
 * Hook to fetch verse of the day for a specific date
 */
export function useVerseForDate(dateKey: string | null, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: [...queryKeys.verseOfTheDay.all, dateKey] as const,
    queryFn: () => fetchVerseForDate(dateKey!),
    enabled: (options?.enabled ?? true) && !!dateKey,
    staleTime: 60 * 60 * 1000, // 1 hour (historical verses don't change)
  });
}
