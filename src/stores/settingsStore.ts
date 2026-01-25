import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { AppTheme, BibleTranslation, BibleApp } from '@/types/models';

// Available Bible translations (matching iOS app)
export const BIBLE_TRANSLATIONS: BibleTranslation[] = [
  { id: 'ESV', name: 'English Standard Version', abbreviation: 'ESV' },
  { id: 'NIV', name: 'New International Version', abbreviation: 'NIV' },
  { id: 'KJV', name: 'King James Version', abbreviation: 'KJV' },
  { id: 'NASB', name: 'New American Standard Bible', abbreviation: 'NASB' },
  { id: 'NLT', name: 'New Living Translation', abbreviation: 'NLT' },
  { id: 'NRSV', name: 'New Revised Standard Version', abbreviation: 'NRSV' },
  { id: 'CSB', name: 'Christian Standard Bible', abbreviation: 'CSB' },
  { id: 'MSG', name: 'The Message', abbreviation: 'MSG' },
  { id: 'AMP', name: 'Amplified Bible', abbreviation: 'AMP' },
  { id: 'NKJV', name: 'New King James Version', abbreviation: 'NKJV' },
];

// Available denominations
export const DENOMINATIONS = [
  'Non-Denominational',
  'Baptist',
  'Catholic',
  'Methodist',
  'Presbyterian',
  'Lutheran',
  'Anglican/Episcopal',
  'Pentecostal',
  'Orthodox',
  'Reformed',
  'Other',
] as const;

interface SettingsState {
  // State
  theme: AppTheme;
  bibleTranslation: BibleTranslation;
  bibleApp: BibleApp;
  denomination: string;
  notificationsEnabled: boolean;

  // Actions
  setTheme: (theme: AppTheme) => void;
  setBibleTranslation: (translation: BibleTranslation) => void;
  setBibleApp: (app: BibleApp) => void;
  setDenomination: (denomination: string) => void;
  setNotificationsEnabled: (enabled: boolean) => void;
  resetToDefaults: () => void;
}

const DEFAULT_SETTINGS = {
  theme: 'system' as AppTheme,
  bibleTranslation: BIBLE_TRANSLATIONS[0], // ESV
  bibleApp: 'bibleGateway' as BibleApp,
  denomination: 'Non-Denominational',
  notificationsEnabled: true,
};

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      // Initial state
      ...DEFAULT_SETTINGS,

      // Actions
      setTheme: (theme) => set({ theme }),

      setBibleTranslation: (bibleTranslation) => set({ bibleTranslation }),

      setBibleApp: (bibleApp) => set({ bibleApp }),

      setDenomination: (denomination) => set({ denomination }),

      setNotificationsEnabled: (notificationsEnabled) => set({ notificationsEnabled }),

      resetToDefaults: () => set(DEFAULT_SETTINGS),
    }),
    {
      name: 'scripture-ai-settings',
    }
  )
);

// Helper to apply theme to document
export function applyTheme(theme: AppTheme) {
  if (typeof window === 'undefined') return;

  const root = document.documentElement;
  const systemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

  if (theme === 'dark' || (theme === 'system' && systemDark)) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
}
