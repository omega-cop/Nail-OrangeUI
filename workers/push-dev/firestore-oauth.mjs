const endpoint = 'https://oauth2.googleapis.com/token';
const firestoreRoot = 'https://firestore.googleapis.com/v1/projects/nail--dev/databases/(default)/documents/';
const encoder = new TextEncoder();
const encode = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const jsonPart = value => encode(encoder.encode(JSON.stringify(value)));
let cached;

export function firestoreBinding(env) {
  if (env.FIRESTORE_DEV) return env.FIRESTORE_DEV;
  const secret = env.FIRESTORE_DEV_SERVICE_ACCOUNT;
  if (!secret) return null;
  if (cached?.secret !== secret) cached = { secret };
  const state = cached;

  async function token() {
    if (state.token && Date.now() + 60_000 < state.expires) return state.token;
    if (!state.key) {
      const credentials = JSON.parse(secret);
      if (credentials.project_id !== 'nail--dev' ||
          credentials.client_email !== 'nail-push-worker-dev@nail--dev.iam.gserviceaccount.com') {
        throw new Error('Firestore DEV credential identity mismatch');
      }
      const privateKey = credentials.private_key.replace(/-----[^-]+-----|\s+/g, '');
      state.key = await crypto.subtle.importKey('pkcs8', Uint8Array.from(atob(privateKey), c => c.charCodeAt(0)),
        { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
      state.header = jsonPart({ alg: 'RS256', typ: 'JWT', kid: credentials.private_key_id });
    }
    const iat = Math.floor(Date.now() / 1000);
    const unsigned = state.header + '.' +
      jsonPart({ iss: 'nail-push-worker-dev@nail--dev.iam.gserviceaccount.com',
        aud: endpoint, scope: 'https://www.googleapis.com/auth/datastore', iat, exp: iat + 300 });
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', state.key, encoder.encode(unsigned));
    const response = await fetch(endpoint, {
      method: 'POST', redirect: 'error',
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: unsigned + '.' + encode(new Uint8Array(signature)),
      }),
    });
    if (!response.ok) throw new Error('Firestore OAuth exchange failed');
    const access = await response.json();
    if (typeof access.access_token !== 'string' || !Number.isFinite(access.expires_in) || access.expires_in <= 0) {
      throw new Error('Invalid Firestore OAuth response');
    }
    state.token = access.access_token;
    state.expires = Date.now() + access.expires_in * 1000;
    return state.token;
  }

  return {
    async fetch(url, options) {
      if (!url.startsWith(firestoreRoot)) throw new Error('Firestore DEV URL required');
      const headers = new Headers(options?.headers);
      const usedToken = await token();
      headers.set('Authorization', 'Bearer ' + usedToken);
      const response = await fetch(url, { ...options, headers, redirect: 'error' });
      if (response.status === 401 && state.token === usedToken) state.expires = 0;
      return response;
    },
  };
}
