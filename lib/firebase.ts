import { initializeApp } from 'firebase/app';
import { PROD_PROJECT_ID, requireProdOrigin } from './firebaseConfig';

export const usingStaging = import.meta.env.MODE === 'staging';
export const usingProduction = __NAIL_PROD_BUILD__;
if (usingProduction) {
  requireProdOrigin(window.location.origin);
}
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
export const usingCloudData = usingDataEmulator || usingFirestoreDev || usingProduction;
if (usingCloudData && !usingStaging && !usingProduction && !iphoneEmulatorOrigin && !['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname)) {
  throw new Error('Chế độ Firestore thử nghiệm chỉ được mở trên localhost.');
}

const options = usingDataEmulator
  ? { projectId: 'demo-nail-orangeui', apiKey: 'demo-key' }
  : __CLOUD_FIREBASE_OPTIONS__;
const expectedProject = usingProduction ? PROD_PROJECT_ID : usingDataEmulator ? 'demo-nail-orangeui' : 'nail--dev';
if (options?.projectId !== expectedProject) throw new Error('Cấu hình Firebase không khớp môi trường.');
export const firebaseApp = initializeApp(options);
