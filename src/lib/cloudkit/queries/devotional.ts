/**
 * CloudKit queries for Devotional records
 * Personal devotionals: PRIVATE database
 * Shared collections/devotionals: PUBLIC database
 */

import { cloudKitRestClient, type CloudKitRecord, type CloudKitFieldValue } from '../rest-client';
import type {
  Devotional,
  SharedDevotionalCollection,
  SharedDevotional,
  UserSharedDevotional,
  UserCollectionMembership,
  DevotionalScheduleType,
  Weekday,
} from '@/types/models';

// Record type names in CloudKit (match iOS SwiftData schema)
const DEVOTIONAL_RECORD_TYPE = 'CD_DevotionalSD';
const SHARED_COLLECTION_RECORD_TYPE = 'SharedDevotionalCollection';
const SHARED_DEVOTIONAL_RECORD_TYPE = 'SharedDevotional';
const USER_SHARED_DEVOTIONAL_RECORD_TYPE = 'CD_UserSharedDevotionalSD';
const USER_MEMBERSHIP_RECORD_TYPE = 'CD_UserCollectionMembershipSD';

// ============================================
// Personal Devotionals (Private Database)
// ============================================

/**
 * Parse a CloudKit record into a Devotional object
 */
function parseDevotional(record: CloudKitRecord): Devotional {
  // Safely access fields (might be undefined on newly created records)
  const fields = record.fields || {};

  // Parse questions from JSON data if present
  // SwiftData may use CD_questions (transformable) or CD_questionsData
  let questions: string[] = [];
  const questionsData = fields.CD_questions?.value || fields.CD_questionsData?.value;
  if (questionsData && typeof questionsData === 'string') {
    try {
      questions = JSON.parse(atob(questionsData));
    } catch {
      // Ignore parse errors
    }
  }

  return {
    id: (fields.CD_id?.value as string) || record.recordName,
    title: (fields.CD_title?.value as string) || 'Untitled Devotional',
    topic: (fields.CD_topic?.value as string) || '',
    scripture: (fields.CD_scripture?.value as string) || '',
    scriptureText: (fields.CD_scriptureText?.value as string) || '',
    reflection: (fields.CD_reflection?.value as string) || '',
    application: (fields.CD_application?.value as string) || '',
    prayer: (fields.CD_prayer?.value as string) || '',
    questions,
    seriesTitle: (fields.CD_seriesTitle?.value as string) || undefined,
    dayNumber: (fields.CD_dayNumber?.value as number) || undefined,
    totalDays: (fields.CD_totalDays?.value as number) || undefined,
    createdAt: new Date((fields.CD_createdAt?.value as number) || Date.now()),
    updatedAt: new Date((fields.CD_updatedAt?.value as number) || Date.now()),
    isFromChat: (fields.CD_isFromChat?.value as number) === 1,
    chatId: (fields.CD_chatId?.value as string) || undefined,
    isFavorite: (fields.CD_isFavorite?.value as number) === 1,
    isCompleted: (fields.CD_isCompleted?.value as number) === 1,
    completedAt: fields.CD_completedAt?.value
      ? new Date(fields.CD_completedAt.value as number)
      : undefined,
    scheduleType: ((fields.CD_scheduleTypeRaw?.value as string) || 'undated') as DevotionalScheduleType,
    startDate: fields.CD_startDate?.value
      ? new Date(fields.CD_startDate.value as number)
      : undefined,
    weekday: (fields.CD_weekdayRaw?.value as Weekday) || undefined,
  };
}

/**
 * Fetch all personal devotionals
 */
export async function fetchDevotionals(): Promise<Devotional[]> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: DEVOTIONAL_RECORD_TYPE,
      sortBy: [{ fieldName: 'CD_createdAt', ascending: false }],
    });
    return records.map(parseDevotional);
  } catch (error) {
    console.warn('Failed to fetch devotionals:',
      error instanceof Error ? error.message : 'Unknown error');
    return [];
  }
}

/**
 * Fetch a single devotional by ID
 */
export async function fetchDevotional(devotionalId: string): Promise<Devotional | null> {
  const records = await cloudKitRestClient.queryPrivate({
    recordType: DEVOTIONAL_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: devotionalId },
    }],
  });

  if (records.length === 0) {
    return null;
  }

  return parseDevotional(records[0]);
}

/**
 * Create a new devotional
 */
