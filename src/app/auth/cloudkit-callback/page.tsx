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
    // CloudKit returns the web auth token in the URL hash or query params
    const ckWebAuthToken = searchParams.get('ckWebAuthToken');

    // Also check URL hash (CloudKit sometimes puts it there)
    const hash = window.location.hash.substring(1);
    const hashParams = new URLSearchParams(hash);
    const hashToken = hashParams.get('ckWebAuthToken');

    const token = ckWebAuthToken || hashToken;

    if (token) {
      // Store the token
      cloudKitRestClient.setWebAuthToken(token);
      setMessage('Connected to iCloud! Getting user info...');

      // Always get the CloudKit user record name for cross-platform subscription sync
      // This ensures the user ID matches what iOS uses for RevenueCat
      cloudKitRestClient.getCurrentUser().then(async (cloudKitUser) => {
        if (cloudKitUser?.userRecordName) {
          console.log('CloudKit callback - Got user record name:', cloudKitUser.userRecordName);

          // Update stored user with CloudKit ID
          const storedUser = localStorage.getItem('user');
          if (storedUser) {
            try {
              const user = JSON.parse(storedUser);
              // Only update if the ID is different (avoid unnecessary updates)
              if (user.id !== cloudKitUser.userRecordName) {
                console.log('CloudKit callback - Updating user ID from', user.id, 'to', cloudKitUser.userRecordName);
                user.id = cloudKitUser.userRecordName;
                localStorage.setItem('user', JSON.stringify(user));

                // Update the auth store so RevenueCat gets the right ID
                useAuthStore.getState().setUser(user);
              }

              // Configure RevenueCat with the correct CloudKit user ID
              setMessage('Syncing subscription...');
              try {
                await revenueCatService.configure(cloudKitUser.userRecordName);
                console.log('CloudKit callback - RevenueCat configured with CloudKit user ID');
              } catch (e) {
                console.warn('CloudKit callback - RevenueCat configure failed:', e);
                // Non-fatal - continue with redirect
              }
            } catch (e) {
              console.error('CloudKit callback - Failed to update user:', e);
              // Failed to update user - continue anyway
            }
          }
        } else {
          console.warn('CloudKit callback - No userRecordName in response');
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
      }).catch((err) => {
        console.error('CloudKit callback - getCurrentUser failed:', err);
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
            setMessage('No authentication token received');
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
