/**
 * CloudKit JS Client Configuration
 *
 * This module initializes and configures the CloudKit JS library for web access
 * to the same CloudKit container used by the iOS app.
 *
 * Prerequisites:
 * 1. Create a Service ID in Apple Developer for Sign in with Apple
 * 2. Generate a CloudKit API Token for web access
 * 3. Configure redirect URIs for auth callback
 */

// Note: tsl-apple-cloudkit is a TypeScript wrapper for Apple's CloudKit JS
// You may need to load the CloudKit JS script separately in your HTML
// or use the npm package if available

const CLOUDKIT_CONFIG = {
  containerIdentifier: process.env.NEXT_PUBLIC_CLOUDKIT_CONTAINER || 'iCloud.co.brevinb.ScriptureAI',
  environment: (process.env.NEXT_PUBLIC_CLOUDKIT_ENVIRONMENT || 'development') as 'production' | 'development',
  apiToken: process.env.NEXT_PUBLIC_CLOUDKIT_API_TOKEN || '',
  redirectURL: process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000',
};

interface CloudKitUser {
  userRecordName: string;
  isDiscoverable: boolean;
}

interface CloudKitAuth {
  isLoggedIn: boolean;
  user?: CloudKitUser;
}

interface CloudKitRecord {
  recordName: string;
  recordType: string;
  recordChangeTag?: string;
  fields: Record<string, { value: unknown }>;
  created?: { timestamp: number };
  modified?: { timestamp: number };
}

interface CloudKitQuery {
  recordType: string;
  filterBy?: Array<{
    fieldName: string;
    comparator: string;
    fieldValue: { value: unknown };
  }>;
  sortDescriptors?: Array<{
    fieldName: string;
    ascending: boolean;
  }>;
}

interface CloudKitQueryResponse {
  records: CloudKitRecord[];
  continuationMarker?: string;
}

interface CloudKitDatabase {
  performQuery(query: CloudKitQuery): Promise<CloudKitQueryResponse>;
  saveRecords(records: Partial<CloudKitRecord>[]): Promise<{ records: CloudKitRecord[] }>;
  deleteRecords(recordNames: string[]): Promise<void>;
  fetchRecords(recordNames: string[]): Promise<{ records: CloudKitRecord[] }>;
}

interface CloudKitAuthOptions {
  buttonId?: string;
  signInButtonId?: string;
  signOutButtonId?: string;
}

interface CloudKitContainer {
  containerIdentifier: string;
  privateCloudDatabase: CloudKitDatabase;
  publicCloudDatabase: CloudKitDatabase;
  setUpAuth(options?: CloudKitAuthOptions): Promise<CloudKitAuth>;
  whenUserSignsIn(): Promise<CloudKitAuth>;
  signOut(): Promise<void>;
  fetchCurrentUserIdentity(): Promise<CloudKitUser | null>;
}

// Global CloudKit reference (loaded from script or npm)
declare global {
  interface Window {
    CloudKit?: {
      configure(config: {
        containers: Array<{
          containerIdentifier: string;
          environment: 'production' | 'development';
          apiTokenAuth: {
            apiToken: string;
            persist: boolean;
            redirectURL?: string;
          };
        }>;
      }): Promise<void>;
      getDefaultContainer(): CloudKitContainer;
    };
  }
}

class CloudKitClient {
  private container: CloudKitContainer | null = null;
  private privateDB: CloudKitDatabase | null = null;
  private publicDB: CloudKitDatabase | null = null;
  private isConfigured = false;

