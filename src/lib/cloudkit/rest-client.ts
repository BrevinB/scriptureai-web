/**
 * CloudKit REST API Client
 *
 * Uses CloudKit's REST API directly instead of CloudKit JS
 * This avoids the 421 errors we were getting with CloudKit JS
 */

const CLOUDKIT_CONFIG = {
  containerIdentifier: process.env.NEXT_PUBLIC_CLOUDKIT_CONTAINER || 'iCloud.co.brevinb.ScriptureAI',
  environment: process.env.NEXT_PUBLIC_CLOUDKIT_ENVIRONMENT || 'development',
  apiToken: process.env.NEXT_PUBLIC_CLOUDKIT_API_TOKEN || '',
};

const BASE_URL = `https://api.apple-cloudkit.com/database/1/${CLOUDKIT_CONFIG.containerIdentifier}/${CLOUDKIT_CONFIG.environment}`;

export interface CloudKitFieldValue {
  value: unknown;
  type?: 'STRING' | 'INT64' | 'DOUBLE' | 'TIMESTAMP' | 'BYTES' | 'REFERENCE' | 'LOCATION' | 'ASSET' | 'STRING_LIST' | 'INT64_LIST';
}

export interface CloudKitRecord {
  recordName: string;
  recordType: string;
  recordChangeTag?: string;
  fields: Record<string, CloudKitFieldValue>;
  created?: { timestamp: number };
  modified?: { timestamp: number };
}

export interface CloudKitQueryFilter {
  fieldName: string;
  comparator: 'EQUALS' | 'NOT_EQUALS' | 'GREATER_THAN' | 'LESS_THAN' | 'BEGINS_WITH' | 'IN';
  fieldValue: { value: unknown };
}

export interface CloudKitQuery {
  recordType: string;
  filterBy?: CloudKitQueryFilter[];
  sortBy?: Array<{ fieldName: string; ascending: boolean }>;
}

interface CloudKitResponse<T> {
  records?: T[];
  continuationMarker?: string;
}

class CloudKitRestClient {
  private webAuthToken: string | null = null;

  /**
   * Set the web auth token (from Apple Sign In)
   */
  setWebAuthToken(token: string) {
    this.webAuthToken = token;
    if (typeof window !== 'undefined') {
      localStorage.setItem('ckWebAuthToken', token);
    }
  }

  /**
   * Get stored web auth token
   */
  getWebAuthToken(): string | null {
    if (this.webAuthToken) return this.webAuthToken;
    if (typeof window !== 'undefined') {
      this.webAuthToken = localStorage.getItem('ckWebAuthToken');
    }
    return this.webAuthToken;
  }

