'use client';

import { useState, useEffect } from 'react';
import { X, Check, Loader2, Sparkles, MessageSquare, BookOpen, Languages, Lightbulb, Heart, Map } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useSubscriptionStore,
  getPaywallMessage,
  type PaywallContext,
} from '@/stores/subscriptionStore';
import { revenueCatService, PRODUCT_IDS } from '@/lib/revenuecat/service';
import type { Package } from '@revenuecat/purchases-js';

// Pro features to highlight
const PRO_FEATURES = [
  {
    icon: MessageSquare,
    title: 'Unlimited Chats',
    description: 'Save as many conversations as you need',
  },
  {
    icon: BookOpen,
    title: 'Unlimited Devotionals',
    description: 'Create and save devotionals without limits',
  },
  {
    icon: Languages,
    title: 'Greek & Hebrew Studies',
    description: "Study original languages with Strong's numbers",
  },
  {
    icon: Lightbulb,
    title: 'Verse Insights',
    description: 'Historical and cultural context for any verse',
  },
  {
    icon: Heart,
    title: 'Prayer Guidance',
    description: 'AI-powered scripture suggestions for prayers',
  },
  {
    icon: Map,
    title: 'Learning Journeys',
    description: 'Guided Bible study paths',
  },
];

interface PaywallViewProps {
  context?: PaywallContext;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function PaywallView({ context: propContext, open: propOpen, onOpenChange }: PaywallViewProps) {
  const {
    showPaywall,
    paywallContext,
    hidePaywall,
    isPro,
    debugFreeUserMode,
  } = useSubscriptionStore();

  // In debug mode, treat user as free even if they have a subscription
  const effectiveIsPro = isPro && !debugFreeUserMode;

  const [packages, setPackages] = useState<Package[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isPurchasing, setIsPurchasing] = useState(false);
  const [selectedPackage, setSelectedPackage] = useState<Package | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Use props if provided, otherwise use store state
  const isOpen = propOpen !== undefined ? propOpen : showPaywall;
  const context = propContext || paywallContext;

  const handleClose = () => {
    if (onOpenChange) {
      onOpenChange(false);
    } else {
      hidePaywall();
    }
  };

  // Load packages on mount
  useEffect(() => {
    async function loadPackages() {
      setIsLoading(true);
      try {
        const pkgs = await revenueCatService.getPackages();
        setPackages(pkgs);

        // Auto-select yearly (best value) if available
        const yearlyPkg = pkgs.find(p =>
          p.rcBillingProduct?.identifier === PRODUCT_IDS.YEARLY
        );
        setSelectedPackage(yearlyPkg || pkgs[0] || null);
      } catch (err) {
        console.error('Failed to load packages:', err);
        setError('Failed to load subscription options');
      } finally {
        setIsLoading(false);
      }
    }

    if (isOpen) {
      loadPackages();
    }
  }, [isOpen]);

  // Handle purchase
  const handlePurchase = async () => {
    if (!selectedPackage) return;

    setIsPurchasing(true);
    setError(null);

    try {
      await revenueCatService.purchase(selectedPackage);
      handleClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setIsPurchasing(false);
    }
  };

  // Handle restore
  const handleRestore = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await revenueCatService.restorePurchases();
      if (useSubscriptionStore.getState().isPro) {
        handleClose();
      } else {
        setError('No active subscription found');
      }
    } catch {
      setError('Failed to restore purchases');
    } finally {
      setIsLoading(false);
    }
  };

  // Get contextual message
  const message = context?.type === 'featureLimit'
    ? getPaywallMessage(context.reason)
    : getPaywallMessage('upgrade');

  // Don't show if already pro (unless in debug mode)
  if (effectiveIsPro) {
    return null;
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader className="relative">
          <Button
            variant="ghost"
            size="icon"
            className="absolute right-0 top-0"
            onClick={handleClose}
          >
            <X className="h-4 w-4" />
          </Button>
          <div className="flex items-center gap-2">
            <Sparkles className="h-6 w-6 text-yellow-500" />
            <DialogTitle className="text-xl">{message.title}</DialogTitle>
          </div>
          <p className="text-sm text-muted-foreground">{message.description}</p>
        </DialogHeader>

        {/* Pro Features */}
        <div className="space-y-2">
          <p className="text-sm font-medium">Everything you get with Pro:</p>
          <div className="grid gap-2">
            {PRO_FEATURES.map((feature) => (
              <div key={feature.title} className="flex items-start gap-3">
                <div className="rounded-md bg-primary/10 p-1.5">
                  <feature.icon className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <p className="text-sm font-medium">{feature.title}</p>
                  <p className="text-xs text-muted-foreground">{feature.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Subscription Options */}
        <div className="space-y-3">
          <p className="text-sm font-medium">Choose your plan:</p>

          {isLoading ? (
            <div className="space-y-3">
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : packages.length === 0 ? (
            <Card className="p-4 text-center text-muted-foreground">
              <p>Subscription options unavailable</p>
              <p className="text-sm">Please try again later</p>
            </Card>
          ) : (
            <div className="space-y-2">
              {packages.map((pkg) => {
                const isYearly = pkg.rcBillingProduct?.identifier === PRODUCT_IDS.YEARLY;
                const isSelected = selectedPackage?.identifier === pkg.identifier;
                const price = pkg.rcBillingProduct?.currentPrice?.formattedPrice || '$?.??';
                const period = isYearly ? '/year' : '/month';

                return (
                  <Card
                    key={pkg.identifier}
                    className={`cursor-pointer transition-all ${
                      isSelected
                        ? 'border-primary ring-2 ring-primary/20'
                        : 'hover:border-primary/50'
                    }`}
                    onClick={() => setSelectedPackage(pkg)}
                  >
                    <CardHeader className="p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <CardTitle className="text-base">
                              {isYearly ? 'Pro Yearly' : 'Pro Monthly'}
                            </CardTitle>
                            {isYearly && (
                              <Badge variant="secondary" className="bg-green-500/10 text-green-600">
                                Best Value
                              </Badge>
                            )}
                          </div>
                          <CardDescription>
                            {isYearly
                              ? 'Save over 40% with annual billing'
                              : 'Flexible monthly subscription'}
                          </CardDescription>
                        </div>
                        <div className="text-right">
                          <p className="text-lg font-bold">
                            {price}
                            <span className="text-sm font-normal text-muted-foreground">
                              {period}
                            </span>
                          </p>
                        </div>
                      </div>
                    </CardHeader>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        {/* Error Message */}
        {error && (
          <p className="text-center text-sm text-destructive">{error}</p>
        )}

        {/* Actions */}
        <div className="space-y-2">
          <Button
            className="w-full"
            size="lg"
            onClick={handlePurchase}
            disabled={!selectedPackage || isPurchasing || isLoading}
          >
            {isPurchasing ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                <Check className="mr-2 h-4 w-4" />
                Subscribe Now
              </>
            )}
          </Button>

          <Button
            variant="ghost"
            className="w-full"
            onClick={handleRestore}
            disabled={isLoading || isPurchasing}
          >
            Restore Purchases
          </Button>
        </div>

        {/* Legal */}
        <p className="text-center text-xs text-muted-foreground">
          By subscribing, you agree to our Terms of Service and Privacy Policy.
          Subscriptions auto-renew unless cancelled.
        </p>
      </DialogContent>
    </Dialog>
  );
}

// Inline paywall for embedding in pages (not modal)
export function PaywallCard({ reason }: { reason?: PaywallContext }) {
  const message = reason?.type === 'featureLimit'
    ? getPaywallMessage(reason.reason)
    : getPaywallMessage('upgrade');

  const { showUpgradePaywall } = useSubscriptionStore();

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-primary/5 to-primary/10">
      <CardContent className="p-6 text-center">
        <Sparkles className="mx-auto mb-4 h-12 w-12 text-yellow-500" />
        <h3 className="mb-2 text-lg font-semibold">{message.title}</h3>
        <p className="mb-4 text-sm text-muted-foreground">{message.description}</p>
        <Button onClick={showUpgradePaywall}>
          Upgrade to Pro
        </Button>
      </CardContent>
    </Card>
  );
}
