'use client';

import { useEffect } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {
  MessageSquare,
  BookOpen,
  Compass,
  HandHeart,
  Languages,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/stores/authStore';
import { useSettingsStore, applyTheme } from '@/stores/settingsStore';
import { Skeleton } from '@/components/ui/skeleton';
import { PaywallView } from '@/components/subscription/PaywallView';
import { useInitializeSubscription } from '@/hooks/useSubscription';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import { cloudKitRestClient } from '@/lib/cloudkit/rest-client';

// Tab configuration matching iOS app
// Note: Journeys is hidden until fully implemented on iOS
const TABS = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, href: '/chat' },
  { id: 'verse', label: 'Verse', icon: BookOpen, href: '/verse' },
  { id: 'devotionals', label: 'Devotionals', icon: Compass, href: '/devotionals' },
  // { id: 'journeys', label: 'Journeys', icon: Map, href: '/journeys' }, // Hidden until iOS implementation complete
  { id: 'prayer', label: 'Prayer', icon: HandHeart, href: '/prayer' },
  { id: 'study', label: 'Study', icon: Languages, href: '/study' },
  { id: 'settings', label: 'Settings', icon: Settings, href: '/settings' },
] as const;

export default function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated, isLoading, hasHydrated, checkAuth, user, setUser } = useAuthStore();
  const { theme } = useSettingsStore();

  // Initialize subscription system
  useInitializeSubscription();

  // Sync debug mode from localStorage (development only)
  const { syncDebugMode } = useSubscriptionStore();
  useEffect(() => {
    if (process.env.NODE_ENV === 'development') {
      syncDebugMode();
    }
  }, [syncDebugMode]);

  // Check auth after hydration
  useEffect(() => {
    if (hasHydrated) {
      checkAuth();
    }
  }, [hasHydrated, checkAuth]);

  // Update user ID to CloudKit format if needed (for cross-platform subscription support)
  useEffect(() => {
    async function updateUserIdIfNeeded() {
      // Only run if authenticated and user ID doesn't start with _ (CloudKit format)
      if (!isAuthenticated || !user?.id || user.id.startsWith('_')) {
        return;
      }

      // Check if we have a CloudKit token
      if (!cloudKitRestClient.isAuthenticated()) {
        return;
      }

      try {
        console.log('Checking if user ID needs CloudKit update...');
        const cloudKitUser = await cloudKitRestClient.getCurrentUser();
        if (cloudKitUser?.userRecordName && cloudKitUser.userRecordName !== user.id) {
          console.log('Updating user ID to CloudKit format:', cloudKitUser.userRecordName);
          setUser({ ...user, id: cloudKitUser.userRecordName });
          // Also update localStorage
          localStorage.setItem('user', JSON.stringify({ ...user, id: cloudKitUser.userRecordName }));
        }
      } catch (err) {
        // CloudKit auth might be needed - don't block the app
        console.log('Could not get CloudKit user ID:', err);
      }
    }

    if (hasHydrated && isAuthenticated) {
      updateUserIdIfNeeded();
    }
  }, [hasHydrated, isAuthenticated, user, setUser]);

  // Apply theme
  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  // Redirect to sign in if not authenticated (only after hydration)
  useEffect(() => {
    if (hasHydrated && !isLoading && !isAuthenticated) {
      router.push('/signin');
    }
  }, [hasHydrated, isLoading, isAuthenticated, router]);

  // Show loading state while hydrating or loading
  if (!hasHydrated || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="space-y-4 text-center">
          <Skeleton className="mx-auto h-12 w-12 rounded-full" />
          <Skeleton className="mx-auto h-4 w-32" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  // Don't render if not authenticated (will redirect)
  if (!isAuthenticated) {
    return null;
  }

  // Determine active tab from pathname
  const activeTab = TABS.find((tab) =>
    pathname === tab.href || pathname.startsWith(`${tab.href}/`)
  )?.id || 'chat';

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Main content area */}
      <main className="flex-1 overflow-auto pb-20 md:pb-0 md:pl-20">
        <div className="mx-auto max-w-4xl p-4">
          {children}
        </div>
      </main>

      {/* Mobile bottom navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-background md:hidden">
        <div className="flex items-center justify-around">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;

            return (
              <Link
                key={tab.id}
                href={tab.href}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 py-2 text-xs transition-colors',
                  isActive
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Icon className={cn('h-5 w-5', isActive && 'fill-current')} />
                <span className="truncate">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Desktop sidebar navigation */}
      <nav className="fixed left-0 top-0 hidden h-full w-20 flex-col border-r bg-background md:flex">
        <div className="flex flex-1 flex-col items-center gap-2 py-4">
          {/* App logo/title */}
          <div className="mb-4 flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl">
            <Image
              src="/icons/icon-96x96.png"
              alt="ScriptureAI"
              width={48}
              height={48}
              className="h-full w-full object-cover"
            />
          </div>

          {/* Navigation tabs */}
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;

            return (
              <Link
                key={tab.id}
                href={tab.href}
                className={cn(
                  'group flex w-16 flex-col items-center gap-1 rounded-lg p-2 text-xs transition-colors',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
                title={tab.label}
              >
                <Icon
                  className={cn(
                    'h-5 w-5 transition-transform group-hover:scale-110',
                    isActive && 'fill-current'
                  )}
                />
                <span className="truncate">{tab.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Global Paywall Modal */}
      <PaywallView />
    </div>
  );
}
