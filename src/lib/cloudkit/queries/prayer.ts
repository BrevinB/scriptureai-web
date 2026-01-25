/**
 * CloudKit queries for Prayer records
 * All prayer data is stored in PRIVATE database
 */

import { cloudKitRestClient, type CloudKitRecord, type CloudKitFieldValue } from '../rest-client';
import type {
  PrayerRequest,
  PrayerSession,
  PrayerCategory,
  PrayerStatus,
  RelatedScripture,
} from '@/types/models';

// Record type names in CloudKit (match iOS SwiftData schema)
const PRAYER_REQUEST_RECORD_TYPE = 'CD_PrayerRequestSD';
const PRAYER_SESSION_RECORD_TYPE = 'CD_PrayerSessionSD';

// ============================================
// Parsing Functions
// ============================================

/**
 * Parse a CloudKit record into a PrayerRequest object
 */
function parsePrayerRequest(
  record: CloudKitRecord,
  sessions: PrayerSession[] = []
): PrayerRequest {
  const fields = record.fields || {};

  // Parse related scriptures from JSON data if present
  let relatedScriptures: RelatedScripture[] = [];
  const scripturesData = fields.CD_relatedScripturesData?.value || fields.CD_relatedScriptures?.value;
  if (scripturesData && typeof scripturesData === 'string') {
    try {
      relatedScriptures = JSON.parse(atob(scripturesData));
    } catch {
      // Ignore parse errors
    }
  }

  // Map iOS category raw values to our lowercase types
  const categoryRaw = (fields.CD_category?.value as string) || 'Personal';
  const category = categoryRaw.toLowerCase() as PrayerCategory;

  // Status is stored as raw string
  const statusRaw = (fields.CD_status?.value as string) || 'Ongoing';
  const status = statusRaw as PrayerStatus;

  // Calculate prayer count and last prayed from sessions
  const prayerCount = sessions.length;
  const sortedSessions = [...sessions].sort(
    (a, b) => new Date(b.prayedAt).getTime() - new Date(a.prayedAt).getTime()
  );
  const lastPrayedAt = sortedSessions[0]?.prayedAt;

  return {
    id: (fields.CD_id?.value as string) || record.recordName,
    title: (fields.CD_title?.value as string) || 'Untitled Prayer',
    prayerDescription: (fields.CD_prayerDescription?.value as string) || '',
    category,
    status,
    createdAt: new Date((fields.CD_createdAt?.value as number) || Date.now()),
    answeredAt: fields.CD_answeredAt?.value
      ? new Date(fields.CD_answeredAt.value as number)
      : undefined,
    answeredTestimony: (fields.CD_answeredTestimony?.value as string) || '',
    isFavorite: (fields.CD_isFavorite?.value as number) === 1,
    reminderEnabled: (fields.CD_reminderEnabled?.value as number) === 1,
    relatedScriptures,
    prayerCount,
    lastPrayedAt,
    prayerSessions: sessions,
    updates: [], // PrayerUpdate not implemented in iOS yet
  };
}

/**
 * Parse a CloudKit record into a PrayerSession object
 */
function parsePrayerSession(record: CloudKitRecord): PrayerSession & { prayerRequestId?: string } {
  const fields = record.fields || {};

  return {
    id: (fields.CD_id?.value as string) || record.recordName,
    prayedAt: new Date((fields.CD_prayedAt?.value as number) || Date.now()),
    notes: (fields.CD_notes?.value as string) || '',
    prayerRequestId: fields.CD_prayerRequest?.value as string | undefined,
  };
}

// ============================================
// Fetch Functions
// ============================================

/**
 * Fetch all prayer requests with their sessions
 */
