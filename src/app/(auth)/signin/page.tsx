'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { appleAuth } from '@/lib/apple-auth';
import { useAuthStore } from '@/stores/authStore';
import { cloudKitRestClient } from '@/lib/cloudkit/rest-client';

// Apple logo SVG component
function AppleLogo({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09l.01-.01zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
    </svg>
  );
}

export default function SignInPage() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Trigger Apple Sign In popup
      const appleResponse = await appleAuth.signIn();

      console.log('Apple auth response:', appleResponse);

      // Exchange the authorization code for tokens via our API
      const response = await fetch('/api/auth/apple/callback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: appleResponse.authorization.code,
          id_token: appleResponse.authorization.id_token,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Authentication failed');
      }

      const data = await response.json();
      console.log('Auth callback response:', data);

      // Store tokens and set up CloudKit
      if (typeof window !== 'undefined') {
        // Save Apple auth token for session persistence
        if (data.tokens?.id_token) {
          localStorage.setItem('appleAuthToken', data.tokens.id_token);
          // Set CloudKit auth token
          cloudKitRestClient.setWebAuthToken(data.tokens.id_token);
        }
      }

      // Try to get CloudKit user ID (for cross-platform subscription matching with iOS)
      // This requires CloudKit OAuth which is separate from Apple Sign In
      let userId = data.user.id; // Start with Apple Sign In sub as default
      let needsCloudKitAuth = false;

      console.log('Attempting to get CloudKit user ID...');
      try {
        const cloudKitUser = await cloudKitRestClient.getCurrentUser();
        console.log('CloudKit getCurrentUser response:', cloudKitUser);
        if (cloudKitUser?.userRecordName) {
          userId = cloudKitUser.userRecordName;
          console.log('Using CloudKit user ID:', userId);
        } else {
          console.warn('CloudKit user response missing userRecordName');
          needsCloudKitAuth = true;
        }
      } catch (err: unknown) {
        console.error('CloudKit getCurrentUser failed:', err);
        // Check if this is an auth required error
        if (err instanceof Error && err.message === 'CLOUDKIT_AUTH_REQUIRED') {
          needsCloudKitAuth = true;
          const redirectURL = (err as Error & { redirectURL?: string }).redirectURL;
          if (redirectURL) {
            console.log('CloudKit auth required, will redirect after saving user');
            // Store the redirect URL for later
            localStorage.setItem('pendingCloudKitAuth', redirectURL);
          }
        }
      }

      // Create user with the best ID we have
      // If CloudKit auth is needed, we'll update the ID later
      const user = {
        id: userId,
        email: data.user.email,
      };

      // Save user info
      if (typeof window !== 'undefined') {
        localStorage.setItem('user', JSON.stringify(user));
      }

      // Update auth store
      useAuthStore.getState().setUser(user);

      // If CloudKit auth is needed, redirect to it
      // The callback will then update the user ID
      if (needsCloudKitAuth) {
        const pendingUrl = localStorage.getItem('pendingCloudKitAuth');
        if (pendingUrl) {
          console.log('Redirecting to CloudKit OAuth...');
          localStorage.removeItem('pendingCloudKitAuth');
          // Store that we need to update user ID after CloudKit auth
          localStorage.setItem('needsCloudKitUserUpdate', 'true');
          cloudKitRestClient.startOAuthFlow(pendingUrl);
          return; // Don't navigate to /chat, OAuth will redirect
        }
      }

      // Redirect to main app
      router.push('/chat');
    } catch (err) {
      console.error('Sign in error:', err);
      setError(err instanceof Error ? err.message : 'Sign in failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background to-muted p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          {/* App logo */}
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl shadow-lg">
            <Image
              src="/icons/icon-192x192.png"
              alt="ScriptureAI"
              width={80}
              height={80}
              className="h-full w-full object-cover"
            />
          </div>

          <CardTitle className="text-2xl">ScriptureAI</CardTitle>
          <CardDescription>
            AI-powered Bible study companion
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Description */}
          <p className="text-center text-sm text-muted-foreground">
            Sign in with your Apple ID to sync your chats, journeys, prayers, and devotionals across all your devices.
          </p>

          {/* Error message */}
          {error && (
            <div className="rounded-lg bg-destructive/10 p-3 text-center text-sm text-destructive">
              {error}
            </div>
          )}

          {/* Sign in button */}
          <Button
            onClick={handleSignIn}
            disabled={isLoading}
            className="w-full gap-2 bg-black text-white hover:bg-black/90 dark:bg-white dark:text-black dark:hover:bg-white/90"
            size="lg"
          >
            {isLoading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <AppleLogo className="h-5 w-5" />
            )}
            {isLoading ? 'Signing in...' : 'Sign in with Apple'}
          </Button>

          {/* Privacy note */}
          <p className="text-center text-xs text-muted-foreground">
            By signing in, you agree to our{' '}
            <a href="/terms" className="underline hover:text-foreground">
              Terms of Service
            </a>{' '}
            and{' '}
            <a href="/privacy" className="underline hover:text-foreground">
              Privacy Policy
            </a>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