  /**
   * Clear auth token (sign out)
   */
  clearWebAuthToken() {
    this.webAuthToken = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('ckWebAuthToken');
    }
  }

  /**
   * Check if authenticated
   */
  isAuthenticated(): boolean {
    return !!this.getWebAuthToken();
  }

  /**
   * Make authenticated request to CloudKit REST API
   */
  private async request<T>(
    database: 'private' | 'public',
    endpoint: string,
    method: 'GET' | 'POST' = 'POST',
    body?: unknown
  ): Promise<T> {
    const token = this.getWebAuthToken();

    const url = new URL(`${BASE_URL}/${database}/${endpoint}`);
    url.searchParams.set('ckAPIToken', CLOUDKIT_CONFIG.apiToken);
    if (token) {
      url.searchParams.set('ckWebAuthToken', token);
    }

    const response = await fetch(url.toString(), {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));

      // Handle authentication required - CloudKit needs OAuth
      if (error.serverErrorCode === 'AUTHENTICATION_REQUIRED' && error.redirectURL) {
        // Store the redirect URL and throw a special error
        const authError = new Error('CLOUDKIT_AUTH_REQUIRED');
        (authError as Error & { redirectURL: string }).redirectURL = error.redirectURL;
        throw authError;
      }

      // NOT_FOUND is expected when record types haven't been created yet (no data saved)
      // Don't log it as an error, just throw so callers can handle gracefully
      if (error.serverErrorCode === 'NOT_FOUND') {
        const notFoundError = new Error('CLOUDKIT_NOT_FOUND');
        (notFoundError as Error & { serverErrorCode: string }).serverErrorCode = 'NOT_FOUND';
        throw notFoundError;
      }

      console.error('CloudKit API error:', error);
      throw new Error(error.reason || `CloudKit API error: ${response.status}`);
    }

    return response.json();
  }

  /**
   * Start CloudKit OAuth flow - redirects the current window
   */
  startOAuthFlow(redirectURL: string): void {
    // Store current path to return to after auth
    if (typeof window !== 'undefined') {
      localStorage.setItem('cloudkit_return_path', window.location.pathname);
    }

    // Ensure the redirect_uri in Apple's OAuth URL points to our callback page
    // The redirectURL from CloudKit may have redirect_uri set to just the base domain
    // We need to ensure it includes the /auth/cloudkit-callback path
    let finalRedirectURL = redirectURL;

    try {
      const url = new URL(redirectURL);
      const currentRedirectUri = url.searchParams.get('redirect_uri');

      if (currentRedirectUri) {
        const redirectUri = new URL(currentRedirectUri);

        // If redirect_uri doesn't include our callback path, add it
        if (!redirectUri.pathname.includes('/auth/cloudkit-callback')) {
          redirectUri.pathname = '/auth/cloudkit-callback';
          url.searchParams.set('redirect_uri', redirectUri.toString());
          finalRedirectURL = url.toString();
          console.log('CloudKit: Updated redirect_uri to include callback path:', redirectUri.toString());
        }
      }
    } catch (e) {
      // If URL parsing fails, use the original URL
      console.warn('CloudKit: Could not parse redirect URL, using original:', e);
    }

    // Redirect to CloudKit OAuth (not popup - avoids context issues)
    window.location.href = finalRedirectURL;
  }

  /**
   * Query records from private database
   */
  async queryPrivate(query: CloudKitQuery): Promise<CloudKitRecord[]> {
    const response = await this.request<CloudKitResponse<CloudKitRecord>>(
      'private',
      'records/query',
      'POST',
      { query }
    );
    return response.records || [];
  }

  /**
   * Query records from public database
   */
  async queryPublic(query: CloudKitQuery): Promise<CloudKitRecord[]> {
    const response = await this.request<CloudKitResponse<CloudKitRecord>>(
      'public',
      'records/query',
      'POST',
      { query }
    );
    return response.records || [];
  }

  /**
   * Save records to private database
   */
  async savePrivate(records: Partial<CloudKitRecord>[]): Promise<CloudKitRecord[]> {
    const operations = records.map(record => {
      // Only use 'update' if we have recordChangeTag (indicates existing record)
      // Use 'create' for new records, even if recordName is provided
      const isUpdate = !!record.recordChangeTag;
      // Build record object, only including defined values
      const recordObj: Record<string, unknown> = {
        recordType: record.recordType,
        fields: record.fields,
      };
      if (record.recordName) {
        recordObj.recordName = record.recordName;
      }
      if (record.recordChangeTag) {
        recordObj.recordChangeTag = record.recordChangeTag;
      }
      return {
        operationType: isUpdate ? 'update' : 'create',
        record: recordObj,
      };
    });


    const response = await this.request<CloudKitResponse<CloudKitRecord>>(
      'private',
      'records/modify',
      'POST',
      { operations }
    );

    // Check for errors in the response
    const savedRecords = response.records || [];
    for (let i = 0; i < savedRecords.length; i++) {
      const savedRecord = savedRecords[i];
      if ((savedRecord as unknown as { serverErrorCode?: string }).serverErrorCode) {
        const errorRecord = savedRecord as unknown as { serverErrorCode: string; reason: string; recordName?: string };
        console.error('CloudKit save error:', errorRecord.serverErrorCode, errorRecord.reason);
        throw new Error(`CloudKit save failed: ${errorRecord.reason}`);
      }
    }

    return savedRecords;
  }

  /**
   * Delete records from private database
   */
  async deletePrivate(recordNames: string[], recordType: string): Promise<void> {
    const operations = recordNames.map(recordName => ({
      operationType: 'delete',
      record: { recordName, recordType },
    }));

    await this.request(
      'private',
      'records/modify',
      'POST',
      { operations }
    );
  }

  /**
   * Fetch records by name from private database
   */
  async fetchPrivate(recordNames: string[]): Promise<CloudKitRecord[]> {
    const records = recordNames.map(recordName => ({ recordName }));
    const response = await this.request<CloudKitResponse<CloudKitRecord>>(
      'private',
      'records/lookup',
      'POST',
      { records }
    );
    return response.records || [];
  }

  /**
   * Get current user record
   */
  async getCurrentUser(): Promise<{ userRecordName: string } | null> {
    try {
      console.log('CloudKit: Fetching current user...');
      console.log('CloudKit: Auth token present:', !!this.getWebAuthToken());
      // CloudKit REST API uses 'users/current ' endpoint
      const response = await this.request<{ userRecordName: string }>(
        'private',
        'users/current',
        'GET'
      );
      console.log('CloudKit: getCurrentUser response:', response);
      return response;
    } catch (error) {
      console.error('CloudKit: getCurrentUser error:', error);
      return null;
    }
  }
}

export const cloudKitRestClient = new CloudKitRestClient();
