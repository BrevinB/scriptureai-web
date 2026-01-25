/**
 * CloudKit queries for Study records (VerseStudy, WordStudy)
 * All study data is stored in PRIVATE database
 */

import { cloudKitRestClient, type CloudKitRecord, type CloudKitFieldValue } from '../rest-client';
import type { VerseStudy, WordStudy, OriginalWordData } from '@/types/models';

// Record type names in CloudKit (match iOS SwiftData schema)
const VERSE_STUDY_RECORD_TYPE = 'CD_VerseStudySD';
const WORD_STUDY_RECORD_TYPE = 'CD_WordStudySD';

// ============================================
// Parsing Functions
// ============================================

/**
 * Parse a CloudKit record into a VerseStudy object
 */
function parseVerseStudy(record: CloudKitRecord): VerseStudy {
  const fields = record.fields || {};

  // Parse word breakdown from JSON data
  let wordBreakdown: OriginalWordData[] = [];
  const breakdownData = fields.CD_wordBreakdownData?.value;
  if (breakdownData && typeof breakdownData === 'string') {
    try {
      wordBreakdown = JSON.parse(atob(breakdownData));
    } catch {
      // Ignore parse errors
    }
  }

  return {
    id: (fields.CD_id?.value as string) || record.recordName,
    reference: (fields.CD_reference?.value as string) || '',
    translation: (fields.CD_translation?.value as string) || 'ESV',
    verseText: (fields.CD_verseText?.value as string) || '',
    originalText: (fields.CD_originalText?.value as string) || '',
    transliteration: (fields.CD_transliteration?.value as string) || '',
    wordBreakdown,
    createdAt: new Date((fields.CD_createdAt?.value as number) || Date.now()),
    isFavorite: (fields.CD_isFavorite?.value as number) === 1,
  };
}

/**
 * Parse a CloudKit record into a WordStudy object
 */
function parseWordStudy(record: CloudKitRecord): WordStudy {
  const fields = record.fields || {};

  // Parse related verses from JSON data
  let relatedVerses: string[] = [];
  const versesData = fields.CD_relatedVersesData?.value;
  if (versesData && typeof versesData === 'string') {
    try {
      relatedVerses = JSON.parse(atob(versesData));
    } catch {
      // Ignore parse errors
    }
  }

  return {
    id: (fields.CD_id?.value as string) || record.recordName,
    searchTerm: (fields.CD_searchTerm?.value as string) || '',
    strongsNumber: (fields.CD_strongsNumber?.value as string) || '',
    originalWord: (fields.CD_originalWord?.value as string) || '',
    transliteration: (fields.CD_transliteration?.value as string) || '',
    definition: (fields.CD_definition?.value as string) || '',
    occurrences: (fields.CD_occurrences?.value as number) || 0,
    relatedVerses,
    createdAt: new Date((fields.CD_createdAt?.value as number) || Date.now()),
    isFavorite: (fields.CD_isFavorite?.value as number) === 1,
  };
}

// ============================================
// Verse Study Functions
// ============================================

/**
 * Fetch all verse studies
 */
export async function fetchVerseStudies(): Promise<VerseStudy[]> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: VERSE_STUDY_RECORD_TYPE,
      sortBy: [{ fieldName: 'CD_createdAt', ascending: false }],
    });

    return records.map(parseVerseStudy);
  } catch (error) {
    // Handle NOT_FOUND gracefully (no records yet)
    if (error instanceof Error && error.message === 'CLOUDKIT_NOT_FOUND') {
      return [];
    }
    console.warn('Failed to fetch verse studies:',
      error instanceof Error ? error.message : 'Unknown error');
    return [];
  }
}

/**
 * Fetch a single verse study by ID
 */
export async function fetchVerseStudy(studyId: string): Promise<VerseStudy | null> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: VERSE_STUDY_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_id',
        comparator: 'EQUALS',
        fieldValue: { value: studyId },
      }],
    });

    if (records.length === 0) {
      return null;
    }

    return parseVerseStudy(records[0]);
  } catch (error) {
    console.error('Failed to fetch verse study:', error);
    return null;
  }
}

/**
 * Create a new verse study
 */
export async function createVerseStudy(
  study: Omit<VerseStudy, 'id' | 'createdAt' | 'isFavorite'>
): Promise<VerseStudy> {
  const id = crypto.randomUUID();
  const now = Date.now();

  const fields: Record<string, CloudKitFieldValue> = {
    CD_id: { value: id },
    CD_reference: { value: study.reference },
    CD_translation: { value: study.translation },
    CD_verseText: { value: study.verseText },
    CD_originalText: { value: study.originalText },
    CD_transliteration: { value: study.transliteration },
    CD_createdAt: { value: now },
    CD_isFavorite: { value: 0 },
    CD_studyType: { value: 'verse' },
  };

  if (study.wordBreakdown.length > 0) {
    const breakdownJson = JSON.stringify(study.wordBreakdown);
    const breakdownBase64 = btoa(breakdownJson);
    fields.CD_wordBreakdownData = { value: breakdownBase64, type: 'BYTES' };
  }

  await cloudKitRestClient.savePrivate([{
    recordType: VERSE_STUDY_RECORD_TYPE,
    recordName: id,
    fields,
  }]);

  return {
    id,
    reference: study.reference,
    translation: study.translation,
    verseText: study.verseText,
    originalText: study.originalText,
    transliteration: study.transliteration,
    wordBreakdown: study.wordBreakdown,
    createdAt: new Date(now),
    isFavorite: false,
  };
}

/**
 * Toggle favorite status for a verse study
 */
