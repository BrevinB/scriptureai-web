'use client';

import { useState, useEffect } from 'react';
import { Moon, Sun, Monitor, LogOut, Cloud, Sparkles, Crown, RefreshCw, Download, Bug } from 'lucide-react';
import { toast } from '@/hooks/use-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore, BIBLE_TRANSLATIONS, DENOMINATIONS, applyTheme } from '@/stores/settingsStore';
import { useSubscription, useManageSubscription } from '@/hooks/useSubscription';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { isDebugFreeUserEnabled, setDebugFreeUser } from '@/lib/api-client';
import type { AppTheme } from '@/types/models';

// Extend window type to include PWA install prompt
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function SettingsPage() {
  const { user, signOut } = useAuthStore();
  const {
    theme,
    bibleTranslation,
    denomination,
    notificationsEnabled,
    setTheme,
    setBibleTranslation,
    setDenomination,
    setNotificationsEnabled,
  } = useSettingsStore();
  const { isPro, subscriptionInfo, showUpgradePaywall } = useSubscription();
  const { restore, isLoading: isRestoring } = useManageSubscription();
  const { setDebugFreeUserMode, syncDebugMode } = useSubscriptionStore();

  // PWA install state
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  // Debug state (development only)
  const [debugFreeUser, setDebugFreeUserState] = useState(false);
  const isDevelopment = process.env.NODE_ENV === 'development';

  // Listen for PWA install prompt
  useEffect(() => {
    // Check if already installed
    if (window.matchMedia('(display-mode: standalone)').matches) {
      setIsInstalled(true);
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstall);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
    };
  }, []);

  // Initialize debug state from localStorage and sync with store
  useEffect(() => {
    if (isDevelopment) {
      const enabled = isDebugFreeUserEnabled();
      setDebugFreeUserState(enabled);
      setDebugFreeUserMode(enabled);

      // Listen for changes from other tabs
      const handleDebugChange = (e: CustomEvent<{ enabled: boolean }>) => {
        setDebugFreeUserState(e.detail.enabled);
        setDebugFreeUserMode(e.detail.enabled);
      };
      window.addEventListener('debugFreeUserChanged', handleDebugChange as EventListener);
      return () => {
        window.removeEventListener('debugFreeUserChanged', handleDebugChange as EventListener);
      };
    }
  }, [isDevelopment, setDebugFreeUserMode]);

  const handleThemeChange = (newTheme: AppTheme) => {
    setTheme(newTheme);
    applyTheme(newTheme);
    toast({
      title: 'Theme updated',
      description: `Switched to ${newTheme} mode`,
    });
  };

  const handleInstallPWA = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
          toast({
            title: 'App installed',
            description: 'ScriptureAI has been added to your home screen',
          });
          setIsInstalled(true);
        }
        setDeferredPrompt(null);
      } catch {
        toast({
          title: 'Installation failed',
          description: 'Unable to install the app. Try again later.',
          variant: 'destructive',
        });
      }
    } else if (!isInstalled) {
      // Provide instructions for manual installation
      toast({
        title: 'Install manually',
        description: 'Use your browser menu to "Add to Home Screen"',
      });
    }
  };

  const handleSignOut = async () => {
    if (confirm('Are you sure you want to sign out?')) {
      await signOut();
    }
  };

  const handleRestore = async () => {
    try {
      const customerInfo = await restore();
      if (customerInfo?.entitlements?.active && Object.keys(customerInfo.entitlements.active).length > 0) {
        toast({
          title: 'Subscription restored',
          description: 'Your Pro subscription has been restored',
        });
      } else {
        toast({
          title: 'No subscription found',
          description: 'No active subscription found to restore',
        });
      }
    } catch {
      toast({
        title: 'Restore failed',
        description: 'Failed to restore subscription. Please try again.',
        variant: 'destructive',
      });
    }
  };

  const formatExpirationDate = (date: Date | null) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Settings</h1>
      </div>

      {/* Account */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Account</CardTitle>
          <CardDescription>
            Signed in with Apple ID
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-primary-foreground">
                {user?.email?.charAt(0).toUpperCase() || 'U'}
              </div>
              <div>
                <p className="font-medium">{user?.email || 'iCloud User'}</p>
                <p className="text-sm text-muted-foreground">
                  Data synced across devices
                </p>
              </div>
            </div>
            <Cloud className="h-5 w-5 text-green-500" />
          </div>
          <Separator />
          <Button
            variant="destructive"
            className="w-full gap-2"
            onClick={handleSignOut}
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </Button>
        </CardContent>
      </Card>

      {/* Subscription */}
      <Card className={isPro ? 'border-yellow-500/50 bg-gradient-to-br from-yellow-500/5 to-orange-500/5' : ''}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isPro ? (
                <Crown className="h-5 w-5 text-yellow-500" />
              ) : (
                <Sparkles className="h-5 w-5 text-muted-foreground" />
              )}
              <CardTitle className="text-base">Subscription</CardTitle>
            </div>
            {isPro && (
              <Badge className="bg-gradient-to-r from-yellow-500 to-orange-500 text-white">
                Pro
              </Badge>
            )}
          </div>
          <CardDescription>
            {isPro ? 'You have full access to all features' : 'Upgrade to unlock all features'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {isPro ? (
            <>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <span className="font-medium text-green-600">
                    {subscriptionInfo.willRenew ? 'Active' : 'Active (Not Renewing)'}
                  </span>
                </div>
                {subscriptionInfo.expiresAt && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">
                      {subscriptionInfo.willRenew ? 'Renews' : 'Expires'}
                    </span>
                    <span>{formatExpirationDate(subscriptionInfo.expiresAt)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Plan</span>
                  <span>
                    {subscriptionInfo.productId?.includes('yearly') ? 'Pro Yearly' : 'Pro Monthly'}
                  </span>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Manage your subscription in your device&apos;s app store settings.
              </p>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <p className="text-sm">Unlock unlimited access to:</p>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  <li>• Unlimited chats & messages</li>
                  <li>• Unlimited devotionals</li>
                  <li>• Greek & Hebrew word studies</li>
                  <li>• Verse insights & context</li>
                  <li>• Prayer guidance</li>
                  <li>• Learning journeys</li>
                </ul>
              </div>
              <div className="flex gap-2">
                <Button className="flex-1 gap-2" onClick={showUpgradePaywall}>
                  <Sparkles className="h-4 w-4" />
                  Upgrade to Pro
                </Button>
                <Button
                  variant="outline"
                  onClick={handleRestore}
                  disabled={isRestoring}
                >
                  <RefreshCw className={`h-4 w-4 ${isRestoring ? 'animate-spin' : ''}`} />
                </Button>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Appearance</CardTitle>
          <CardDescription>
            Customize how ScriptureAI looks
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Theme</Label>
            <div className="grid grid-cols-3 gap-2">
              <Button
                variant={theme === 'light' ? 'default' : 'outline'}
                className="gap-2"
                onClick={() => handleThemeChange('light')}
              >
                <Sun className="h-4 w-4" />
                Light
              </Button>
              <Button
                variant={theme === 'dark' ? 'default' : 'outline'}
                className="gap-2"
                onClick={() => handleThemeChange('dark')}
              >
                <Moon className="h-4 w-4" />
                Dark
              </Button>
              <Button
                variant={theme === 'system' ? 'default' : 'outline'}
                className="gap-2"
                onClick={() => handleThemeChange('system')}
              >
                <Monitor className="h-4 w-4" />
                System
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Bible Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bible Settings</CardTitle>
          <CardDescription>
            Configure your Bible study preferences
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="translation">Bible Translation</Label>
            <Select
              value={bibleTranslation.id}
              onValueChange={(id) => {
                const translation = BIBLE_TRANSLATIONS.find((t) => t.id === id);
                if (translation) setBibleTranslation(translation);
              }}
            >
              <SelectTrigger id="translation">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BIBLE_TRANSLATIONS.map((translation) => (
                  <SelectItem key={translation.id} value={translation.id}>
                    {translation.abbreviation} - {translation.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="denomination">Denomination</Label>
            <Select value={denomination} onValueChange={setDenomination}>
              <SelectTrigger id="denomination">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DENOMINATIONS.map((d) => (
                  <SelectItem key={d} value={d}>
                    {d}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Helps provide relevant theological context in responses
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Notifications */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Notifications</CardTitle>
          <CardDescription>
            Manage notification preferences
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="notifications">Push Notifications</Label>
              <p className="text-sm text-muted-foreground">
                Receive daily verse and reminder notifications
              </p>
            </div>
            <Switch
              id="notifications"
              checked={notificationsEnabled}
              onCheckedChange={setNotificationsEnabled}
            />
          </div>
        </CardContent>
      </Card>

      {/* About */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">About</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm text-muted-foreground">
          <div className="flex justify-between">
            <span>Version</span>
            <span>1.0.0 (Web)</span>
          </div>
          <div className="flex justify-between">
            <span>Platform</span>
            <span>Web / PWA</span>
          </div>
          <div className="flex justify-between">
            <span>User ID</span>
            <span className="font-mono text-xs max-w-[200px] truncate" title={user?.id}>
              {user?.id || 'N/A'}
            </span>
          </div>
          <Separator className="my-4" />
          <div className="space-y-2">
            <a href="/privacy" className="block hover:underline">
              Privacy Policy
            </a>
            <a href="/terms" className="block hover:underline">
              Terms of Service
            </a>
            <a
              href="mailto:support@scriptureai.com"
              className="block hover:underline"
            >
              Contact Support
            </a>
          </div>
        </CardContent>
      </Card>

      {/* Install PWA prompt (for mobile) */}
      {!isInstalled && (
        <Card className="border-dashed">
          <CardContent className="flex items-center gap-4 py-4">
            <div className="flex-1">
              <p className="font-medium">Install ScriptureAI</p>
              <p className="text-sm text-muted-foreground">
                Add to your home screen for the best experience
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={handleInstallPWA}
            >
              <Download className="h-4 w-4" />
              Install
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Debug Section (Development Only) */}
      {isDevelopment && (
        <Card className="border-orange-500/50 bg-orange-500/5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Bug className="h-5 w-5 text-orange-500" />
              <CardTitle className="text-base">Developer Tools</CardTitle>
            </div>
            <CardDescription>
              Debug settings for testing (development mode only)
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="space-y-0.5">
                <Label htmlFor="debugFreeUser">Simulate Free User</Label>
                <p className="text-sm text-muted-foreground">
                  Test subscription limits as a free tier user
                </p>
              </div>
              <Switch
                id="debugFreeUser"
                checked={debugFreeUser}
                onCheckedChange={(enabled) => {
                  setDebugFreeUser(enabled);
                  setDebugFreeUserState(enabled);
                  setDebugFreeUserMode(enabled);
                  toast({
                    title: enabled ? 'Free user mode enabled' : 'Free user mode disabled',
                    description: enabled
                      ? 'API calls will be treated as free tier'
                      : 'Using actual subscription status. Refreshing...',
                  });
                  // Refresh page to ensure clean state when disabling
                  if (!enabled) {
                    setTimeout(() => window.location.reload(), 500);
                  }
                }}
              />
            </div>
            {debugFreeUser && (
              <div className="rounded-md bg-orange-500/10 p-3 text-sm text-orange-700 dark:text-orange-300">
                <strong>Debug mode active:</strong> All API requests will be treated as if you have no subscription.
                Free tier limits will be enforced.
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
