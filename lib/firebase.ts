import { initializeApp } from 'firebase/app';
import { getDevFirebaseOptions } from './firebaseConfig';

// Firebase reuses the default app when initialized again with the same options.
export const firebaseApp = initializeApp(getDevFirebaseOptions(import.meta.env));