export async function createDevotional(devotional: Omit<Devotional, 'id' | 'createdAt' | 'updatedAt'>): Promise<Devotional> {
  const id = crypto.randomUUID();
  const now = Date.now();
  const nowDate = new Date(now);

  const fields: Record<string, CloudKitFieldValue> = {
    CD_id: { value: id },
    CD_title: { value: devotional.title },
    CD_topic: { value: devotional.topic },
    CD_scripture: { value: devotional.scripture },
    CD_scriptureText: { value: devotional.scriptureText },
    CD_reflection: { value: devotional.reflection },
    CD_application: { value: devotional.application },
    CD_prayer: { value: devotional.prayer },
    CD_createdAt: { value: now },
    CD_updatedAt: { value: now },
    CD_isFromChat: { value: devotional.isFromChat ? 1 : 0 },
    CD_isFavorite: { value: devotional.isFavorite ? 1 : 0 },
    CD_isCompleted: { value: devotional.isCompleted ? 1 : 0 },
    CD_scheduleTypeRaw: { value: devotional.scheduleType },
  };

  // Note: SwiftData stores [String] arrays as transformable binary data
  // The field name in CloudKit is CD_questions (not CD_questionsData)
  // and it needs to be sent as BYTES type
  if (devotional.questions.length > 0) {
    // Encode as JSON, then to base64 for BYTES type
    const questionsJson = JSON.stringify(devotional.questions);
    const questionsBase64 = btoa(questionsJson);
    fields.CD_questions = { value: questionsBase64, type: 'BYTES' };
  }
  if (devotional.seriesTitle) {
    fields.CD_seriesTitle = { value: devotional.seriesTitle };
  }
  if (devotional.dayNumber !== undefined) {
    fields.CD_dayNumber = { value: devotional.dayNumber };
  }
  if (devotional.totalDays !== undefined) {
    fields.CD_totalDays = { value: devotional.totalDays };
  }
  if (devotional.chatId) {
    fields.CD_chatId = { value: devotional.chatId };
  }
  if (devotional.startDate) {
    fields.CD_startDate = { value: devotional.startDate.getTime() };
  }
  if (devotional.weekday) {
    fields.CD_weekdayRaw = { value: devotional.weekday };
  }

  // Save to CloudKit - use the ID as recordName for consistency with iOS
  await cloudKitRestClient.savePrivate([{
    recordType: DEVOTIONAL_RECORD_TYPE,
    recordName: id,
    fields,
  }]);

  // Return the constructed devotional object directly
  // (CloudKit response may not include all fields)
  return {
    id,
    title: devotional.title,
    topic: devotional.topic,
    scripture: devotional.scripture,
    scriptureText: devotional.scriptureText,
    reflection: devotional.reflection,
    application: devotional.application,
    prayer: devotional.prayer,
    questions: devotional.questions,
    seriesTitle: devotional.seriesTitle,
    dayNumber: devotional.dayNumber,
    totalDays: devotional.totalDays,
    createdAt: nowDate,
    updatedAt: nowDate,
    isFromChat: devotional.isFromChat,
    chatId: devotional.chatId,
    isFavorite: devotional.isFavorite,
    isCompleted: devotional.isCompleted,
    completedAt: devotional.completedAt,
    scheduleType: devotional.scheduleType,
    startDate: devotional.startDate,
    weekday: devotional.weekday,
  };
}

/**
 * Update a devotional
 */
export async function updateDevotional(
  devotionalId: string,
  updates: Partial<Pick<Devotional, 'title' | 'isFavorite' | 'isCompleted' | 'completedAt'>>
): Promise<Devotional | null> {
  // Fetch existing record
  const existingRecords = await cloudKitRestClient.queryPrivate({
    recordType: DEVOTIONAL_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: devotionalId },
    }],
  });

  if (existingRecords.length === 0) {
    return null;
  }

  const existingRecord = existingRecords[0];
  const fields: Record<string, { value: unknown }> = {
    ...existingRecord.fields,
    CD_updatedAt: { value: Date.now() },
  };

  if (updates.title !== undefined) {
    fields.CD_title = { value: updates.title };
  }
  if (updates.isFavorite !== undefined) {
    fields.CD_isFavorite = { value: updates.isFavorite ? 1 : 0 };
  }
  if (updates.isCompleted !== undefined) {
    fields.CD_isCompleted = { value: updates.isCompleted ? 1 : 0 };
  }
  if (updates.completedAt !== undefined) {
    fields.CD_completedAt = { value: updates.completedAt?.getTime() };
  }

  const savedRecords = await cloudKitRestClient.savePrivate([{
    recordType: DEVOTIONAL_RECORD_TYPE,
    recordName: existingRecord.recordName,
    recordChangeTag: existingRecord.recordChangeTag,
    fields,
  }]);

  return parseDevotional(savedRecords[0]);
}

/**
 * Delete a devotional
 */
