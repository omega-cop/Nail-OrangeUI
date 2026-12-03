type FirebaseEnvironment = import('./lib/firebaseConfig').FirebaseEnvironment;

interface ViteTypeOptions {
  strictImportMetaEnv: unknown;
}

interface ImportMetaEnv extends FirebaseEnvironment {}
