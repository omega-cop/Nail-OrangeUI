import { initializeApp } from 'firebase/app';
import { getDevFirebaseOptions } from './firebaseConfig';

export const iphoneEmulatorOrigin = __IPHONE_EMULATOR_ORIGIN__;
if (iphoneEmulatorOrigin && window.location.origin !== iphoneEmulatorOrigin) {
  throw new Error('Bản nghiệm thu iPhone chỉ được mở tại địa chỉ HTTPS đã cấu hình.');
}
export const usingDataEmulator = Boolean(iphoneEmulatorOrigin) || (import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'firestore-emulator');
export const usingFirestoreDev = import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'firestore-dev';
export const usingCloudData = usingDataEmulator || usingFirestoreDev;
if (usingCloudData && !iphoneEmulatorOrigin && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
  throw new Error('Chế độ Firestore thử nghiệm chỉ được mở trên localhost.');
}

// Firebase reuses the default app when initialized again with the same options.
export const firebaseApp = initializeApp(import.meta.env.MODE === 'iphone-emulator' || usingDataEmulator
  ? { projectId: 'demo-nail-orangeui', apiKey: 'demo-key' }
  : getDevFirebaseOptions(import.meta.env));
