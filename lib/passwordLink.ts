import { FirebaseError } from 'firebase/app';

const googleWaitLimit = 120_000;
const slowLinkDelay = 15_000;
const activeLinks = new Set<string>();
const unconfirmedLinks = new Set<string>();

export type PasswordLinkStage = 'reauthenticating' | 'linking' | 'waiting-for-firebase';

type PasswordLinkOptions = {
  uid: string;
  signal: AbortSignal;
  reauthenticate: () => Promise<void>;
  link: () => Promise<string>;
  onStage: (stage: PasswordLinkStage) => void;
};

function cancelled() {
  return new FirebaseError('auth/password-link-cancelled', '');
}

async function waitForGoogle(reauthenticate: () => Promise<void>, signal: AbortSignal) {
  if (signal.aborted) throw cancelled();

  let rejectInterruption!: (error: FirebaseError) => void;
  const interruption = new Promise<never>((_, reject) => {
    rejectInterruption = reject;
  });
  const cancel = () => rejectInterruption(cancelled());
  signal.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(() => {
    rejectInterruption(new FirebaseError('auth/password-link-google-timeout', ''));
  }, googleWaitLimit);

  try {
    // Firebase exposes no popup abort handle. A late result can only complete reauthentication.
    await Promise.race([interruption, reauthenticate()]);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', cancel);
  }
}

export async function runPasswordLink({ uid, signal, reauthenticate, link, onStage }: PasswordLinkOptions) {
  if (activeLinks.has(uid)) throw new FirebaseError('auth/password-link-in-progress', '');
  if (unconfirmedLinks.has(uid)) throw new FirebaseError('auth/password-link-unconfirmed', '');

  activeLinks.add(uid);
  try {
    await waitForGoogle(reauthenticate, signal);

    async function writePassword() {
      if (signal.aborted) throw cancelled();
      onStage('linking');
      const slowTimer = setTimeout(() => onStage('waiting-for-firebase'), slowLinkDelay);
      try {
        // Hold both locks until the SDK settles, even after the UI reports a long wait.
        return await link();
      } catch (error) {
        if (error instanceof FirebaseError && error.code === 'auth/email-already-in-use') {
          throw new FirebaseError('auth/password-link-email-exists', '');
        }
        if (error instanceof FirebaseError &&
          (error.code === 'auth/network-request-failed' || error.code === 'auth/internal-error')) {
          unconfirmedLinks.add(uid);
          throw new FirebaseError('auth/password-link-unconfirmed', '');
        }
        throw error;
      } finally {
        clearTimeout(slowTimer);
      }
    }

    const locks = globalThis.navigator?.locks;
    if (!locks) return await writePassword();
    return await locks.request(`nailSpa:auth:password-link:${uid}`, { ifAvailable: true }, lock => {
      if (!lock) throw new FirebaseError('auth/password-link-in-progress', '');
      return writePassword();
    });
  } finally {
    activeLinks.delete(uid);
  }
}