export async function deleteDevotional(devotionalId: string): Promise<boolean> {
  const records = await cloudKitRestClient.queryPrivate({
    recordType: DEVOTIONAL_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: devotionalId },
    }],
  });

  if (records.length === 0) {
    return false;
  }

  await cloudKitRestClient.deletePrivate([records[0].recordName], DEVOTIONAL_RECORD_TYPE);
  return true;
}

/**
 * Toggle favorite status for a devotional
 */
export async function toggleDevotionalFavorite(devotionalId: string): Promise<Devotional | null> {
  const devotional = await fetchDevotional(devotionalId);
  if (!devotional) return null;

  return updateDevotional(devotionalId, { isFavorite: !devotional.isFavorite });
}

/**
 * Mark a devotional as completed
 */
export async function completeDevotional(devotionalId: string): Promise<Devotional | null> {
  return updateDevotional(devotionalId, {
    isCompleted: true,
    completedAt: new Date(),
  });
}

// ============================================
// Shared Collections (Public Database)
// ============================================

/**
 * Parse a CloudKit record into a SharedDevotionalCollection object
 */
function parseSharedCollection(record: CloudKitRecord): SharedDevotionalCollection {
  return {
    id: (record.fields.id?.value as string) || record.recordName,
    title: (record.fields.title?.value as string) || 'Untitled Collection',
    collectionDescription: (record.fields.collectionDescription?.value as string) || '',
    imageSystemName: (record.fields.imageSystemName?.value as string) || 'book.fill',
    startDate: new Date((record.fields.startDate?.value as number) || Date.now()),
    endDate: new Date((record.fields.endDate?.value as number) || Date.now()),
    totalDays: (record.fields.totalDays?.value as number) || 0,
    isActive: (record.fields.isActive?.value as boolean) || false,
    createdAt: new Date((record.fields.createdAt?.value as number) || Date.now()),
  };
}

/**
 * Fetch all active shared collections from public database
 *
 * Note: Returns empty array if SharedDevotionalCollection record type
 * doesn't exist or isn't configured in CloudKit public database.
 */
export async function fetchSharedCollections(): Promise<SharedDevotionalCollection[]> {
  try {
    const records = await cloudKitRestClient.queryPublic({
      recordType: SHARED_COLLECTION_RECORD_TYPE,
      filterBy: [{
        fieldName: 'isActive',
        comparator: 'EQUALS',
        fieldValue: { value: 1 },
      }],
      sortBy: [{ fieldName: 'startDate', ascending: false }],
    });
    return records.map(parseSharedCollection);
  } catch (error) {
    // Public database might not have shared collections set up yet
    console.warn('Shared collections not available:',
      error instanceof Error ? error.message : 'Unknown error');
    return [];
  }
}

/**
 * Fetch a single shared collection by ID
 */
export async function fetchSharedCollection(collectionId: string): Promise<SharedDevotionalCollection | null> {
  try {
    const records = await cloudKitRestClient.queryPublic({
      recordType: SHARED_COLLECTION_RECORD_TYPE,
      filterBy: [{
        fieldName: 'id',
        comparator: 'EQUALS',
        fieldValue: { value: collectionId },
      }],
    });

    if (records.length === 0) {
      return null;
    }

    return parseSharedCollection(records[0]);
  } catch (error) {
    console.error('Failed to fetch shared collection:', error);
    return null;
  }
}

// ============================================
// Shared Devotionals (Public Database)
// ============================================

/**
 * Parse a CloudKit record into a SharedDevotional object
 */
function parseSharedDevotional(record: CloudKitRecord): SharedDevotional {
  let questions: string[] = [];
  const questionsData = record.fields.questionsData?.value;
  if (questionsData && typeof questionsData === 'string') {
    try {
      questions = JSON.parse(atob(questionsData));
    } catch {
      // Ignore parse errors
    }
  }

  return {
    id: (record.fields.id?.value as string) || record.recordName,
    collectionId: (record.fields.collectionId?.value as string) || '',
    title: (record.fields.title?.value as string) || 'Untitled',
    topic: (record.fields.topic?.value as string) || '',
    scripture: (record.fields.scripture?.value as string) || '',
    scriptureText: (record.fields.scriptureText?.value as string) || '',
    reflection: (record.fields.reflection?.value as string) || '',
    application: (record.fields.application?.value as string) || '',
    prayer: (record.fields.prayer?.value as string) || '',
    questions,
    seriesTitle: (record.fields.seriesTitle?.value as string) || '',
    dayNumber: (record.fields.dayNumber?.value as number) || 1,
    totalDays: (record.fields.totalDays?.value as number) || 1,
    scheduledDate: new Date((record.fields.scheduledDate?.value as number) || Date.now()),
    createdAt: new Date((record.fields.createdAt?.value as number) || Date.now()),
  };
}

/**
 * Fetch shared devotionals for a collection
 */
