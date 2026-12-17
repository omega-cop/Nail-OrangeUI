import { createECDH } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const email = process.argv[2];
if (!email || !/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email)) {
  throw new Error('Usage: node generate-vapid.mjs contact@example.com');
}

const ecdh = createECDH('prime256v1');
const publicKey = ecdh.generateKeys().toString('base64url');
const privateKey = Buffer.alloc(32);
const scalar = ecdh.getPrivateKey();
scalar.copy(privateKey, privateKey.length - scalar.length);

writeFileSync(new URL('./.dev.vars', import.meta.url), [
  `VAPID_PUBLIC_KEY=${publicKey}`,
  `VAPID_PRIVATE_KEY=${privateKey.toString('base64url')}`,
  `VAPID_SUBJECT=mailto:${email}`,
  '',
].join('\n'), { flag: 'wx', mode: 0o600 });
console.log('Created ignored .dev.vars for DEV. Keep the VAPID key pair stable.');
