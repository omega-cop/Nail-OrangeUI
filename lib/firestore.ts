import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  type Firestore,
} from 'firebase/firestore';
import { PROD_PROJECT_ID } from './firebaseConfig.ts';

export const firestoreEmulator = {
  projectId: 'demo-nail-orangeui',
  host: '127.0.0.1',
  port: 8080,
} as const;

let emulatorDb: Firestore | undefined;
const cloudInstances = new WeakMap<FirebaseApp, Firestore>();
const testInstances = new WeakMap<FirebaseApp, Firestore>();

export function getSignedInFirestoreEmulator(app: FirebaseApp, httpsOrigin = ''): Firestore {
  if (app.options.projectId !== firestoreEmulator.projectId) throw new Error('Cần Firebase App dự án demo.');
  let db = testInstances.get(app);
  if (!db) {
    db = httpsOrigin
      ? initializeFirestore(app, { host: new URL(httpsOrigin).host, ssl: true, localCache: memoryLocalCache() })
      : initializeFirestore(app, { localCache: memoryLocalCache() });
    if (!httpsOrigin) connectFirestoreEmulator(db, firestoreEmulator.host, firestoreEmulator.port);
    testInstances.set(app, db);
  }
  return db;
}

export function getDevFirestore(app: FirebaseApp): Firestore {
  if (app.options.projectId !== 'nail--dev') throw new Error('Firestore yêu cầu Firebase DEV nail--dev.');
  return getCloudFirestore(app);
}

export function getProdFirestore(app: FirebaseApp): Firestore {
  if (app.options.projectId !== PROD_PROJECT_ID) throw new Error('Firestore yêu cầu Firebase Production.');
  return getCloudFirestore(app);
}

function getCloudFirestore(app: FirebaseApp): Firestore {
  let db = cloudInstances.get(app);
  if (!db) {
    db = initializeFirestore(app, { localCache: memoryLocalCache() });
    cloudInstances.set(app, db);
  }
  return db;
}

// Local tooling uses a separate Firebase App and never uses the signed-in DEV app.
export function getFirestoreEmulator(): Firestore {
  if (!emulatorDb) {
    const app = initializeApp(
      { projectId: firestoreEmulator.projectId },
      'nail-orangeui-firestore-emulator',
    );
    const db = initializeFirestore(app, { localCache: memoryLocalCache() });
    connectFirestoreEmulator(db, firestoreEmulator.host, firestoreEmulator.port);
    emulatorDb = db;
  }

  return emulatorDb;
}
