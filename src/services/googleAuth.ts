// ─── Google Identity Services (GIS) wrapper ──────────────────────────────────
// Provides real Google Sign-In using the GIS library loaded from index.html.
// When VITE_GOOGLE_CLIENT_ID is set, shows a real Google account picker popup.
// Decodes the returned JWT credential to extract name, email and avatar.

export const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
export const isGoogleAuthConfigured = !!GOOGLE_CLIENT_ID;

/** Profile data returned from a successful Google sign-in */
export interface GoogleUserInfo {
  sub: string;       // Google's unique user ID
  name: string;
  email: string;
  picture: string;
  email_verified: boolean;
}

/** Decode a JWT without verifying the signature (client-side only) */
function decodeJwt(token: string): GoogleUserInfo {
  const [, payload] = token.split('.');
  // JWT payload is base64url encoded
  const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64)
      .split('')
      .map((c) => '%' + c.charCodeAt(0).toString(16).padStart(2, '0'))
      .join('')
  );
  return JSON.parse(jsonPayload);
}

/** Declare the global google GIS object */
declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: object) => void;
          prompt: (callback?: (notification: { isNotDisplayed(): boolean; isSkippedMoment(): boolean }) => void) => void;
          renderButton: (parent: HTMLElement, options: object) => void;
          cancel: () => void;
          disableAutoSelect: () => void;
        };
        oauth2: {
          initTokenClient: (config: object) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

/**
 * Wait up to `timeoutMs` for the GIS library to load.
 */
function waitForGIS(timeoutMs = 5000): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) {
      resolve();
      return;
    }
    const start = Date.now();
    const poll = setInterval(() => {
      if (window.google?.accounts?.id) {
        clearInterval(poll);
        resolve();
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(poll);
        reject(new Error('Google Identity Services failed to load. Check your internet connection.'));
      }
    }, 100);
  });
}

/**
 * Sign in with Google using the GIS popup/One Tap flow.
 * Returns decoded user info from the credential JWT.
 *
 * Throws if:
 *   - The GIS library is not loaded
 *   - The user dismisses/closes the popup
 *   - GOOGLE_CLIENT_ID is not configured
 */
export function signInWithGoogleGIS(): Promise<GoogleUserInfo> {
  return new Promise(async (resolve, reject) => {
    if (!GOOGLE_CLIENT_ID) {
      reject(new Error('VITE_GOOGLE_CLIENT_ID is not configured. See .env.local.'));
      return;
    }

    try {
      await waitForGIS();
    } catch (err) {
      reject(err);
      return;
    }

    let settled = false;

    window.google!.accounts.id.initialize({
      client_id: GOOGLE_CLIENT_ID,
      callback: (response: { credential?: string; error?: string }) => {
        if (settled) return;
        settled = true;

        if (response.credential) {
          try {
            const userInfo = decodeJwt(response.credential);
            resolve(userInfo);
          } catch (err) {
            reject(new Error('Failed to decode Google credential.'));
          }
        } else {
          reject(new Error('Google sign-in was cancelled or failed.'));
        }
      },
      cancel_on_tap_outside: true,
      context: 'signin',
      ux_mode: 'popup',
      auto_select: false,
    });

    // Prompt shows the One-Tap or account selector
    window.google!.accounts.id.prompt((notification) => {
      if (!settled && (notification.isNotDisplayed() || notification.isSkippedMoment())) {
        settled = true;
        // One-Tap was suppressed (e.g., user previously dismissed it).
        // This is not necessarily an error — the callback may still fire
        // if the user interacted with a rendered button. But if prompt
        // was the only entry point and it's suppressed, treat as cancelled.
        reject(new Error(
          'Google sign-in popup was blocked or suppressed. ' +
          'Please allow popups for this site and try again.'
        ));
      }
    });
  });
}

/**
 * Cancel any in-progress GIS flow (call on component unmount).
 */
export function cancelGoogleSignIn(): void {
  try {
    window.google?.accounts?.id?.cancel();
  } catch {
    // ignore
  }
}
