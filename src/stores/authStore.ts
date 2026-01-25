import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { cloudKitRestClient } from '@/lib/cloudkit/rest-client';

interface User {
  id: string;
  email?: string;
}

interface AuthState {
  // State
  isAuthenticated: boolean;
  isLoading: boolean;
  hasHydrated: boolean;
  user: User | null;
  error: string | null;

  // Actions
  setUser: (user: User) => void;
  signOut: () => void;
  checkAuth: () => void;
  clearError: () => void;
  setHasHydrated: (state: boolean) => void;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set, get) => ({
      // Initial state
      isAuthenticated: false,
      isLoading: false,
      hasHydrated: false,
      user: null,
      error: null,

      // Set hydration state
      setHasHydrated: (state: boolean) => {
        set({ hasHydrated: state });
      },

      // Set user after successful sign in
      setUser: (user: User) => {
        set({
          isAuthenticated: true,
          user,
          isLoading: false,
          error: null,
        });
      },

      // Sign out
      signOut: () => {
        cloudKitRestClient.clearWebAuthToken();
        if (typeof window !== 'undefined') {
          localStorage.removeItem('user');
          localStorage.removeItem('appleAuthToken');
        }
        set({
          isAuthenticated: false,
          user: null,
          isLoading: false,
          error: null,
        });
      },

      // Check current auth status from persisted state
      // The persist middleware already handles restoring isAuthenticated and user
      // We just need to verify the data is still valid
      checkAuth: () => {
        if (typeof window === 'undefined') return;

        // Get persisted state (already restored by zustand persist)
        const { isAuthenticated, user } = get();

        // Also check localStorage for user data as backup
        const userJson = localStorage.getItem('user');
        const appleToken = localStorage.getItem('appleAuthToken');

        if (isAuthenticated && user) {
          // Already authenticated from persisted state
          return;
        }

        // Try to restore from localStorage
        if (userJson && appleToken) {
          try {
            const parsedUser = JSON.parse(userJson);
            set({
              isAuthenticated: true,
              user: parsedUser,
              isLoading: false,
              error: null,
            });
          } catch {
            set({
              isAuthenticated: false,
              user: null,
              isLoading: false,
              error: null,
            });
          }
        } else {
          set({
            isAuthenticated: false,
            user: null,
            isLoading: false,
            error: null,
          });
        }
      },

      // Clear error message
      clearError: () => {
        set({ error: null });
      },
    }),
    {
      name: 'scripture-ai-auth',
      partialize: (state) => ({
        isAuthenticated: state.isAuthenticated,
        user: state.user,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    }
  )
);
