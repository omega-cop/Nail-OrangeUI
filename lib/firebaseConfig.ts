export type FirebaseEnvironment = {
  readonly VITE_FIREBASE_API_KEY?: string;
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string;
  readonly VITE_FIREBASE_PROJECT_ID?: string;
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string;
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string;
  readonly VITE_FIREBASE_APP_ID?: string;
};

const DEV_PROJECT_ID = 'nail--dev';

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
