import { PROD_PROJECT_ID } from '../lib/firebaseConfig.ts';

if (process.env.GCLOUD_PROJECT !== PROD_PROJECT_ID) {
  console.error(`Production Firebase config requires project ${PROD_PROJECT_ID}.`);
  process.exitCode = 1;
}
