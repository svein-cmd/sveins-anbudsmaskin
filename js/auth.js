// Google sign-in with Google Identity Services (token model).
// Gives us an access token that is valid for about one hour. The token is kept in the
// browser so a page reload does not ask you to sign in again, and it is renewed
// automatically when it is about to run out.

const Auth = (() => {
  const TOKEN_KEY = 'am.googleToken'; // { token, expiresAt }
  const EMAIL_KEY = 'am.googleEmail'; // used as a hint so Google picks the right account
  const RENEW_MARGIN_MS = 2 * 60 * 1000; // renew when less than 2 minutes are left

  let tokenClient = null;
  let token = null;
  let expiresAt = 0;
  let pending = null; // { resolve, reject } while waiting for Google
  let renewing = null; // shared promise, so several saves at once only ask Google once

  // Error used when we need you to click "Sign in" again.
  class AuthError extends Error {}

  function loadSavedToken() {
    try {
      const saved = JSON.parse(localStorage.getItem(TOKEN_KEY));
      if (saved && saved.token && saved.expiresAt > Date.now() + RENEW_MARGIN_MS) {
        token = saved.token;
        expiresAt = saved.expiresAt;
      }
    } catch (err) { /* ignore */ }
  }

  function storeToken(response) {
    token = response.access_token;
    expiresAt = Date.now() + Number(response.expires_in || 3600) * 1000;
    localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, expiresAt }));
  }

  function clearToken() {
    token = null;
    expiresAt = 0;
    localStorage.removeItem(TOKEN_KEY);
  }

  // Wait until the Google script has loaded (it is loaded with "async").
  function waitForGoogle() {
    return new Promise((resolve, reject) => {
      const started = Date.now();
      (function check() {
        if (window.google && google.accounts && google.accounts.oauth2) return resolve();
        if (Date.now() - started > 15000) return reject(new Error('Fikk ikke lastet Google-innloggingen. Sjekk nettforbindelsen.'));
        setTimeout(check, 100);
      })();
    });
  }

  async function init() {
    loadSavedToken();
    await waitForGoogle();
    tokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.GOOGLE_CLIENT_ID,
      scope: CONFIG.SCOPE,
      callback: (response) => {
        const p = pending;
        pending = null;
        if (!p) return;
        if (response.error) {
          p.reject(new AuthError(response.error_description || response.error));
        } else if (!google.accounts.oauth2.hasGrantedAllScopes(response, CONFIG.SCOPE)) {
          p.reject(new AuthError('Appen trenger tilgang til sine egne filer i Google Disk. Logg inn på nytt og kryss av i boksen.'));
        } else {
          storeToken(response);
          p.resolve(token);
        }
      },
      // Called when the Google window could not open or was closed
      error_callback: (err) => {
        const p = pending;
        pending = null;
        if (p) p.reject(new AuthError(err.type === 'popup_failed_to_open' ? 'Nettleseren blokkerte Google-vinduet.' : 'Innloggingen ble avbrutt.'));
      },
    });
  }

  function requestToken(options) {
    return new Promise((resolve, reject) => {
      pending = { resolve, reject };
      const hint = localStorage.getItem(EMAIL_KEY);
      tokenClient.requestAccessToken({ ...options, ...(hint ? { login_hint: hint } : {}) });
    });
  }

  return {
    AuthError,
    init,

    isSignedIn() {
      return !!token && expiresAt > Date.now();
    },

    // Call this from a button click, so the browser allows the Google window to open.
    signIn() {
      return requestToken({ prompt: localStorage.getItem(EMAIL_KEY) ? '' : 'select_account' });
    },

    // Returns a valid token, renewing it first if it is about to expire.
    async getToken() {
      if (token && expiresAt - Date.now() > RENEW_MARGIN_MS) return token;
      if (!renewing) {
        renewing = requestToken({ prompt: '' }).finally(() => { renewing = null; });
      }
      return renewing;
    },

    // Called when Google says the token is no longer valid
    forgetToken: clearToken,

    rememberEmail(email) {
      if (email) localStorage.setItem(EMAIL_KEY, email);
    },

    email() {
      return localStorage.getItem(EMAIL_KEY) || '';
    },

    // Only forgets the token here. Revoking it could also sign you out of Task Manager,
    // because both apps use the same Google Cloud project.
    signOut() {
      clearToken();
      localStorage.removeItem(EMAIL_KEY);
    },
  };
})();