export async function fetchPrayerRequests(): Promise<PrayerRequest[]> {
  try {
    // Fetch all prayer requests
    const prayerRecords = await cloudKitRestClient.queryPrivate({
      recordType: PRAYER_REQUEST_RECORD_TYPE,
      sortBy: [{ fieldName: 'CD_createdAt', ascending: false }],
    });

    if (prayerRecords.length === 0) {
      return [];
    }

    // Fetch all sessions
    const sessionRecords = await cloudKitRestClient.queryPrivate({
      recordType: PRAYER_SESSION_RECORD_TYPE,
    }).catch(() => [] as CloudKitRecord[]);

    // Parse sessions
    const allSessions = sessionRecords.map(parsePrayerSession);

    // Group sessions by prayer request ID
    const sessionsByPrayer = new Map<string, PrayerSession[]>();

    for (const session of allSessions) {
      if (session.prayerRequestId) {
        const existing = sessionsByPrayer.get(session.prayerRequestId) || [];
        existing.push(session);
        sessionsByPrayer.set(session.prayerRequestId, existing);
      }
    }

    // Parse prayer requests with their related data
    return prayerRecords.map((record) => {
      const prayerId = (record.fields?.CD_id?.value as string) || record.recordName;
      const sessions = sessionsByPrayer.get(prayerId) || [];
      return parsePrayerRequest(record, sessions);
    });
  } catch (error) {
    console.warn('Failed to fetch prayer requests:',
      error instanceof Error ? error.message : 'Unknown error');
    return [];
  }
}

/**
 * Fetch a single prayer request by ID
 */
export async function fetchPrayerRequest(prayerId: string): Promise<PrayerRequest | null> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: PRAYER_REQUEST_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_id',
        comparator: 'EQUALS',
        fieldValue: { value: prayerId },
      }],
    });

    if (records.length === 0) {
      return null;
    }

    // Fetch sessions for this prayer
    const sessionRecords = await cloudKitRestClient.queryPrivate({
      recordType: PRAYER_SESSION_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_prayerRequest',
        comparator: 'EQUALS',
        fieldValue: { value: prayerId },
      }],
    }).catch(() => [] as CloudKitRecord[]);

    const sessions = sessionRecords.map(parsePrayerSession);

    return parsePrayerRequest(records[0], sessions);
  } catch (error) {
    console.error('Failed to fetch prayer request:', error);
    return null;
  }
}

// ============================================
// Create Functions
// ============================================

/**
 * Create a new prayer request
 */
export async function createPrayerRequest(
  prayer: Omit<PrayerRequest, 'id' | 'createdAt' | 'prayerCount' | 'lastPrayedAt' | 'prayerSessions' | 'updates'>
): Promise<PrayerRequest> {
  const id = crypto.randomUUID();
  const now = Date.now();
  const nowDate = new Date(now);

  // Map lowercase category back to iOS format (capitalized)
  const categoryCapitalized = prayer.category.charAt(0).toUpperCase() + prayer.category.slice(1);

  const fields: Record<string, CloudKitFieldValue> = {
    CD_id: { value: id },
    CD_title: { value: prayer.title },
    CD_prayerDescription: { value: prayer.prayerDescription },
    CD_category: { value: categoryCapitalized },
    CD_status: { value: prayer.status },
    CD_createdAt: { value: now },
    CD_answeredTestimony: { value: prayer.answeredTestimony || '' },
    CD_isFavorite: { value: prayer.isFavorite ? 1 : 0 },
    CD_reminderEnabled: { value: prayer.reminderEnabled ? 1 : 0 },
  };

  if (prayer.answeredAt) {
    fields.CD_answeredAt = { value: prayer.answeredAt.getTime() };
  }

  if (prayer.relatedScriptures.length > 0) {
    const scripturesJson = JSON.stringify(prayer.relatedScriptures);
    const scripturesBase64 = btoa(scripturesJson);
    fields.CD_relatedScripturesData = { value: scripturesBase64, type: 'BYTES' };
  }

  await cloudKitRestClient.savePrivate([{
    recordType: PRAYER_REQUEST_RECORD_TYPE,
    recordName: id,
    fields,
  }]);

  return {
    id,
    title: prayer.title,
    prayerDescription: prayer.prayerDescription,
    category: prayer.category,
    status: prayer.status,
    createdAt: nowDate,
    answeredAt: prayer.answeredAt,
    answeredTestimony: prayer.answeredTestimony || '',
    isFavorite: prayer.isFavorite,
    reminderEnabled: prayer.reminderEnabled,
    relatedScriptures: prayer.relatedScriptures,
    prayerCount: 0,
    lastPrayedAt: undefined,
    prayerSessions: [],
    updates: [],
  };
}

/**
 * Add a prayer session (record that user prayed)
 */