export async function fetchSharedDevotionals(collectionId: string): Promise<SharedDevotional[]> {
  try {
    const records = await cloudKitRestClient.queryPublic({
      recordType: SHARED_DEVOTIONAL_RECORD_TYPE,
      filterBy: [{
        fieldName: 'collectionId',
        comparator: 'EQUALS',
        fieldValue: { value: collectionId },
      }],
      sortBy: [{ fieldName: 'dayNumber', ascending: true }],
    });
    return records.map(parseSharedDevotional);
  } catch (error) {
    console.error('Failed to fetch shared devotionals:', error);
    return [];
  }
}

/**
 * Fetch today's shared devotional for a collection
 */
export async function fetchTodaySharedDevotional(collectionId: string): Promise<SharedDevotional | null> {
  const devotionals = await fetchSharedDevotionals(collectionId);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // Find devotional scheduled for today
  const todayDevotional = devotionals.find(d => {
    const scheduled = new Date(d.scheduledDate);
    scheduled.setHours(0, 0, 0, 0);
    return scheduled.getTime() === today.getTime();
  });

  return todayDevotional || null;
}

// ============================================
// User Progress (Private Database)
// ============================================

/**
 * Parse a CloudKit record into a UserCollectionMembership object
 */
function parseUserMembership(record: CloudKitRecord): UserCollectionMembership {
  return {
    id: (record.fields.CD_id?.value as string) || record.recordName,
    collectionId: (record.fields.CD_collectionId?.value as string) || '',
    joinedAt: new Date((record.fields.CD_joinedAt?.value as number) || Date.now()),
    lastViewedAt: record.fields.CD_lastViewedAt?.value
      ? new Date(record.fields.CD_lastViewedAt.value as number)
      : undefined,
  };
}

/**
 * Parse a CloudKit record into a UserSharedDevotional object
 */
function parseUserSharedDevotional(record: CloudKitRecord): UserSharedDevotional {
  return {
    id: (record.fields.CD_id?.value as string) || record.recordName,
    sharedDevotionalId: (record.fields.CD_sharedDevotionalId?.value as string) || '',
    collectionId: (record.fields.CD_collectionId?.value as string) || '',
    isCompleted: (record.fields.CD_isCompleted?.value as boolean) || false,
    completedAt: record.fields.CD_completedAt?.value
      ? new Date(record.fields.CD_completedAt.value as number)
      : undefined,
    joinedAt: new Date((record.fields.CD_joinedAt?.value as number) || Date.now()),
  };
}

/**
 * Fetch user's collection memberships
 */
export async function fetchUserMemberships(): Promise<UserCollectionMembership[]> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: USER_MEMBERSHIP_RECORD_TYPE,
      sortBy: [{ fieldName: 'CD_joinedAt', ascending: false }],
    });
    return records.map(parseUserMembership);
  } catch (error) {
    console.warn('Failed to fetch user memberships:',
      error instanceof Error ? error.message : 'Unknown error');
    return [];
  }
}

/**
 * Fetch user's progress for shared devotionals in a collection
 */
export async function fetchUserSharedDevotionals(collectionId: string): Promise<UserSharedDevotional[]> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: USER_SHARED_DEVOTIONAL_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_collectionId',
        comparator: 'EQUALS',
        fieldValue: { value: collectionId },
      }],
    });
    return records.map(parseUserSharedDevotional);
  } catch (error) {
    console.error('Failed to fetch user shared devotionals:', error);
    return [];
  }
}

/**
 * Join a shared collection
 */
export async function joinCollection(collectionId: string): Promise<UserCollectionMembership> {
  const id = crypto.randomUUID();
  const now = Date.now();

  const records = await cloudKitRestClient.savePrivate([{
    recordType: USER_MEMBERSHIP_RECORD_TYPE,
    fields: {
      CD_id: { value: id },
      CD_collectionId: { value: collectionId },
      CD_joinedAt: { value: now },
    },
  }]);

  return parseUserMembership(records[0]);
}

/**
 * Mark a shared devotional as completed
 */
export async function completeSharedDevotional(
  sharedDevotionalId: string,
  collectionId: string
): Promise<UserSharedDevotional> {
  const id = crypto.randomUUID();
  const now = Date.now();

  const records = await cloudKitRestClient.savePrivate([{
    recordType: USER_SHARED_DEVOTIONAL_RECORD_TYPE,
    fields: {
      CD_id: { value: id },
      CD_sharedDevotionalId: { value: sharedDevotionalId },
      CD_collectionId: { value: collectionId },
      CD_isCompleted: { value: 1 },
      CD_completedAt: { value: now },
      CD_joinedAt: { value: now },
    },
  }]);

  return parseUserSharedDevotional(records[0]);
}
