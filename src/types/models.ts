// TypeScript models matching iOS SwiftData schema
// Field names must match exactly for CloudKit sync

// ============================================
// Chat Models
// ============================================

export type ChatCategory =
  | 'prayer'
  | 'bibleStudy'
  | 'theology'
  | 'personalGrowth'
  | 'devotional'
  | 'general';

export type ResponseMode = 'quick' | 'balanced' | 'deep' | 'general';

export type MessageRole = 'user' | 'assistant' | 'system';

export interface Citation {
  id: string;
  source: string;      // e.g., "John 3:16 (ESV)"
  passage: string;     // The verse text
  url?: string;        // Deep link URL
}

export interface ChatPreview {
  keyPoint?: string;
  scriptureReference?: string;
  lastMessagePreview?: string;
}

export interface Chat {
  id: string;
  title: string;
  createdAt: Date;
  updatedAt: Date;
  category: ChatCategory;
  preview?: ChatPreview;
  isPinned: boolean;
  devotionalId?: string;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  citations: Citation[];
  createdAt: Date;
  intendedResponseMode?: ResponseMode;
}

// ============================================
// Journey Models
// ============================================

export type JourneyCategory = 'book' | 'topic' | 'character' | 'foundations';
export type JourneyDifficulty = 'beginner' | 'intermediate' | 'deep';

export interface HighlightedWord {
  id: string;
  word: string;              // English: "gospel"
  originalWord: string;      // Greek/Hebrew: "εὐαγγέλιον"
  transliteration: string;   // "euangelion"
  strongsNumber: string;     // "G2098"
  briefDefinition: string;   // "good news, glad tidings"
}

export interface JourneyDay {
  id: string;
  dayNumber: number;
  title: string;
  scripture: string;         // e.g., "Romans 1:1-17"
  scriptureText: string;     // Full passage text
  teaching: string;          // AI or curated content
  crossReferences: string[];
  highlightedWords: HighlightedWord[];
  reflectionQuestions: string[];
  isCompleted: boolean;
  completedAt?: Date;
  journalEntry?: string;
}

export interface Journey {
  id: string;
  title: string;
  journeyDescription: string;
  category: JourneyCategory;
  difficulty: JourneyDifficulty;
  totalDays: number;
  imageSystemName: string;   // SF Symbol name
  isPremium: boolean;
  isCustom: boolean;
  days: JourneyDay[];
  currentDay: number;
  isStarted: boolean;
  isCompleted: boolean;
  startedAt?: Date;
  completedAt?: Date;
  lastAccessedAt?: Date;
  createdAt: Date;
}

export interface Achievement {
  id: string;
  title: string;
  achievementDescription: string;
  iconSystemName: string;
  unlockedAt?: Date;
}

export interface UserJourneyProgress {
  id: string;
  currentStreak: number;
  longestStreak: number;
  totalDaysCompleted: number;
  lastCompletionDate?: Date;
  achievements: Achievement[];
  createdAt: Date;
  updatedAt: Date;
}

// ============================================
// Devotional Models
// ============================================

export type DevotionalScheduleType = 'undated' | 'consecutive' | 'weekly';
export type Weekday = 'sunday' | 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday';

export interface Devotional {
  id: string;
  title: string;
  topic: string;
  scripture: string;         // Main verse reference
  scriptureText: string;     // Full text
  reflection: string;
  application: string;
  prayer: string;
  questions: string[];
  seriesTitle?: string;
  dayNumber?: number;
  totalDays?: number;
  createdAt: Date;
  updatedAt: Date;
  isFromChat: boolean;
  chatId?: string;
  isFavorite: boolean;
  isCompleted: boolean;
  completedAt?: Date;
  scheduleType: DevotionalScheduleType;
  startDate?: Date;
  weekday?: Weekday;
}

export interface SharedDevotionalCollection {
  id: string;
  title: string;
  collectionDescription: string;
  imageSystemName: string;
  startDate: Date;
  endDate: Date;
  totalDays: number;
  isActive: boolean;
  createdAt: Date;
}

export interface SharedDevotional {
  id: string;
  collectionId: string;
  title: string;
  topic: string;
  scripture: string;
  scriptureText: string;
  reflection: string;
  application: string;
  prayer: string;
  questions: string[];
  seriesTitle: string;
  dayNumber: number;
  totalDays: number;
  scheduledDate: Date;
  createdAt: Date;
}

