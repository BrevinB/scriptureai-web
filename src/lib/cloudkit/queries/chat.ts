/**
 * CloudKit queries for Chat and ChatMessage records
 * Field names match iOS SwiftData schema exactly
 * Now using REST client instead of CloudKit JS
 */

import { cloudKitRestClient, type CloudKitRecord } from '../rest-client';
import type { Chat, ChatMessage, ChatPreview, ChatCategory, Citation, ResponseMode } from '@/types/models';

// Record type names in CloudKit (match SwiftData model names)
const CHAT_RECORD_TYPE = 'CD_ChatSD';
const MESSAGE_RECORD_TYPE = 'CD_ChatMessageSD';

/**
 * Extract a readable preview from message content
 * Handles both JSON (structured responses) and plain text
 */
function extractPreviewText(content: string, maxLength: number = 100): string {
  const trimmed = content.trim();

  // Check if it looks like JSON (even if truncated/incomplete)
  if (trimmed.startsWith('{')) {
    // Try to parse as complete JSON first
    try {
      const parsed = JSON.parse(trimmed);
      return extractFromParsedJSON(parsed, maxLength);
    } catch {
      // JSON is incomplete/truncated, try to extract values using regex
    }

    // Extract common field values using regex patterns
    // Look for "answer": "..." or "summary": "..." etc.
    const patterns = [
      /"answer"\s*:\s*"([^"]+)"/,
      /"summary"\s*:\s*"([^"]+)"/,
      /"overview"\s*:\s*"([^"]+)"/,
      /"tldr"\s*:\s*"([^"]+)"/,
    ];

    for (const pattern of patterns) {
      const match = trimmed.match(pattern);
      if (match && match[1]) {
        return truncateText(match[1], maxLength);
      }
    }

    // If we can't extract anything meaningful, remove the JSON structure
    // and return whatever text content we can find
    const textContent = trimmed
      .replace(/[{}":\[\],]/g, ' ')  // Remove JSON punctuation
      .replace(/\s+/g, ' ')          // Collapse whitespace
      .replace(/^\s*(mode|answer|summary|overview|verse|ref|text|takeaway|insights|application)\s*/gi, '') // Remove field names
      .trim();

    if (textContent.length > 10) {
      return truncateText(textContent, maxLength);
    }
  }

  // Plain text - just truncate
  return truncateText(trimmed, maxLength);
}

/**
 * Extract preview text from parsed JSON object
 */
function extractFromParsedJSON(parsed: Record<string, unknown>, maxLength: number): string {
  // Quick mode - use answer
  if (typeof parsed.answer === 'string') {
    return truncateText(parsed.answer, maxLength);
  }

  // Balanced mode - use summary
  if (typeof parsed.summary === 'string') {
    return truncateText(parsed.summary, maxLength);
  }

  // Deep mode - use overview
  if (typeof parsed.overview === 'string') {
    return truncateText(parsed.overview, maxLength);
  }

  // Fallback to any text field we can find
  if (typeof parsed.tldr === 'string') {
    return truncateText(parsed.tldr, maxLength);
  }

  // Last resort - stringify and clean
  return truncateText(JSON.stringify(parsed).replace(/[{}":\[\]]/g, ' ').trim(), maxLength);
}

/**
 * Truncate text to max length, ending at word boundary
 */
function truncateText(text: string, maxLength: number): string {
  if (text.length <= maxLength) return text;

  // Find last space before maxLength
  const truncated = text.slice(0, maxLength);
  const lastSpace = truncated.lastIndexOf(' ');

  if (lastSpace > maxLength * 0.7) {
    return truncated.slice(0, lastSpace) + '...';
  }

  return truncated + '...';
}

/**
 * Parse a CloudKit record into a Chat object
 */
function parseChat(record: CloudKitRecord): Chat {
  // Parse preview from base64-encoded JSON data if present
  let preview: ChatPreview | undefined;
  const previewData = record.fields.CD_previewData?.value;
  if (previewData && typeof previewData === 'string') {
    try {
      preview = JSON.parse(atob(previewData));

      // Clean up legacy JSON previews - if the preview text looks like JSON, extract readable text
      if (preview?.lastMessagePreview) {
        const previewText = preview.lastMessagePreview.trim();
        if (previewText.startsWith('{') || previewText.startsWith('{"')) {
          preview.lastMessagePreview = extractPreviewText(previewText, 120);
        }
      }
    } catch {
      // Ignore parse errors
    }
  }

  // Parse devotionalId if present
  let devotionalId: string | undefined;
  const devotionalIdValue = record.fields.CD_devotionalId?.value;
  if (devotionalIdValue && typeof devotionalIdValue === 'string') {
    devotionalId = devotionalIdValue;
  }

  return {
    id: (record.fields.CD_id?.value as string) || record.recordName,
    title: (record.fields.CD_title?.value as string) || 'Untitled Chat',
    createdAt: new Date((record.fields.CD_createdAt?.value as number) || Date.now()),
    updatedAt: new Date((record.fields.CD_updatedAt?.value as number) || Date.now()),
    category: ((record.fields.CD_categoryRaw?.value as string) || 'general') as ChatCategory,
    preview,
    isPinned: (record.fields.CD_isPinned?.value as boolean) || false,
    devotionalId,
  };
}

/**
 * Parse a CloudKit record into a ChatMessage object
 */
function parseChatMessage(record: CloudKitRecord): ChatMessage {
  // Parse citations from base64-encoded JSON data if present
  let citations: Citation[] = [];
  const citationsData = record.fields.CD_citationsData?.value;
  if (citationsData && typeof citationsData === 'string') {
    try {
      citations = JSON.parse(atob(citationsData));
    } catch {
      // Ignore parse errors
    }
  }

  return {
    id: (record.fields.CD_id?.value as string) || record.recordName,
    role: ((record.fields.CD_role?.value as string) || 'assistant') as 'user' | 'assistant' | 'system',
    content: (record.fields.CD_content?.value as string) || '',
    citations,
    createdAt: new Date((record.fields.CD_createdAt?.value as number) || Date.now()),
    intendedResponseMode: (record.fields.CD_intendedResponseModeRaw?.value as ResponseMode) || undefined,
  };
}

/**
 * Fetch all chats for the current user
 */
export async function fetchChats(): Promise<Chat[]> {
  const records = await cloudKitRestClient.queryPrivate({
    recordType: CHAT_RECORD_TYPE,
    sortBy: [{ fieldName: 'CD_updatedAt', ascending: false }],
  });
  return records.map(parseChat);
}

/**
 * Fetch a single chat by ID
 */
export async function fetchChat(chatId: string): Promise<Chat | null> {
  const records = await cloudKitRestClient.queryPrivate({
    recordType: CHAT_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: chatId },
    }],
  });

  if (records.length === 0) {
    return null;
  }

  return parseChat(records[0]);
}