export async function toggleVerseStudyFavorite(studyId: string): Promise<VerseStudy | null> {
  const study = await fetchVerseStudy(studyId);
  if (!study) return null;

  // Fetch existing record to get recordChangeTag
  const records = await cloudKitRestClient.queryPrivate({
    recordType: VERSE_STUDY_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: studyId },
    }],
  });

  if (records.length === 0) return null;

  const existingRecord = records[0];
  const newFavoriteValue = study.isFavorite ? 0 : 1;

  await cloudKitRestClient.savePrivate([{
    recordType: VERSE_STUDY_RECORD_TYPE,
    recordName: existingRecord.recordName,
    recordChangeTag: existingRecord.recordChangeTag,
    fields: {
      ...existingRecord.fields,
      CD_isFavorite: { value: newFavoriteValue },
    },
  }]);

  return { ...study, isFavorite: !study.isFavorite };
}

/**
 * Delete a verse study
 */
export async function deleteVerseStudy(studyId: string): Promise<boolean> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: VERSE_STUDY_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_id',
        comparator: 'EQUALS',
        fieldValue: { value: studyId },
      }],
    });

    if (records.length === 0) return false;

    await cloudKitRestClient.deletePrivate([records[0].recordName], VERSE_STUDY_RECORD_TYPE);
    return true;
  } catch (error) {
    console.error('Failed to delete verse study:', error);
    return false;
  }
}

// ============================================
// Word Study Functions
// ============================================

/**
 * Fetch all word studies
 */
export async function fetchWordStudies(): Promise<WordStudy[]> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: WORD_STUDY_RECORD_TYPE,
      sortBy: [{ fieldName: 'CD_createdAt', ascending: false }],
    });

    return records.map(parseWordStudy);
  } catch (error) {
    // Handle NOT_FOUND gracefully (no records yet)
    if (error instanceof Error && error.message === 'CLOUDKIT_NOT_FOUND') {
      return [];
    }
    console.warn('Failed to fetch word studies:',
      error instanceof Error ? error.message : 'Unknown error');
    return [];
  }
}

/**
 * Fetch a single word study by ID
 */
export async function fetchWordStudy(studyId: string): Promise<WordStudy | null> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: WORD_STUDY_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_id',
        comparator: 'EQUALS',
        fieldValue: { value: studyId },
      }],
    });

    if (records.length === 0) {
      return null;
    }

    return parseWordStudy(records[0]);
  } catch (error) {
    console.error('Failed to fetch word study:', error);
    return null;
  }
}

/**
 * Create a new word study
 */
export async function createWordStudy(
  study: Omit<WordStudy, 'id' | 'createdAt' | 'isFavorite'>
): Promise<WordStudy> {
  const id = crypto.randomUUID();
  const now = Date.now();

  const fields: Record<string, CloudKitFieldValue> = {
    CD_id: { value: id },
    CD_searchTerm: { value: study.searchTerm },
    CD_strongsNumber: { value: study.strongsNumber },
    CD_originalWord: { value: study.originalWord },
    CD_transliteration: { value: study.transliteration },
    CD_definition: { value: study.definition },
    CD_occurrences: { value: study.occurrences },
    CD_createdAt: { value: now },
    CD_isFavorite: { value: 0 },
  };

  if (study.relatedVerses.length > 0) {
    const versesJson = JSON.stringify(study.relatedVerses);
    const versesBase64 = btoa(versesJson);
    fields.CD_relatedVersesData = { value: versesBase64, type: 'BYTES' };
  }

  await cloudKitRestClient.savePrivate([{
    recordType: WORD_STUDY_RECORD_TYPE,
    recordName: id,
    fields,
  }]);

  return {
    id,
    searchTerm: study.searchTerm,
    strongsNumber: study.strongsNumber,
    originalWord: study.originalWord,
    transliteration: study.transliteration,
    definition: study.definition,
    occurrences: study.occurrences,
    relatedVerses: study.relatedVerses,
    createdAt: new Date(now),
    isFavorite: false,
  };
}

/**
 * Toggle favorite status for a word study
 */
export async function toggleWordStudyFavorite(studyId: string): Promise<WordStudy | null> {
  const study = await fetchWordStudy(studyId);
  if (!study) return null;

  // Fetch existing record to get recordChangeTag
  const records = await cloudKitRestClient.queryPrivate({
    recordType: WORD_STUDY_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: studyId },
    }],
  });

  if (records.length === 0) return null;

  const existingRecord = records[0];
  const newFavoriteValue = study.isFavorite ? 0 : 1;

  await cloudKitRestClient.savePrivate([{
    recordType: WORD_STUDY_RECORD_TYPE,
    recordName: existingRecord.recordName,
    recordChangeTag: existingRecord.recordChangeTag,
    fields: {
      ...existingRecord.fields,
      CD_isFavorite: { value: newFavoriteValue },
    },
  }]);

  return { ...study, isFavorite: !study.isFavorite };
}

/**
 * Delete a word study
 */
export async function deleteWordStudy(studyId: string): Promise<boolean> {
  try {
    const records = await cloudKitRestClient.queryPrivate({
      recordType: WORD_STUDY_RECORD_TYPE,
      filterBy: [{
        fieldName: 'CD_id',
        comparator: 'EQUALS',
        fieldValue: { value: studyId },
      }],
    });

    if (records.length === 0) return false;

    await cloudKitRestClient.deletePrivate([records[0].recordName], WORD_STUDY_RECORD_TYPE);
    return true;
  } catch (error) {
    console.error('Failed to delete word study:', error);
    return false;
  }
}