export async function addPrayerSession(
  prayerId: string,
  notes: string = ''
): Promise<PrayerSession> {
  const id = crypto.randomUUID();
  const now = Date.now();

  await cloudKitRestClient.savePrivate([{
    recordType: PRAYER_SESSION_RECORD_TYPE,
    recordName: id,
    fields: {
      CD_id: { value: id },
      CD_prayedAt: { value: now },
      CD_notes: { value: notes },
      CD_prayerRequest: { value: prayerId },
    },
  }]);

  return {
    id,
    prayedAt: new Date(now),
    notes,
  };
}

// ============================================
// Update Functions
// ============================================

/**
 * Update a prayer request
 */
export async function updatePrayerRequest(
  prayerId: string,
  updates: Partial<Pick<PrayerRequest, 'title' | 'prayerDescription' | 'category' | 'status' | 'isFavorite' | 'answeredAt' | 'answeredTestimony' | 'relatedScriptures'>>
): Promise<PrayerRequest | null> {
  // Fetch existing record
  const existingRecords = await cloudKitRestClient.queryPrivate({
    recordType: PRAYER_REQUEST_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: prayerId },
    }],
  });

  if (existingRecords.length === 0) {
    return null;
  }

  const existingRecord = existingRecords[0];
  const fields: Record<string, CloudKitFieldValue> = {
    ...existingRecord.fields,
  };

  if (updates.title !== undefined) {
    fields.CD_title = { value: updates.title };
  }
  if (updates.prayerDescription !== undefined) {
    fields.CD_prayerDescription = { value: updates.prayerDescription };
  }
  if (updates.category !== undefined) {
    const categoryCapitalized = updates.category.charAt(0).toUpperCase() + updates.category.slice(1);
    fields.CD_category = { value: categoryCapitalized };
  }
  if (updates.status !== undefined) {
    fields.CD_status = { value: updates.status };
  }
  if (updates.isFavorite !== undefined) {
    fields.CD_isFavorite = { value: updates.isFavorite ? 1 : 0 };
  }
  if (updates.answeredAt !== undefined) {
    fields.CD_answeredAt = { value: updates.answeredAt?.getTime() };
  }
  if (updates.answeredTestimony !== undefined) {
    fields.CD_answeredTestimony = { value: updates.answeredTestimony };
  }
  if (updates.relatedScriptures !== undefined) {
    if (updates.relatedScriptures.length > 0) {
      const scripturesJson = JSON.stringify(updates.relatedScriptures);
      const scripturesBase64 = btoa(scripturesJson);
      fields.CD_relatedScripturesData = { value: scripturesBase64, type: 'BYTES' };
    } else {
      // Clear scriptures if empty array
      fields.CD_relatedScripturesData = { value: '', type: 'BYTES' };
    }
  }

  await cloudKitRestClient.savePrivate([{
    recordType: PRAYER_REQUEST_RECORD_TYPE,
    recordName: existingRecord.recordName,
    recordChangeTag: existingRecord.recordChangeTag,
    fields,
  }]);

  // Fetch full prayer with sessions
  return fetchPrayerRequest(prayerId);
}

/**
 * Toggle favorite status for a prayer
 */
export async function togglePrayerFavorite(prayerId: string): Promise<PrayerRequest | null> {
  const prayer = await fetchPrayerRequest(prayerId);
  if (!prayer) return null;

  return updatePrayerRequest(prayerId, { isFavorite: !prayer.isFavorite });
}

/**
 * Mark a prayer as answered
 */
export async function markPrayerAnswered(
  prayerId: string,
  testimony: string = ''
): Promise<PrayerRequest | null> {
  return updatePrayerRequest(prayerId, {
    status: 'Answered',
    answeredAt: new Date(),
    answeredTestimony: testimony,
  });
}

// ============================================
// Delete Functions
// ============================================

/**
 * Delete a prayer request and all related sessions
 */
export async function deletePrayerRequest(prayerId: string): Promise<boolean> {
  try {
    // Find the prayer record
    const records = await cloudKitRestClient.queryPrivate({
      recordType: PRAYER_REQUEST_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_id',
        comparator: 'EQUALS',
        fieldValue: { value: prayerId },
      }],
    });

    if (records.length === 0) {
      return false;
    }

    // Delete the prayer request (cascade should handle sessions)
    await cloudKitRestClient.deletePrivate([records[0].recordName], PRAYER_REQUEST_RECORD_TYPE);
    return true;
  } catch (error) {
    console.error('Failed to delete prayer request:', error);
    return false;
  }
}