/**
 * Fetch messages for a chat
 *
 * CloudKit REST API doesn't support filtering by reference fields directly,
 * so we fetch all messages and filter client-side by the chat reference.
 */
export async function fetchMessages(chatId: string): Promise<ChatMessage[]> {
  // First, find the chat record to get its reference
  const chatRecords = await cloudKitRestClient.queryPrivate({
    recordType: CHAT_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: chatId },
    }],
  });

  if (chatRecords.length === 0) {
    console.log('fetchMessages: Chat not found for ID:', chatId);
    return [];
  }

  const chatRecordName = chatRecords[0].recordName;
  console.log('fetchMessages: Found chat record:', chatRecordName);

  // Fetch all messages and filter by chat reference client-side
  // CloudKit REST API doesn't support REFERENCE type filters the same way
  const allMessages = await cloudKitRestClient.queryPrivate({
    recordType: MESSAGE_RECORD_TYPE,
    sortBy: [{ fieldName: 'CD_createdAt', ascending: true }],
  });

  console.log('fetchMessages: Total messages in DB:', allMessages.length);

  // Filter messages that belong to this chat
  const messageRecords = allMessages.filter(record => {
    const chatRef = record.fields.CD_chat?.value;
    // Reference can be stored as object with recordName or as string
    const refRecordName = typeof chatRef === 'object' && chatRef !== null
      ? (chatRef as { recordName?: string }).recordName
      : chatRef;
    return refRecordName === chatRecordName;
  });

  console.log('fetchMessages: Filtered to', messageRecords.length, 'messages for this chat');

  return messageRecords.map(parseChatMessage);
}

/**
 * Create a new chat
 */
export async function createChat(title: string, category: ChatCategory = 'general'): Promise<Chat> {
  const id = crypto.randomUUID();
  const now = Date.now();

  const records = await cloudKitRestClient.savePrivate([{
    recordType: CHAT_RECORD_TYPE,
    fields: {
      CD_id: { value: id },
      CD_title: { value: title },
      CD_createdAt: { value: now },
      CD_updatedAt: { value: now },
      CD_categoryRaw: { value: category },
      CD_isPinned: { value: 0 },
    },
  }]);

  return parseChat(records[0]);
}

/**
 * Update a chat
 */
export async function updateChat(
  chatId: string,
  updates: Partial<Pick<Chat, 'title' | 'category' | 'isPinned' | 'preview'>>
): Promise<Chat | null> {
  // First fetch the existing record
  const existingRecords = await cloudKitRestClient.queryPrivate({
    recordType: CHAT_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: chatId },
    }],
  });

  if (existingRecords.length === 0) {
    return null;
  }

  const existingRecord = existingRecords[0];
  // Only send fields we're actually updating (plus updatedAt)
  const fields: Record<string, { value: unknown; type?: string }> = {
    CD_updatedAt: { value: Date.now(), type: 'TIMESTAMP' },
  };

  if (updates.title !== undefined) {
    fields.CD_title = { value: updates.title };
  }
  if (updates.category !== undefined) {
    fields.CD_categoryRaw = { value: updates.category };
  }
  if (updates.isPinned !== undefined) {
    fields.CD_isPinned = { value: updates.isPinned ? 1 : 0, type: 'INT64' };
  }
  if (updates.preview !== undefined) {
    fields.CD_previewData = { value: btoa(JSON.stringify(updates.preview)), type: 'BYTES' };
  }

  const savedRecords = await cloudKitRestClient.savePrivate([{
    recordType: CHAT_RECORD_TYPE,
    recordName: existingRecord.recordName,
    recordChangeTag: existingRecord.recordChangeTag,
    fields,
  }]);

  return parseChat(savedRecords[0]);
}

