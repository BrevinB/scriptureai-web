/**
 * CloudKit queries for GlobalVerseOfTheDay records
 * Fetches from PUBLIC database (shared across all users)
 */

import { cloudKitRestClient, type CloudKitRecord } from '../rest-client';
import type { GlobalVerseOfTheDay } from '@/types/models';

// Record type name in CloudKit (matches iOS schema)
const VERSE_RECORD_TYPE = 'GlobalVerseOfTheDay';

/**
 * Get today's date key in yyyy-MM-dd format
 */
function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parse a CloudKit record into a GlobalVerseOfTheDay object
 */
function parseVerseOfTheDay(record: CloudKitRecord): GlobalVerseOfTheDay {
  return {
    reference: (record.fields.reference?.value as string) || 'John 3:16',
    text: (record.fields.text?.value as string) || '',
    dateKey: (record.fields.dateKey?.value as string) || getTodayDateKey(),
    generatedAt: new Date((record.fields.generatedAt?.value as number) || Date.now()),
  };
}

/**
 * Fetch today's verse of the day from the public database
 *
 * Note: This requires the GlobalVerseOfTheDay record type to exist in CloudKit
 * with queryable fields (dateKey, reference, text). If not set up, returns null
 * and the UI will show a fallback verse.
 */
export async function fetchVerseOfTheDay(): Promise<GlobalVerseOfTheDay | null> {
  const dateKey = getTodayDateKey();

  try {
    // First try to get today's verse
    const records = await cloudKitRestClient.queryPublic({
      recordType: VERSE_RECORD_TYPE,
      filterBy: [{
        fieldName: 'dateKey',
        comparator: 'EQUALS',
        fieldValue: { value: dateKey },
      }],
    });

    if (records.length > 0) {
      console.log('Found verse of the day for', dateKey);
      return parseVerseOfTheDay(records[0]);
    }

    // If no verse for today, try to get the most recent one
    console.log('No verse for today, fetching most recent...');
    const allRecords = await cloudKitRestClient.queryPublic({
      recordType: VERSE_RECORD_TYPE,
      sortBy: [{ fieldName: 'dateKey', ascending: false }],
    });

    if (allRecords.length > 0) {
      return parseVerseOfTheDay(allRecords[0]);
    }

    console.log('No verses found in CloudKit public database');
    return null;
  } catch (error) {
    // CloudKit public database might not have this record type set up yet
    // or fields might not be indexed for querying
    // This is expected if the verse of the day hasn't been configured in CloudKit
    console.warn('Verse of the day not available from CloudKit:',
      error instanceof Error ? error.message : 'Unknown error');
    return null;
  }
}

/**
 * Fetch verse of the day for a specific date
 */
export async function fetchVerseForDate(dateKey: string): Promise<GlobalVerseOfTheDay | null> {
  try {
    const records = await cloudKitRestClient.queryPublic({
      recordType: VERSE_RECORD_TYPE,
      filterBy: [{
        fieldName: 'dateKey',
        comparator: 'EQUALS',
        fieldValue: { value: dateKey },
      }],
    });

    if (records.length > 0) {
      return parseVerseOfTheDay(records[0]);
    }

    return null;
  } catch (error) {
    console.error('Failed to fetch verse for date:', error);
    return null;
  }
}
