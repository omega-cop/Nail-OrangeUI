type FirebaseEnvironment = import('./lib/firebaseConfig').FirebaseEnvironment;

interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv extends FirebaseEnvironment {
  readonly VITE_DATA_SOURCE?: 'firestore-emulator' | 'firestore-dev';
}