/**
 * Delete a chat and its messages
 */
export async function deleteChat(chatId: string): Promise<boolean> {
  // First fetch the chat record
  const chatRecords = await cloudKitRestClient.queryPrivate({
    recordType: CHAT_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: chatId },
    }],
  });

  if (chatRecords.length === 0) {
    return false;
  }

  const chatRecordName = chatRecords[0].recordName;

  // Fetch all messages and filter by chat reference client-side
  const allMessages = await cloudKitRestClient.queryPrivate({
    recordType: MESSAGE_RECORD_TYPE,
  });

  const messageRecords = allMessages.filter(record => {
    const chatRef = record.fields.CD_chat?.value;
    const refRecordName = typeof chatRef === 'object' && chatRef !== null
      ? (chatRef as { recordName?: string }).recordName
      : chatRef;
    return refRecordName === chatRecordName;
  });

  // Delete messages first
  if (messageRecords.length > 0) {
    await cloudKitRestClient.deletePrivate(
      messageRecords.map(r => r.recordName),
      MESSAGE_RECORD_TYPE
    );
  }

  // Delete the chat
  await cloudKitRestClient.deletePrivate([chatRecordName], CHAT_RECORD_TYPE);
  return true;
}

/**
 * Add a message to a chat
 */
export async function addMessage(
  chatId: string,
  message: {
    role: 'user' | 'assistant' | 'system';
    content: string;
    citations?: Citation[];
    intendedResponseMode?: ResponseMode;
  }
): Promise<ChatMessage | null> {
  // First fetch the chat record to get its reference
  const chatRecords = await cloudKitRestClient.queryPrivate({
    recordType: CHAT_RECORD_TYPE,
    filterBy: [{
      fieldName: 'CD_id',
      comparator: 'EQUALS',
      fieldValue: { value: chatId },
    }],
  });

  if (chatRecords.length === 0) {
    return null;
  }

  const chatRecord = chatRecords[0];
  const id = crypto.randomUUID();
  const now = Date.now();

  // Create the message record
  // Try without explicit types - let CloudKit infer from schema
  const messageFields: Record<string, { value: unknown; type?: string }> = {
    CD_id: { value: id },
    CD_role: { value: message.role },
    CD_content: { value: message.content },
    CD_createdAt: { value: now },
    // Try reference as just the recordName string
    CD_chat: { value: chatRecord.recordName },
  };

  if (message.citations && message.citations.length > 0) {
    // BYTES must be base64 encoded
    messageFields.CD_citationsData = { value: btoa(JSON.stringify(message.citations)), type: 'BYTES' };
  }

  if (message.intendedResponseMode) {
    messageFields.CD_intendedResponseModeRaw = { value: message.intendedResponseMode };
  }

  // Update preview with last message (extract readable text from JSON if needed)
  const preview: ChatPreview = {
    lastMessagePreview: extractPreviewText(message.content, 120),
  };

  // Extract scripture reference from citations if available
  if (message.citations && message.citations.length > 0) {
    preview.scriptureReference = message.citations[0].source;
  }

  // Also try to extract key point from structured responses
  try {
    const parsed = JSON.parse(message.content.trim());
    if (parsed.takeaway) {
      preview.keyPoint = parsed.takeaway;
    } else if (parsed.application) {
      preview.keyPoint = parsed.application;
    }
  } catch {
    // Not JSON, no key point to extract
  }

  // Update chat's preview (no explicit types - let CloudKit infer)
  const chatFields: Record<string, { value: unknown }> = {
    CD_updatedAt: { value: now },
    CD_previewData: { value: btoa(JSON.stringify(preview)) },
  };

  // Save both message and chat update
  const savedRecords = await cloudKitRestClient.savePrivate([
    {
      recordType: MESSAGE_RECORD_TYPE,
      fields: messageFields,
    },
    {
      recordType: CHAT_RECORD_TYPE,
      recordName: chatRecord.recordName,
      recordChangeTag: chatRecord.recordChangeTag,
      fields: chatFields,
    },
  ]);

  // Find and return the message record
  const savedMessage = savedRecords.find(r => r.recordType === MESSAGE_RECORD_TYPE);
  if (!savedMessage) {
    return null;
  }

  const parsed = parseChatMessage(savedMessage);
  console.log('addMessage: Returning parsed message:', parsed.id, parsed.role);
  return parsed;
}

/**
 * Toggle pin status for a chat
 */
export async function toggleChatPin(chatId: string): Promise<Chat | null> {
  const chat = await fetchChat(chatId);
  if (!chat) return null;

  return updateChat(chatId, { isPinned: !chat.isPinned });
}

/**
 * Update chat category
 */
export async function updateChatCategory(chatId: string, category: ChatCategory): Promise<Chat | null> {
  return updateChat(chatId, { category });
}
