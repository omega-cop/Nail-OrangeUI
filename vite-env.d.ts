type FirebaseEnvironment = import('./lib/firebaseConfig').FirebaseEnvironment;
declare const __IPHONE_EMULATOR_ORIGIN__: string;
declare const __NAIL_PROD_BUILD__: boolean;
declare const __NAIL_PUSH_DEV_ORIGIN__: string;
declare const __STAGING_ORIGIN__: string;
declare const __CLOUD_FIREBASE_OPTIONS__: ReturnType<typeof import('./lib/firebaseConfig').getProdFirebaseOptions>
  | ReturnType<typeof import('./lib/firebaseConfig').getDevFirebaseOptions> | null;
declare const __PWA_BUILD_ID__: string;

interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv extends FirebaseEnvironment {
  readonly VITE_DATA_SOURCE?: 'firestore-emulator' | 'firestore-dev';
}
