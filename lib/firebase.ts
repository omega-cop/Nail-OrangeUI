import { initializeApp } from 'firebase/app';
import { getDevFirebaseOptions } from './firebaseConfig';

export const usingStaging = import.meta.env.MODE === 'staging';
if (usingStaging && (!__STAGING_ORIGIN__ || window.location.origin !== __STAGING_ORIGIN__)) {
  throw new Error('Bản DEV chỉ hoạt động tại địa chỉ Staging đã cấu hình.');
}

export const iphoneEmulatorOrigin = __IPHONE_EMULATOR_ORIGIN__;
if (iphoneEmulatorOrigin && window.location.origin !== iphoneEmulatorOrigin) {
  throw new Error('Bản nghiệm thu iPhone chỉ được mở tại địa chỉ HTTPS đã cấu hình.');
}
export const usingDataEmulator = !usingStaging && (Boolean(iphoneEmulatorOrigin)
  || (import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'firestore-emulator'));
export const usingFirestoreDev = usingStaging || (import.meta.env.DEV && import.meta.env.VITE_DATA_SOURCE === 'firestore-dev');
export const usingCloudData = usingDataEmulator || usingFirestoreDev;
if (usingCloudData && !usingStaging && !iphoneEmulatorOrigin && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
  throw new Error('Chế độ Firestore thử nghiệm chỉ được mở trên localhost.');
}

// Firebase reuses the default app when initialized again with the same options.
export const firebaseApp = initializeApp(import.meta.env.MODE === 'iphone-emulator' || usingDataEmulator
  ? { projectId: 'demo-nail-orangeui', apiKey: 'demo-key' }
  : getDevFirebaseOptions(import.meta.env));
