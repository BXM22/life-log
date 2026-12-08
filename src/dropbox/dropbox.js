// Direct Dropbox upload with OAuth PKCE. No backend, no client secret.
// Setup (once): create a Dropbox app with "Full Dropbox" access and the files.content.write
// and files.content.read permissions, then add this page's URL as a redirect URI (for example
// http://localhost:5173/index.html). After changing permissions, reconnect so the new sign-in has them.

const STORE_KEY = 'lifelog.dropbox';
export const DEFAULT_FOLDER = '/myVault/sources/life-log';
export const BRIEF_PATH = '/myVault/_agent/brief/today.json';
export const BRIEF_FULL_PATH = '/myVault/_agent/brief/brief.json';
const BLOCK = 4 * 1024 * 1024;

const load = () => {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}'); } catch { return {}; }
};
const save = (patch) => {
  try { localStorage.setItem(STORE_KEY, JSON.stringify({ ...load(), ...patch })); } catch { /* storage blocked */ }
};

// Public under PKCE (no client secret), so it is safe to ship. Saves retyping it on every device.
export const DEFAULT_APP_KEY = 'b58aif9n41rzxep';

export const getConfig = () => {
  const saved = load();
  return { folder: DEFAULT_FOLDER, ...saved, appKey: saved.appKey || DEFAULT_APP_KEY };
};
export const isConnected = () => Boolean(load().refresh);
export const disconnect = () => save({ refresh: null, access: null, expires: 0 });

const redirectUri = () => location.origin + location.pathname;

const toHex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** Dropbox content hash: sha256 of the concatenated sha256 of each 4 MB block. Hex string. */
export async function contentHash(bytes) {
  const hashes = [];
  for (let i = 0; i < Math.max(bytes.length, 1); i += BLOCK) {
    hashes.push(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.slice(i, i + BLOCK))));
  }
  const joined = new Uint8Array(hashes.length * 32);
  hashes.forEach((h, i) => joined.set(h, i * 32));
  return toHex(await crypto.subtle.digest('SHA-256', joined));
}

/** Leave the page to sign in to Dropbox. Returns after setting location. */
export async function startAuth(appKey) {
  const key = appKey.trim();
  if (!key) throw new Error('Enter your Dropbox app key first.');
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  save({ appKey: key, verifier });
  location.href = 'https://www.dropbox.com/oauth2/authorize?' + new URLSearchParams({
    client_id: key,
    response_type: 'code',
    code_challenge: challenge,
    code_challenge_method: 'S256',
    token_access_type: 'offline',
    redirect_uri: redirectUri(),
  });
}

async function tokenRequest(params) {
  const res = await fetch('https://api.dropboxapi.com/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams(params),
  });
  if (!res.ok) throw new Error(`Dropbox sign-in failed (${res.status}).`);
  return res.json();
}

/** Call on page load. Completes sign-in if Dropbox just redirected back. Returns true if it did. */
export async function finishAuthIfRedirected() {
  const code = new URLSearchParams(location.search).get('code');
  if (!code) return false;
  history.replaceState({}, '', location.pathname);
  const { verifier } = load();
  const { appKey } = getConfig();
  if (!appKey || !verifier) throw new Error('Sign-in was interrupted. Connect again.');
  const j = await tokenRequest({
    code, grant_type: 'authorization_code', client_id: appKey, code_verifier: verifier, redirect_uri: redirectUri(),
  });
  save({ refresh: j.refresh_token, access: j.access_token, expires: Date.now() + j.expires_in * 1000 - 60000, verifier: null });
  return true;
}

async function accessToken() {
  const c = load();
  if (c.access && Date.now() < c.expires) return c.access;
  if (!c.refresh) throw new Error('Not connected to Dropbox.');
  const j = await tokenRequest({ grant_type: 'refresh_token', refresh_token: c.refresh, client_id: getConfig().appKey });
  save({ access: j.access_token, expires: Date.now() + j.expires_in * 1000 - 60000 });
  return j.access_token;
}

/**
 * Upload text as a new file in the vault folder. Never overwrites: if the name exists, Dropbox
 * returns a conflict and this throws. Resolves { path, verified } where verified means Dropbox
 * reports the same byte size and content hash as what we sent.
 */
export async function upload(filename, text, folder = DEFAULT_FOLDER) {
  // Daily exports are life-log-YYYY-MM-DD[-n].md; notes are YYYY-MM-DD-title-words.md in the notes/ folder.
  if (!/^(life-log-[\d-]+|\d{4}-\d{2}-\d{2}-[a-z0-9-]+)\.md$/.test(filename)) throw new Error('Unexpected file name.');
  const bytes = new TextEncoder().encode(text);
  const res = await fetch('https://content.dropboxapi.com/2/files/upload', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${await accessToken()}`,
      'Content-Type': 'application/octet-stream',
      'Dropbox-API-Arg': JSON.stringify({ path: `${folder}/${filename}`, mode: 'add', autorename: false, mute: true }),
    },
    body: bytes,
  });
  if (!res.ok) {
    const body = await res.text();
    if (res.status === 409 && body.includes('conflict')) throw new Error(`${filename} already exists in Dropbox. Nothing changed.`);
    throw new Error(`Dropbox upload failed (${res.status}). Nothing changed.`);
  }
  const j = await res.json();
  const verified = j.size === bytes.length && j.content_hash === (await contentHash(bytes));
  return { path: j.path_display, verified };
}

const DOWNLOAD_ERRORS = {
  not_found: 'No brief yet',
  missing_scope: 'Turn on files.content.read in the Dropbox app console, then reconnect Dropbox.',
  other: 'Could not load the brief from Dropbox.',
};
const downloadError = (code) => Object.assign(new Error(DOWNLOAD_ERRORS[code]), { code });

/**
 * Read the morning brief as text. Read only, and only BRIEF_PATH or BRIEF_FULL_PATH is allowed. Every failure throws an
 * Error with a fixed message and a code: 'not_found', 'missing_scope' or 'other'.
 */
export async function downloadText(path) {
  if (path !== BRIEF_PATH && path !== BRIEF_FULL_PATH) throw downloadError('other');
  let status;
  let body;
  try {
    const res = await fetch('https://content.dropboxapi.com/2/files/download', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${await accessToken()}`,
        'Dropbox-API-Arg': JSON.stringify({ path }),
      },
    });
    body = await res.text();
    if (res.ok) return body;
    status = res.status;
  } catch {
    throw downloadError('other'); // offline, or sign-in failed
  }
  if (status === 409 && body.includes('path/not_found')) throw downloadError('not_found');
  // Dropbox sends 401 when this sign-in lacks the scope, and 400 plain text when the app itself does.
  if ((status === 401 && body.includes('missing_scope')) || (status === 400 && body.includes('required scope'))) {
    throw downloadError('missing_scope');
  }
  throw downloadError('other');
}
