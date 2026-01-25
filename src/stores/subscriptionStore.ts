import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Free tier limits matching iOS
export const FREE_TIER_LIMITS = {
  maxSavedChats: 7,
  maxMessagesPerChat: 20,
  maxSavedDevotionals: 7,
} as const;

// Debug mode key (must match api-client.ts)
const DEBUG_FREE_USER_KEY = 'debugFreeUser';

/**
 * Check if debug free user mode is enabled (client-side)
 */
export function isDebugFreeUserMode(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(DEBUG_FREE_USER_KEY) === 'true';
}

// Paywall reasons matching iOS
export type PaywallReason =
  | 'chatLimitReached'
  | 'messageLimitReached'
  | 'devotionalLimitReached'
  | 'greekHebrewLocked'
  | 'verseInsightsLocked'
  | 'prayerGuidanceLocked'
  | 'journeyLocked'
  | 'upgrade';

export type PaywallContext =
  | { type: 'onboarding' }
  | { type: 'upgrade' }
  | { type: 'featureLimit'; reason: PaywallReason };

export type SubscriptionStatus =
  | 'none'
  | 'activeRenewing'
  | 'activeNonRenewing'
  | 'gracePeriod'
  | 'expired';

export interface SubscriptionInfo {
  status: SubscriptionStatus;
  productId: string | null;
  expiresAt: Date | null;
  isActive: boolean;
  willRenew: boolean;
}

interface SubscriptionState {
  // Core state
  isPro: boolean;
  isLoading: boolean;
  hasHydrated: boolean;
  subscriptionInfo: SubscriptionInfo;
  error: string | null;
  debugFreeUserMode: boolean; // Debug mode override

  // RevenueCat customer info
  customerId: string | null;
  entitlements: string[];

  // Paywall state
  showPaywall: boolean;
  paywallContext: PaywallContext | null;

  // Feature access (computed from isPro)
  hasGreekHebrewAccess: boolean;
  hasVerseInsightsAccess: boolean;
  hasPrayerGuidanceAccess: boolean;
  hasUnlimitedChats: boolean;
  hasUnlimitedMessages: boolean;
  hasUnlimitedDevotionals: boolean;
  hasJourneyAccess: boolean;

  // Always free features
  hasDailyVerseAccess: boolean;
  hasPrayerTrackingAccess: boolean;

  // Actions
  setHasHydrated: (state: boolean) => void;
  setSubscription: (info: SubscriptionInfo, customerId?: string) => void;
  setEntitlements: (entitlements: string[]) => void;
  clearSubscription: () => void;
  setError: (error: string | null) => void;
  setLoading: (loading: boolean) => void;

  // Paywall actions
  showPaywallForReason: (reason: PaywallReason) => void;
  showUpgradePaywall: () => void;
  showOnboardingPaywall: () => void;
  hidePaywall: () => void;

  // Feature checks
  canCreateChat: (currentChatCount: number) => boolean;
  canSendMessage: (currentMessageCount: number) => boolean;
  canCreateDevotional: (currentDevotionalCount: number) => boolean;
  checkFeatureAccess: (feature: 'greekHebrew' | 'verseInsights' | 'prayerGuidance' | 'journey') => boolean;

  // Debug mode
  setDebugFreeUserMode: (enabled: boolean) => void;
  syncDebugMode: () => void;
}