  /**
   * Load CloudKit JS script if not already loaded
   */
  private async loadCloudKitScript(): Promise<void> {
    if (typeof window === 'undefined') {
      throw new Error('CloudKit JS can only be used in browser environment');
    }

    if (window.CloudKit) {
      return; // Already loaded
    }

    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.apple-cloudkit.com/ck/2/cloudkit.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load CloudKit JS'));
      document.head.appendChild(script);
    });
  }

  /**
   * Configure CloudKit with API token
   */
  async configure(): Promise<CloudKitContainer> {
    if (this.container && this.isConfigured) {
      return this.container;
    }

    await this.loadCloudKitScript();

    if (!window.CloudKit) {
      throw new Error('CloudKit JS not available');
    }

    if (!CLOUDKIT_CONFIG.apiToken) {
      throw new Error('CloudKit API token not configured. Set NEXT_PUBLIC_CLOUDKIT_API_TOKEN');
    }

    console.log('Configuring CloudKit with:', {
      containerIdentifier: CLOUDKIT_CONFIG.containerIdentifier,
      environment: CLOUDKIT_CONFIG.environment,
      apiToken: CLOUDKIT_CONFIG.apiToken ? '***configured***' : 'missing',
      redirectURL: CLOUDKIT_CONFIG.redirectURL,
    });

    try {
      await window.CloudKit.configure({
        containers: [{
          containerIdentifier: CLOUDKIT_CONFIG.containerIdentifier,
          environment: CLOUDKIT_CONFIG.environment,
          apiTokenAuth: {
            apiToken: CLOUDKIT_CONFIG.apiToken,
            persist: true,
            redirectURL: CLOUDKIT_CONFIG.redirectURL,
          },
        }],
      });
    } catch (configError) {
      console.error('CloudKit configure error:', configError);
      throw configError;
    }

    this.container = window.CloudKit.getDefaultContainer();
    this.privateDB = this.container.privateCloudDatabase;
    this.publicDB = this.container.publicCloudDatabase;
    this.isConfigured = true;

    console.log('CloudKit configured successfully');
    return this.container;
  }

  /**
   * Initiate Apple Sign In flow
   */
  async signIn(): Promise<CloudKitAuth> {
    const container = await this.configure();
    console.log('Starting sign in flow...');

    try {
      const result = await container.setUpAuth();
      console.log('setUpAuth result:', result);
      return result || { isLoggedIn: false };
    } catch (error) {
      console.error('setUpAuth error:', error);
      throw error;
    }
  }

  /**
   * Set up auth with CloudKit's built-in button
   */
  async setupAuthWithButton(signInButtonId: string, signOutButtonId?: string): Promise<CloudKitAuth> {
    const container = await this.configure();
    console.log('Setting up auth with button:', signInButtonId);

    try {
      const result = await container.setUpAuth({
        signInButtonId,
        signOutButtonId,
      });
      console.log('setUpAuth with button result:', result);
      return result || { isLoggedIn: false };
    } catch (error) {
      console.error('setUpAuth with button error:', error);
      throw error;
    }
  }

  /**
   * Wait for user to complete sign in
   */
  async whenUserSignsIn(): Promise<CloudKitAuth> {
    const container = await this.configure();
    return container.whenUserSignsIn();
  }

  /**
   * Sign out current user
   */
  async signOut(): Promise<void> {
    const container = await this.configure();
    await container.signOut();
  }

  /**
   * Check if user is authenticated
   */
  async isAuthenticated(): Promise<boolean> {
    try {
      const container = await this.configure();
      const user = await container.fetchCurrentUserIdentity();
      return user !== null;
    } catch {
      return false;
    }
  }

  /**
   * Get current user identity
   */
  async getCurrentUser(): Promise<CloudKitUser | null> {
    try {
      const container = await this.configure();
      return await container.fetchCurrentUserIdentity();
    } catch {
      return null;
    }
  }

  /**
   * Get private database (user-specific data)
   */
  getPrivateDatabase(): CloudKitDatabase {
    if (!this.privateDB) {
      throw new Error('CloudKit not configured. Call configure() first.');
    }
    return this.privateDB;
  }

  /**
   * Get public database (shared data like Verse of the Day)
   */
  getPublicDatabase(): CloudKitDatabase {
    if (!this.publicDB) {
      throw new Error('CloudKit not configured. Call configure() first.');
    }
    return this.publicDB;
  }

  /**
   * Get container identifier
   */
  getContainerIdentifier(): string {
    return CLOUDKIT_CONFIG.containerIdentifier;
  }

  /**
   * Get environment
   */
  getEnvironment(): string {
    return CLOUDKIT_CONFIG.environment;
  }
}

// Singleton instance
export const cloudKitClient = new CloudKitClient();

// Export types for use in queries
export type { CloudKitRecord, CloudKitQuery, CloudKitQueryResponse, CloudKitDatabase, CloudKitUser, CloudKitAuth };
