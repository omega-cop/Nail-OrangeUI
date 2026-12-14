import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import { getProdFirebaseOptions } from './lib/firebaseConfig.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));
const root = fileURLToPath(new URL('./prod-google-login/', import.meta.url));

export default defineConfig(({ command, mode }) => {
  if (command !== 'build' || mode !== 'nail-prod') throw new Error('Use a dedicated nail-prod build.');
  const options = getProdFirebaseOptions(loadEnv(mode, repo, 'NAIL_PROD_'));
  const keyHash = createHash('sha256').update(options.apiKey).digest('hex');
  if (keyHash !== 'c4c63664ea7f221b34b2999347040d261503fc6ea67b0d0554954b47a2eba519') {
    throw new Error('Unexpected Firebase Production Web API key.');
  }
  return {
    root,
    publicDir: false,
    define: { __GOOGLE_LOGIN_OPTIONS__: JSON.stringify(options) },
    build: { outDir: fileURLToPath(new URL('./dist-prod-google-login/', import.meta.url)), emptyOutDir: true },
  };
});
