/**
 * Apple Sign In for Web
 *
 * Handles Apple Sign In using Apple's JS SDK
 */

declare global {
  interface Window {
    AppleID?: {
      auth: {
        init: (config: AppleAuthConfig) => void;
        signIn: () => Promise<AppleAuthResponse>;
      };
    };
  }
}

interface AppleAuthConfig {
  clientId: string;
  scope: string;
  redirectURI: string;
  usePopup: boolean;
}

interface AppleAuthResponse {
  authorization: {
    code: string;
    id_token: string;
    state?: string;
  };
  user?: {
    email?: string;
    name?: {
      firstName?: string;
      lastName?: string;
    };
  };
}

const APPLE_AUTH_CONFIG = {
  clientId: process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || '',
  redirectURI: `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/auth/apple/callback`,
};

class AppleAuth {
  private isLoaded = false;
  private loadPromise: Promise<void> | null = null;

  /**
   * Load Apple's Sign In JS SDK
   */
  private async loadAppleScript(): Promise<void> {
    if (typeof window === 'undefined') {
      throw new Error('Apple Sign In can only be used in browser');
    }

    if (this.isLoaded && window.AppleID) {
      return;
    }

    if (this.loadPromise) {
      return this.loadPromise;
    }

    this.loadPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js';
      script.async = true;
      script.onload = () => {
        this.isLoaded = true;
        resolve();
      };
      script.onerror = () => reject(new Error('Failed to load Apple Sign In SDK'));
      document.head.appendChild(script);
    });

    return this.loadPromise;
  }

  /**
   * Initialize Apple Sign In
   */
  async init(): Promise<void> {
    await this.loadAppleScript();

    if (!window.AppleID) {
      throw new Error('Apple Sign In SDK not available');
    }

    if (!APPLE_AUTH_CONFIG.clientId) {
      throw new Error('Apple Client ID not configured');
    }

    window.AppleID.auth.init({
      clientId: APPLE_AUTH_CONFIG.clientId,
      scope: 'name email',
      redirectURI: APPLE_AUTH_CONFIG.redirectURI,
      usePopup: true,
    });

    console.log('Apple Sign In initialized with:', {
      clientId: APPLE_AUTH_CONFIG.clientId,
      redirectURI: APPLE_AUTH_CONFIG.redirectURI,
    });
  }

  /**
   * Trigger Apple Sign In popup
   */
  async signIn(): Promise<AppleAuthResponse> {
    await this.init();

    if (!window.AppleID) {
      throw new Error('Apple Sign In SDK not available');
    }

    try {
      const response = await window.AppleID.auth.signIn();
      console.log('Apple Sign In response:', response);
      return response;
    } catch (error) {
      console.error('Apple Sign In error:', error);
      throw error;
    }
  }
}

export const appleAuth = new AppleAuth();
export type { AppleAuthResponse };
