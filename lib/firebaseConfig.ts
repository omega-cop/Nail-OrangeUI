export type FirebaseEnvironment = {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
};

const DEV_PROJECT_ID = 'nail--dev';
export const PROD_PROJECT_ID = 'nail--prod';
export const PROD_PROJECT_NUMBER = '296059382294';
export const PROD_APP_ID = '1:296059382294:web:f0c3c150e3f7e70fe2a337';
export const PROD_ORIGIN = `https://${PROD_PROJECT_ID}.web.app`;
export const PROD_BUILD_MODE = 'nail-prod';
export const PROD_ACCESS_CLAIM = 'productionUser';

export function requireProdOrigin(origin: string) {
  if (origin !== PROD_ORIGIN) throw new Error('Bản Production chỉ hoạt động tại origin Production đã duyệt.');
}

export function getProdFirebaseOptions(env: Record<string, string | undefined>) {
  const expected = {
    NAIL_PROD_PROJECT_ID: PROD_PROJECT_ID,
    NAIL_PROD_AUTH_DOMAIN: `${PROD_PROJECT_ID}.firebaseapp.com`,
    NAIL_PROD_MESSAGING_SENDER_ID: PROD_PROJECT_NUMBER,
    NAIL_PROD_APP_ID: PROD_APP_ID,
  };
  for (const [key, value] of Object.entries(expected)) {
    if (env[key]?.trim() !== value) throw new Error(`${key} does not match Firebase Production.`);
  }
  const apiKey = env.NAIL_PROD_API_KEY?.trim();
  if (!apiKey) throw new Error('Missing NAIL_PROD_API_KEY.');
  if (env.NAIL_PROD_STORAGE_BUCKET?.trim()) throw new Error('Production requires an empty storageBucket.');
  return { projectId: PROD_PROJECT_ID, authDomain: expected.NAIL_PROD_AUTH_DOMAIN,
    messagingSenderId: PROD_PROJECT_NUMBER, appId: PROD_APP_ID, apiKey };
}

export function getStagingOrigin(value: string | undefined): string {
  const input = value?.trim() ?? '';
  const origin = URL.parse(input);
  if (!origin || origin.protocol !== 'https:' || origin.port || origin.hostname.includes('*')
    || (input !== origin.origin && input !== `${origin.origin}/`)) {
    throw new Error('NAIL_STAGING_ORIGIN phải là origin HTTPS của Staging.');
  }
  return origin.origin;
}

function requireEnv(env: FirebaseEnvironment, key: keyof FirebaseEnvironment): string {
  const value = env[key]?.trim();
  if (!value) {
    throw new Error(`Missing Firebase DEV environment variable: ${key}.`);
  }
  return value;
}

export function getDevFirebaseOptions(env: FirebaseEnvironment) {
  const projectId = requireEnv(env, 'VITE_FIREBASE_PROJECT_ID');
  if (projectId !== DEV_PROJECT_ID) {
    throw new Error(`VITE_FIREBASE_PROJECT_ID must be ${DEV_PROJECT_ID}.`);
  }

  const options = {
    projectId,
    apiKey: requireEnv(env, 'VITE_FIREBASE_API_KEY'),
    authDomain: requireEnv(env, 'VITE_FIREBASE_AUTH_DOMAIN'),
    storageBucket: requireEnv(env, 'VITE_FIREBASE_STORAGE_BUCKET'),
    messagingSenderId: requireEnv(env, 'VITE_FIREBASE_MESSAGING_SENDER_ID'),
    appId: requireEnv(env, 'VITE_FIREBASE_APP_ID'),
  };

  if (options.authDomain !== `${projectId}.firebaseapp.com`) {
    throw new Error('VITE_FIREBASE_AUTH_DOMAIN must match the Firebase DEV auth domain.');
  }

  const devBuckets = [`${projectId}.firebasestorage.app`, `${projectId}.appspot.com`];
  if (!devBuckets.includes(options.storageBucket)) {
    throw new Error('VITE_FIREBASE_STORAGE_BUCKET must match the Firebase DEV project.');
  }

  if (!options.appId.startsWith(`1:${options.messagingSenderId}:web:`)) {
    throw new Error('VITE_FIREBASE_APP_ID must match VITE_FIREBASE_MESSAGING_SENDER_ID.');
  }

  return options;
}
