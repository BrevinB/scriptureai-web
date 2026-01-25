'use client';

import { useEffect, useCallback } from 'react';
import { useAuthStore } from '@/stores/authStore';
import {
  useSubscriptionStore,
  FREE_TIER_LIMITS,
  type PaywallReason,
} from '@/stores/subscriptionStore';
import { revenueCatService } from '@/lib/revenuecat/service';

/**
 * Hook to initialize RevenueCat when user is authenticated
 * Should be called once in a top-level component
 */
export function useInitializeSubscription() {
  const { isAuthenticated, user } = useAuthStore();
  const { setLoading, setError } = useSubscriptionStore();

  useEffect(() => {
    async function init() {
      if (!isAuthenticated || !user?.id) {
        return;
      }

      setLoading(true);
      try {
        await revenueCatService.configure(user.id);
      } catch (error) {
        console.error('Failed to initialize RevenueCat:', error);
        setError('Failed to load subscription status');
      } finally {
        setLoading(false);
      }
    }

    init();
  }, [isAuthenticated, user?.id, setLoading, setError]);
}

/**
 * Hook to access subscription state and feature gating
 */
export function useSubscription() {
  const store = useSubscriptionStore();

  const {
    isPro,
    isLoading,
    subscriptionInfo,
    showPaywallForReason,
    showUpgradePaywall,
    hidePaywall,
    canCreateChat,
    canSendMessage,
    canCreateDevotional,
    checkFeatureAccess,
  } = store;

  // Check if user can access a Pro feature, show paywall if not
  const requirePro = useCallback(
    (feature: 'greekHebrew' | 'verseInsights' | 'prayerGuidance' | 'journey'): boolean => {
      if (isPro) return true;

      // Map feature to paywall reason
      const reasonMap: Record<typeof feature, PaywallReason> = {
        greekHebrew: 'greekHebrewLocked',
        verseInsights: 'verseInsightsLocked',
        prayerGuidance: 'prayerGuidanceLocked',
        journey: 'journeyLocked',
      };

      showPaywallForReason(reasonMap[feature]);
      return false;
    },
    [isPro, showPaywallForReason]
  );

  // Check chat limit and show paywall if exceeded
  const checkChatLimit = useCallback(
    (currentCount: number): boolean => {
      if (canCreateChat(currentCount)) return true;
      showPaywallForReason('chatLimitReached');
      return false;
    },
    [canCreateChat, showPaywallForReason]
  );

  // Check message limit and show paywall if exceeded
  const checkMessageLimit = useCallback(
    (currentCount: number): boolean => {
      if (canSendMessage(currentCount)) return true;
      showPaywallForReason('messageLimitReached');
      return false;
    },
    [canSendMessage, showPaywallForReason]
  );

  // Check devotional limit and show paywall if exceeded
  const checkDevotionalLimit = useCallback(
    (currentCount: number): boolean => {
      if (canCreateDevotional(currentCount)) return true;
      showPaywallForReason('devotionalLimitReached');
      return false;
    },
    [canCreateDevotional, showPaywallForReason]
  );

  // Convenience: check if can save chat (without showing paywall)
  const canSaveChat = useCallback(
    (currentCount: number): boolean => canCreateChat(currentCount),
    [canCreateChat]
  );

  // Convenience: check if can save devotional (without showing paywall)
  const canSaveDevotional = useCallback(
    (currentCount: number): boolean => canCreateDevotional(currentCount),
    [canCreateDevotional]
  );

  // Convenience: show specific paywalls
  const showChatLimitPaywall = useCallback(
    () => showPaywallForReason('chatLimitReached'),
    [showPaywallForReason]
  );

  const showDevotionalLimitPaywall = useCallback(
    () => showPaywallForReason('devotionalLimitReached'),
    [showPaywallForReason]
  );

  const showJourneyPaywall = useCallback(
    () => showPaywallForReason('journeyLocked'),
    [showPaywallForReason]
  );

  const showGreekHebrewPaywall = useCallback(
    () => showPaywallForReason('greekHebrewLocked'),
    [showPaywallForReason]
  );

  return {
    // State
    isPro,
    isLoading,
    subscriptionInfo,
    limits: FREE_TIER_LIMITS,

    // Feature access
    hasGreekHebrewAccess: store.hasGreekHebrewAccess,
    hasVerseInsightsAccess: store.hasVerseInsightsAccess,
    hasPrayerGuidanceAccess: store.hasPrayerGuidanceAccess,
    hasJourneyAccess: store.hasJourneyAccess,
    hasUnlimitedChats: store.hasUnlimitedChats,
    hasUnlimitedMessages: store.hasUnlimitedMessages,
    hasUnlimitedDevotionals: store.hasUnlimitedDevotionals,

    // Always free
    hasDailyVerseAccess: store.hasDailyVerseAccess,
    hasPrayerTrackingAccess: store.hasPrayerTrackingAccess,

    // Feature checking with paywall
    requirePro,
    checkChatLimit,
    checkMessageLimit,
    checkDevotionalLimit,
    checkFeatureAccess,

    // Convenience checks (without auto-showing paywall)
    canSaveChat,
    canSaveDevotional,

    // Paywall control
    showUpgradePaywall,
    showChatLimitPaywall,
    showDevotionalLimitPaywall,
    showJourneyPaywall,
    showGreekHebrewPaywall,
    hidePaywall,
  };
}

/**
 * Hook for managing subscription (purchase, restore, etc.)
 */
export function useManageSubscription() {
  const { isLoading, error, setError } = useSubscriptionStore();

  const purchase = useCallback(async (packageId: string) => {
    try {
      const packages = await revenueCatService.getPackages();
      const pkg = packages.find((p) => p.identifier === packageId);
      if (!pkg) {
        throw new Error('Package not found');
      }
      return await revenueCatService.purchase(pkg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
      throw err;
    }
  }, [setError]);

  const restore = useCallback(async () => {
    try {
      return await revenueCatService.restorePurchases();
    } catch (err) {
      setError('Failed to restore purchases');
      throw err;
    }
  }, [setError]);

  const refresh = useCallback(async () => {
    return await revenueCatService.refreshCustomerInfo();
  }, []);

  return {
    isLoading,
    error,
    purchase,
    restore,
    refresh,
    clearError: () => setError(null),
  };
}
