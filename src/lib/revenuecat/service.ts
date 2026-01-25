'use client';

import { Purchases, type Package, type CustomerInfo, type Offerings } from '@revenuecat/purchases-js';
import { useSubscriptionStore, type SubscriptionInfo } from '@/stores/subscriptionStore';

// RevenueCat Web Billing API Key (public, safe to expose)
// You'll need to create this in RevenueCat dashboard under Project Settings > API Keys > Web
const REVENUECAT_WEB_API_KEY = process.env.NEXT_PUBLIC_REVENUECAT_WEB_API_KEY || '';

// Entitlement identifier (must match iOS)
const PRO_ENTITLEMENT_ID = 'monthly_tokens';

// Product identifiers (must match iOS/RevenueCat dashboard)
export const PRODUCT_IDS = {
  MONTHLY: 'scripai_monthly_1000',
  YEARLY: 'scripai_yearly_5000',
} as const;

class RevenueCatService {
  private static instance: RevenueCatService;
  private purchases: Purchases | null = null;
  private isConfigured = false;
  private currentUserId: string | null = null;

  private constructor() {}

  static getInstance(): RevenueCatService {
    if (!RevenueCatService.instance) {
      RevenueCatService.instance = new RevenueCatService();
    }
    return RevenueCatService.instance;
  }

  /**
   * Configure the RevenueCat SDK
   * Call this after user authentication
   */
  async configure(appUserId: string): Promise<void> {
    if (typeof window === 'undefined') {
      console.warn('RevenueCat: Cannot configure on server');
      return;
    }

    if (!REVENUECAT_WEB_API_KEY) {
      console.warn('RevenueCat: Web API key not configured');
      return;
    }

    // If already configured with a different user, log in as the new user
    if (this.isConfigured && this.purchases && this.currentUserId !== appUserId) {
      try {
        await this.purchases.changeUser(appUserId);
        this.currentUserId = appUserId;
        // Always fetch fresh customer info after user change
        await this.refreshCustomerInfo();
        return;
      } catch {
        // Still update the user ID and try to refresh
        this.currentUserId = appUserId;
        await this.refreshCustomerInfo();
        return;
      }
    }

    if (this.isConfigured && this.purchases) {
      // Already configured with same user
      return;
    }

    try {
      this.purchases = Purchases.configure({
        apiKey: REVENUECAT_WEB_API_KEY,
        appUserId: appUserId,
      });

      this.isConfigured = true;
      this.currentUserId = appUserId;

      // Fetch initial customer info
      await this.refreshCustomerInfo();
    } catch (error) {
      console.error('RevenueCat: Failed to configure', error);
      throw error;
    }
  }

  /**
   * Configure with anonymous user ID
   */
  async configureAnonymous(): Promise<string> {
    if (typeof window === 'undefined') {
      throw new Error('Cannot configure on server');
    }

    const anonymousId = Purchases.generateRevenueCatAnonymousAppUserId();
    await this.configure(anonymousId);
    return anonymousId;
  }

  /**
   * Get available offerings (products)
   */
  async getOfferings(): Promise<Offerings | null> {
    if (!this.purchases) {
      console.warn('RevenueCat: Not configured');
      return null;
    }

    try {
      return await this.purchases.getOfferings();
    } catch (error) {
      console.error('RevenueCat: Failed to get offerings', error);
      return null;
    }
  }

  /**
   * Get current available packages for display
   */
  async getPackages(): Promise<Package[]> {
    const offerings = await this.getOfferings();
    if (!offerings?.current?.availablePackages) {
      return [];
    }
    return offerings.current.availablePackages;
  }

  /**
   * Purchase a package
   */
  async purchase(pkg: Package): Promise<CustomerInfo | null> {
    if (!this.purchases) {
      throw new Error('RevenueCat not configured');
    }

    const store = useSubscriptionStore.getState();
    store.setLoading(true);
    store.setError(null);

    try {
      const { customerInfo } = await this.purchases.purchase({ rcPackage: pkg });
      this.updateStoreFromCustomerInfo(customerInfo);
      return customerInfo;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Purchase failed';
      store.setError(errorMessage);
      throw error;
    } finally {
      store.setLoading(false);
    }
  }

  /**
   * Restore purchases (useful for users who reinstall)
   */
  async restorePurchases(): Promise<CustomerInfo | null> {
    if (!this.purchases) {
      console.warn('RevenueCat: Not configured');
      return null;
    }

    const store = useSubscriptionStore.getState();
    store.setLoading(true);

    try {
      const customerInfo = await this.purchases.getCustomerInfo();
      this.updateStoreFromCustomerInfo(customerInfo);
      return customerInfo;
    } catch (error) {
      console.error('RevenueCat: Failed to restore purchases', error);
      store.setError('Failed to restore purchases');
      return null;
    } finally {
      store.setLoading(false);
    }
  }

  /**
   * Refresh customer info and update store
   */
  async refreshCustomerInfo(): Promise<CustomerInfo | null> {
    if (!this.purchases) {
      return null;
    }

    try {
      const customerInfo = await this.purchases.getCustomerInfo();
      this.updateStoreFromCustomerInfo(customerInfo);
      return customerInfo;
    } catch (error) {
      console.error('RevenueCat: Failed to refresh customer info', error);
      return null;
    }
  }

  /**
   * Check if user has active Pro entitlement
   */
  async hasProAccess(): Promise<boolean> {
    const customerInfo = await this.refreshCustomerInfo();
    if (!customerInfo) return false;
    return PRO_ENTITLEMENT_ID in customerInfo.entitlements.active;
  }

  /**
   * Log out user (for anonymous -> identified migration or sign out)
   * Web SDK doesn't have explicit logout - we reset local state
   */
  async logOut(): Promise<void> {
    this.purchases = null;
    this.isConfigured = false;
    this.currentUserId = null;
    useSubscriptionStore.getState().clearSubscription();
  }

  /**
   * Update subscription store from CustomerInfo
   */
  private updateStoreFromCustomerInfo(customerInfo: CustomerInfo): void {
    const store = useSubscriptionStore.getState();

    // Get active entitlements
    const activeEntitlements = Object.keys(customerInfo.entitlements.active);
    const hasProEntitlement = PRO_ENTITLEMENT_ID in customerInfo.entitlements.active;

    // Get subscription details
    const proEntitlement = customerInfo.entitlements.active[PRO_ENTITLEMENT_ID];

    let subscriptionInfo: SubscriptionInfo;

    if (hasProEntitlement && proEntitlement) {
      const expiresAt = proEntitlement.expirationDate
        ? new Date(proEntitlement.expirationDate)
        : null;
      const willRenew = proEntitlement.willRenew ?? false;

      let status: SubscriptionInfo['status'] = 'none';
      if (proEntitlement.isActive) {
        status = willRenew ? 'activeRenewing' : 'activeNonRenewing';
      } else if (expiresAt && expiresAt > new Date()) {
        status = 'gracePeriod';
      } else {
        status = 'expired';
      }

      subscriptionInfo = {
        status,
        productId: proEntitlement.productIdentifier || null,
        expiresAt,
        isActive: proEntitlement.isActive,
        willRenew,
      };
    } else {
      subscriptionInfo = {
        status: 'none',
        productId: null,
        expiresAt: null,
        isActive: false,
        willRenew: false,
      };
    }

    store.setSubscription(subscriptionInfo, customerInfo.originalAppUserId);
    store.setEntitlements(activeEntitlements);
  }
}

export const revenueCatService = RevenueCatService.getInstance();

// Hook for easy access in components
export function useRevenueCat() {
  return revenueCatService;
}
