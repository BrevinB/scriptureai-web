'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Loader2, CheckCircle, XCircle } from 'lucide-react';
import { cloudKitRestClient } from '@/lib/cloudkit/rest-client';
import { useAuthStore } from '@/stores/authStore';
import { revenueCatService } from '@/lib/revenuecat/service';

function CloudKitCallbackContent() {
  const searchParams = useSearchParams();
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');
  const [message, setMessage] = useState('Processing authentication...');

  useEffect(() => {
    // Log the full URL for debugging redirect issues
    console.log('CloudKit callback - Full URL:', window.location.href);
    console.log('CloudKit callback - Search params:', window.location.search);
    console.log('CloudKit callback - Hash:', window.location.hash);

    // CloudKit returns the web auth token in the URL hash or query params
    const ckWebAuthToken = searchParams.get('ckWebAuthToken');

    // Also check URL hash (CloudKit sometimes puts it there)
    const hash = window.location.hash.substring(1);
    const hashParams = new URLSearchParams(hash);
    const hashToken = hashParams.get('ckWebAuthToken');

    const token = ckWebAuthToken || hashToken;
    console.log('CloudKit callback - Token found:', token ? 'yes' : 'no', '(query:', !!ckWebAuthToken, ', hash:', !!hashToken, ')');

    if (token) {
      // Store the token
      cloudKitRestClient.setWebAuthToken(token);
      setMessage('Connected to iCloud! Getting user info...');

      // Check if we need to update the user ID for cross-platform subscription support
      const needsUserUpdate = localStorage.getItem('needsCloudKitUserUpdate') === 'true';

      if (needsUserUpdate) {
        // Get the CloudKit user record name
        cloudKitRestClient.getCurrentUser().then(async (cloudKitUser) => {
          if (cloudKitUser?.userRecordName) {
            // Update stored user with CloudKit ID
            const storedUser = localStorage.getItem('user');
            if (storedUser) {
              try {
                const user = JSON.parse(storedUser);
                user.id = cloudKitUser.userRecordName;
                localStorage.setItem('user', JSON.stringify(user));

                // Update the auth store so RevenueCat gets the right ID
                useAuthStore.getState().setUser(user);

                // Configure RevenueCat with the correct CloudKit user ID
                setMessage('Syncing subscription...');
                try {
                  await revenueCatService.configure(cloudKitUser.userRecordName);
                } catch {
                  // Non-fatal - continue with redirect
                }
              } catch {
                // Failed to update user - continue anyway
              }
            }
          }
          localStorage.removeItem('needsCloudKitUserUpdate');

          setStatus('success');
          setMessage('Successfully connected! Redirecting...');

          // Redirect back to the original page
          setTimeout(() => {
            const returnPath = localStorage.getItem('cloudkit_return_path') || '/chat';
            localStorage.removeItem('cloudkit_return_path');
            window.location.href = returnPath;
          }, 1000);
        }).catch(() => {
          localStorage.removeItem('needsCloudKitUserUpdate');

          setStatus('success');
          setMessage('Connected! Redirecting...');

          setTimeout(() => {
            const returnPath = localStorage.getItem('cloudkit_return_path') || '/chat';
            localStorage.removeItem('cloudkit_return_path');
            window.location.href = returnPath;
          }, 1000);
        });
      } else {
        setStatus('success');
        setMessage('Successfully connected to iCloud! Redirecting...');

        // Redirect back to the original page
        setTimeout(() => {
          const returnPath = localStorage.getItem('cloudkit_return_path') || '/chat';
          localStorage.removeItem('cloudkit_return_path');
          window.location.href = returnPath;
        }, 1000);
      }
    } else {
      // Check for error
      const error = searchParams.get('error');
      if (error) {
        setStatus('error');
        setMessage(`Authentication failed: ${error}`);
      } else {
        // No token and no error - might be in hash, wait a bit
        setTimeout(() => {
          const retryHash = window.location.hash.substring(1);
          const retryParams = new URLSearchParams(retryHash);
          const retryToken = retryParams.get('ckWebAuthToken');

          if (retryToken) {
            cloudKitRestClient.setWebAuthToken(retryToken);
            setStatus('success');
            setMessage('Successfully connected to iCloud! Redirecting...');

            setTimeout(() => {
              const returnPath = localStorage.getItem('cloudkit_return_path') || '/chat';
              localStorage.removeItem('cloudkit_return_path');
              window.location.href = returnPath;
            }, 1000);
          } else {
            setStatus('error');
            setMessage('No authentication token received. Please check the CloudKit API token redirect URL configuration.');
            console.error('CloudKit callback - No token found after retry. URL:', window.location.href);
          }
        }, 500);
      }
    }
  }, [searchParams]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="text-center space-y-4">
        {status === 'loading' && (
          <>
            <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
            <p className="text-muted-foreground">{message}</p>
          </>
        )}
        {status === 'success' && (
          <>
            <CheckCircle className="h-12 w-12 text-green-500 mx-auto" />
            <p className="text-green-600 font-medium">{message}</p>
            <p className="text-sm text-muted-foreground">This window will close automatically...</p>
          </>
        )}
        {status === 'error' && (
          <>
            <XCircle className="h-12 w-12 text-destructive mx-auto" />
            <p className="text-destructive font-medium">{message}</p>
            <button
              onClick={() => window.close()}
              className="text-sm text-muted-foreground underline hover:text-foreground"
            >
              Close this window
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default function CloudKitCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="text-center space-y-4">
            <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto" />
            <p className="text-muted-foreground">Loading...</p>
          </div>
        </div>
      }
    >
      <CloudKitCallbackContent />
    </Suspense>
  );
}