export interface UserSharedDevotional {
  id: string;
  sharedDevotionalId: string;
  collectionId: string;
  isCompleted: boolean;
  completedAt?: Date;
  joinedAt: Date;
}

export interface UserCollectionMembership {
  id: string;
  collectionId: string;
  joinedAt: Date;
  lastViewedAt?: Date;
}

// ============================================
// Prayer Models
// ============================================

export type PrayerCategory =
  | 'personal'
  | 'family'
  | 'friends'
  | 'health'
  | 'work'
  | 'church'
  | 'world'
  | 'thanksgiving'
  | 'guidance'
  | 'other';

export type PrayerStatus = 'Ongoing' | 'Answered';

export interface RelatedScripture {
  id: string;
  reference: string;   // e.g., "John 3:16"
  text: string;
}

export interface PrayerSession {
  id: string;
  prayedAt: Date;
  notes: string;
}

export interface PrayerUpdate {
  id: string;
  content: string;
  createdAt: Date;
}

export interface PrayerRequest {
  id: string;
  title: string;
  prayerDescription: string;
  category: PrayerCategory;
  status: PrayerStatus;
  createdAt: Date;
  answeredAt?: Date;
  answeredTestimony: string;
  isFavorite: boolean;
  reminderEnabled: boolean;
  relatedScriptures: RelatedScripture[];
  prayerCount: number;
  lastPrayedAt?: Date;
  prayerSessions: PrayerSession[];
  updates: PrayerUpdate[];
}

// ============================================
// Study Models
// ============================================

export interface OriginalWordData {
  id: string;
  original: string;        // Greek/Hebrew word
  transliteration: string;
  strongs?: string;        // Strong's number
  meaning: string;
}

export interface VerseStudy {
  id: string;
  reference: string;
  translation: string;
  verseText: string;
  originalText: string;    // Greek/Hebrew
  transliteration: string;
  wordBreakdown: OriginalWordData[];
  createdAt: Date;
  isFavorite: boolean;
}

export interface WordStudy {
  id: string;
  searchTerm: string;
  strongsNumber: string;
  originalWord: string;
  transliteration: string;
  definition: string;
  occurrences: number;
  relatedVerses: string[];
  createdAt: Date;
  isFavorite: boolean;
}

export interface BookmarkedVerse {
  id: string;
  reference: string;
  text: string;
  translation: string;
  sourceMessageId?: string;
  sourceChatId?: string;
  createdAt: Date;
  note?: string;
  highlightColor?: 'yellow' | 'blue' | 'green' | 'pink' | 'orange';
}

// ============================================
// Verse of the Day
// ============================================

export interface GlobalVerseOfTheDay {
  reference: string;
  text: string;
  dateKey: string;        // yyyy-MM-dd format
  generatedAt: Date;
}

// ============================================
// Usage & Settings
// ============================================

export interface UsageStats {
  id: string;
  expiringTokensUsed: number;
  expiringTokensAvailable: number;
  permanentTokensUsed: number;
  permanentTokensAvailable: number;
  resetDate: Date;
  tier: string;
  monthlyAllowance: number;
  lastUpdated: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type AppTheme = 'system' | 'light' | 'dark';

export interface BibleTranslation {
  id: string;
  name: string;
  abbreviation: string;
}

export type BibleApp = 'bibleGateway' | 'youVersion' | 'olivetree' | 'logos';

export interface UserSettings {
  theme: AppTheme;
  bibleTranslation: BibleTranslation;
  bibleApp: BibleApp;
  denomination?: string;
  notificationsEnabled: boolean;
  cloudKitEnabled: boolean;
}

// ============================================
// AI Response Formats
// ============================================

export interface QuickMessage {
  mode?: string;
  answer: string;
  verse?: {
    ref?: string;       // iOS prompts use 'ref'
    reference?: string; // Some responses use 'reference'
    text: string;
    translation?: string;
  };
  takeaway: string;
}

export interface BalancedMessage {
  mode?: string;
  summary: string;
  insights: string[];
  verses: Array<{
    ref?: string;       // iOS prompts use 'ref'
    reference?: string; // Some responses use 'reference'
    text: string;
    translation?: string;
  }>;
  application: string;
}

export interface DeepStudyMessage {
  mode?: string;
  overview: string;
  content: string[];
  keyVerses: Array<{
    ref?: string;       // iOS prompts use 'ref'
    reference?: string; // Some responses use 'reference'
    text: string;
    translation?: string;
    context?: string;
  }>;
  steps: string[];
  reflection: string;
}