export const useSubscriptionStore = create<SubscriptionState>()(
  persist(
    (set, get) => ({
      // Initial state
      isPro: false,
      isLoading: false,
      hasHydrated: false,
      subscriptionInfo: {
        status: 'none',
        productId: null,
        expiresAt: null,
        isActive: false,
        willRenew: false,
      },
      error: null,
      debugFreeUserMode: false,
      customerId: null,
      entitlements: [],

      // Paywall state
      showPaywall: false,
      paywallContext: null,

      // Feature access (all false for free tier)
      hasGreekHebrewAccess: false,
      hasVerseInsightsAccess: false,
      hasPrayerGuidanceAccess: false,
      hasUnlimitedChats: false,
      hasUnlimitedMessages: false,
      hasUnlimitedDevotionals: false,
      hasJourneyAccess: false,

      // Always free
      hasDailyVerseAccess: true,
      hasPrayerTrackingAccess: true,

      // Hydration
      setHasHydrated: (state) => {
        set({ hasHydrated: state });
      },

      // Set subscription info
      setSubscription: (info, customerId) => {
        const isPro = info.isActive;
        set({
          subscriptionInfo: info,
          isPro,
          customerId: customerId || get().customerId,
          // Update all feature access based on isPro
          hasGreekHebrewAccess: isPro,
          hasVerseInsightsAccess: isPro,
          hasPrayerGuidanceAccess: isPro,
          hasUnlimitedChats: isPro,
          hasUnlimitedMessages: isPro,
          hasUnlimitedDevotionals: isPro,
          hasJourneyAccess: isPro,
          error: null,
        });
      },

      // Set entitlements from RevenueCat
      setEntitlements: (entitlements) => {
        const hasProEntitlement = entitlements.includes('monthly_tokens') ||
                                   entitlements.includes('pro') ||
                                   entitlements.includes('premium');
        set({
          entitlements,
          isPro: hasProEntitlement,
          hasGreekHebrewAccess: hasProEntitlement,
          hasVerseInsightsAccess: hasProEntitlement,
          hasPrayerGuidanceAccess: hasProEntitlement,
          hasUnlimitedChats: hasProEntitlement,
          hasUnlimitedMessages: hasProEntitlement,
          hasUnlimitedDevotionals: hasProEntitlement,
          hasJourneyAccess: hasProEntitlement,
        });
      },

      // Clear subscription (logout or expiration)
      clearSubscription: () => {
        set({
          isPro: false,
          subscriptionInfo: {
            status: 'none',
            productId: null,
            expiresAt: null,
            isActive: false,
            willRenew: false,
          },
          customerId: null,
          entitlements: [],
          hasGreekHebrewAccess: false,
          hasVerseInsightsAccess: false,
          hasPrayerGuidanceAccess: false,
          hasUnlimitedChats: false,
          hasUnlimitedMessages: false,
          hasUnlimitedDevotionals: false,
          hasJourneyAccess: false,
        });
      },

      setError: (error) => set({ error }),
      setLoading: (loading) => set({ isLoading: loading }),

      // Paywall actions
      showPaywallForReason: (reason) => {
        set({
          showPaywall: true,
          paywallContext: { type: 'featureLimit', reason },
        });
      },

      showUpgradePaywall: () => {
        set({
          showPaywall: true,
          paywallContext: { type: 'upgrade' },
        });
      },

      showOnboardingPaywall: () => {
        set({
          showPaywall: true,
          paywallContext: { type: 'onboarding' },
        });
      },

      hidePaywall: () => {
        set({
          showPaywall: false,
          paywallContext: null,
        });
      },

      // Feature check methods
      canCreateChat: (currentChatCount) => {
        const { isPro } = get();
        if (isPro) return true;
        return currentChatCount < FREE_TIER_LIMITS.maxSavedChats;
      },

      canSendMessage: (currentMessageCount) => {
        const { isPro } = get();
        if (isPro) return true;
        return currentMessageCount < FREE_TIER_LIMITS.maxMessagesPerChat;
      },

      canCreateDevotional: (currentDevotionalCount) => {
        const { isPro } = get();
        if (isPro) return true;
        return currentDevotionalCount < FREE_TIER_LIMITS.maxSavedDevotionals;
      },

      checkFeatureAccess: (feature) => {
        const state = get();
        // In debug mode, all features are locked
        if (state.debugFreeUserMode) return false;
        switch (feature) {
          case 'greekHebrew':
            return state.hasGreekHebrewAccess;
          case 'verseInsights':
            return state.hasVerseInsightsAccess;
          case 'prayerGuidance':
            return state.hasPrayerGuidanceAccess;
          case 'journey':
            return state.hasJourneyAccess;
          default:
            return false;
        }
      },

      // Debug mode actions
      setDebugFreeUserMode: (enabled) => {
        set({ debugFreeUserMode: enabled });
      },

      syncDebugMode: () => {
        const enabled = isDebugFreeUserMode();
        set({ debugFreeUserMode: enabled });
      },
    }),
    {
      name: 'scripture-ai-subscription',
      partialize: (state) => ({
        isPro: state.isPro,
        subscriptionInfo: state.subscriptionInfo,
        customerId: state.customerId,
        entitlements: state.entitlements,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);

// Helper function to get paywall message based on reason
export function getPaywallMessage(reason: PaywallReason): { title: string; description: string } {
  switch (reason) {
    case 'chatLimitReached':
      return {
        title: 'Chat Limit Reached',
        description: `You've reached the free limit of ${FREE_TIER_LIMITS.maxSavedChats} saved chats. Upgrade to Pro for unlimited chats.`,
      };
    case 'messageLimitReached':
      return {
        title: 'Message Limit Reached',
        description: `You've reached the free limit of ${FREE_TIER_LIMITS.maxMessagesPerChat} messages per chat. Upgrade to Pro for unlimited messages.`,
      };
    case 'devotionalLimitReached':
      return {
        title: 'Devotional Limit Reached',
        description: `You've reached the free limit of ${FREE_TIER_LIMITS.maxSavedDevotionals} saved devotionals. Upgrade to Pro for unlimited devotionals.`,
      };
    case 'greekHebrewLocked':
      return {
        title: 'Greek & Hebrew Studies',
        description: 'Unlock original language word studies with Strong\'s numbers and detailed definitions.',
      };
    case 'verseInsightsLocked':
      return {
        title: 'Verse Insights',
        description: 'Unlock historical context, cultural background, and deeper insights for any verse.',
      };
    case 'prayerGuidanceLocked':
      return {
        title: 'Prayer Guidance',
        description: 'Unlock AI-powered scripture suggestions and guidance for your prayers.',
      };
    case 'journeyLocked':
      return {
        title: 'Learning Journeys',
        description: 'Unlock guided Bible study journeys to deepen your understanding of Scripture.',
      };
    case 'upgrade':
    default:
      return {
        title: 'Upgrade to Pro',
        description: 'Get unlimited access to all features and deepen your faith journey.',
      };
  }
}
