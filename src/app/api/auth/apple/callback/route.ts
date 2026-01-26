/**
 * Apple Sign In Callback Handler
 *
 * Exchanges Apple's authorization code for tokens
 * and generates a CloudKit web auth token
 */

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';

const APPLE_CONFIG = {
  clientId: process.env.NEXT_PUBLIC_APPLE_CLIENT_ID || '',
  teamId: process.env.APPLE_TEAM_ID || '',
  keyId: process.env.APPLE_KEY_ID || '',
  privateKey: process.env.APPLE_CLIENT_SECRET || '',
};

/**
 * Generate Apple client secret JWT
 */
function generateClientSecret(): string {
  const now = Math.floor(Date.now() / 1000);

  const payload = {
    iss: APPLE_CONFIG.teamId,
    iat: now,
    exp: now + 86400 * 180, // 180 days
    aud: 'https://appleid.apple.com',
    sub: APPLE_CONFIG.clientId,
  };

  // The private key from Apple is in PKCS#8 format (starts with MIG)
  let privateKey = APPLE_CONFIG.privateKey;

  // Handle escaped newlines from environment variables
  privateKey = privateKey.replace(/\\n/g, '\n');

  // If it doesn't have PEM headers, add them with proper formatting
  if (!privateKey.includes('BEGIN')) {
    // PEM format requires base64 content in 64-character lines
    const base64Content = privateKey.replace(/\s/g, ''); // Remove any whitespace
    const chunked = base64Content.match(/.{1,64}/g)?.join('\n') || base64Content;
    privateKey = `-----BEGIN PRIVATE KEY-----\n${chunked}\n-----END PRIVATE KEY-----`;
  }

  console.log('Generating client secret with:', {
    teamId: APPLE_CONFIG.teamId,
    keyId: APPLE_CONFIG.keyId,
    clientId: APPLE_CONFIG.clientId,
    hasPrivateKey: !!APPLE_CONFIG.privateKey,
    privateKeyLength: APPLE_CONFIG.privateKey?.length,
    privateKeyStart: APPLE_CONFIG.privateKey?.substring(0, 30),
    privateKeyHasBegin: privateKey.includes('BEGIN'),
    privateKeyFormat: privateKey.substring(0, 50) + '...',
  });

  return jwt.sign(payload, privateKey, {
    algorithm: 'ES256',
    keyid: APPLE_CONFIG.keyId,
  });
}

/**
 * Exchange authorization code for tokens
 */
async function exchangeCodeForTokens(code: string, redirectUri: string) {
  const clientSecret = generateClientSecret();

  const params = new URLSearchParams({
    client_id: APPLE_CONFIG.clientId,
    client_secret: clientSecret,
    code,
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
  });

  const response = await fetch('https://appleid.apple.com/auth/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params.toString(),
  });

  if (!response.ok) {
    const error = await response.text();
    console.error('Apple token exchange error:', {
      status: response.status,
      error,
      clientId: APPLE_CONFIG.clientId,
      redirectUri,
    });
    throw new Error(`Token exchange failed: ${response.status} - ${error}`);
  }

  return response.json();
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { code, id_token } = body;

    if (!code) {
      return NextResponse.json(
        { error: 'Authorization code required' },
        { status: 400 }
      );
    }

    // Build redirect URI - must match what was used in authorization
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const redirectUri = `${appUrl}/api/auth/apple/callback`;

    // Exchange code for tokens
    const tokens = await exchangeCodeForTokens(code, redirectUri);

    // Decode the ID token to get user info
    const idToken = tokens.id_token || id_token;
    const decoded = jwt.decode(idToken) as {
      sub: string;
      email?: string;
      email_verified?: boolean;
    } | null;

    if (!decoded) {
      return NextResponse.json(
        { error: 'Invalid ID token' },
        { status: 400 }
      );
    }

    // The user's Apple ID (sub claim) can be used as their identifier
    // For CloudKit, we'll use this as their identity
    return NextResponse.json({
      success: true,
      user: {
        id: decoded.sub,
        email: decoded.email,
      },
      tokens: {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        id_token: idToken,
      },
    });
  } catch (error) {
    console.error('Apple auth callback error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Authentication failed' },
      { status: 500 }
    );
  }
}

// Handle redirect-based auth (if not using popup)
export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get('code');
  const error = searchParams.get('error');

  if (error) {
    // Redirect to sign in page with error
    return NextResponse.redirect(
      new URL(`/signin?error=${encodeURIComponent(error)}`, request.url)
    );
  }

  if (!code) {
    return NextResponse.redirect(
      new URL('/signin?error=No authorization code', request.url)
    );
  }

  try {
    // Build redirect URI - must match what was used in authorization
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';
    const redirectUri = `${appUrl}/api/auth/apple/callback`;

    const tokens = await exchangeCodeForTokens(code, redirectUri);

    // Redirect to app with tokens in hash (client-side only)
    const redirectUrl = new URL('/auth/callback', request.url);
    redirectUrl.hash = `access_token=${tokens.access_token}&id_token=${tokens.id_token}`;

    return NextResponse.redirect(redirectUrl);
  } catch (error) {
    console.error('Apple auth redirect error:', error);
    return NextResponse.redirect(
      new URL('/signin?error=Authentication failed', request.url)
    );
  }
}
