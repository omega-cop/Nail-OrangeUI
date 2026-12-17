import {
  browserLocalPersistence,
  browserPopupRedirectResolver,
  browserSessionPersistence,
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  GoogleAuthProvider,
  initializeAuth,
  linkWithCredential,
  linkWithPopup,
  onIdTokenChanged,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { FirebaseError } from 'firebase/app';
import { firebaseApp, iphoneEmulatorOrigin, usingCloudData, usingDataEmulator, usingProduction, usingStaging } from './firebase';
import { PROD_ACCESS_CLAIM } from './firebaseConfig';
import { googleProvider } from './googleProvider';
import { runPasswordLink, type PasswordLinkStage } from './passwordLink';
import { pushDevEnabled, revokeDevPush } from './pushDev';

const auth = initializeAuth(firebaseApp, {
  persistence: [browserLocalPersistence, browserSessionPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
});
if (usingDataEmulator) connectAuthEmulator(auth, iphoneEmulatorOrigin || 'http://127.0.0.1:9099');
auth.languageCode = 'vi';

const rememberedAccountKey = 'nailSpa:auth:rememberedAccount';
const tabAccountKey = 'nailSpa:auth:tabAccount';

export type Account = User;
export type AuthSession =
  | { status: 'restoring' }
  | { status: 'signed-out' }
  | { status: 'signed-in'; user: Account; verified: boolean; workspaceAllowed: boolean }
  | { status: 'unavailable'; user: Account };

export function watchAuthSession(publish: (session: AuthSession) => void, retry?: { current: () => Promise<void> }) {
  let revision = 0;
  let previousUser: User | null = null;
  let expiration = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: { user: User; force: boolean } | undefined;
  async function check(user: User | null, force = false, interactive = false) {
    clearTimeout(timer);
    const observedRevision = ++revision;
    if (!user) { publish({ status: 'signed-out' }); return; }
    const request = { user, force };
    pending = request;
    const current = () => observedRevision === revision && user === auth.currentUser;
    if (usingCloudData && expiration <= Date.now()) publish({ status: 'unavailable', user });
    if (usingCloudData && expiration > Date.now()) {
      timer = setTimeout(() => {
        if (current()) publish({ status: 'unavailable', user });
      }, expiration - Date.now());
    }
    try {
      const token = await user.getIdTokenResult(force);
      if (!current()) return;
      expiration = Date.parse(token.expirationTime);
      if (usingCloudData && !(expiration > Date.now())) {
        expiration = 0;
        publish({ status: 'unavailable', user });
        return;
      }
      publish({
        status: 'signed-in',
        user,
        verified: user.emailVerified && token.claims.email_verified === true,
        workspaceAllowed: (!usingStaging || token.claims.stagingTester === true)
          && (!usingProduction || token.claims[PROD_ACCESS_CLAIM] === true),
      });
    } catch (error) {
      if (current() && (!usingCloudData || expiration <= Date.now() || errorCode(error) !== 'auth/network-request-failed')) {
        expiration = 0;
        publish({ status: 'unavailable', user });
      }
      if (interactive && current()) throw error;
    } finally {
      if (pending === request) pending = undefined;
      if (current()) {
        clearTimeout(timer);
        if (usingCloudData && expiration > Date.now()) {
          timer = setTimeout(() => void check(user), expiration - Date.now());
        }
      }
    }
  }

  const unsubscribe = onIdTokenChanged(auth, user => {
    if (user !== previousUser) {
      if (pushDevEnabled && previousUser && user?.uid !== previousUser.uid) {
        void revokeDevPush(previousUser, false).catch(() => {});
      }
      previousUser = user;
      expiration = 0;
      publish({ status: 'restoring' });
    }
    if (!user || pending?.user !== user || !pending.force) void check(user);
  });

  function recheck() {
    const user = auth.currentUser;
    if (!user || document.visibilityState === 'hidden' || pending?.user === user) return;
    void check(user, true);
  }
  if (retry) retry.current = async () => {
    const user = auth.currentUser;
    if (user && pending?.user !== user) await check(user, true, true);
  };
  if (usingCloudData) {
    document.addEventListener('visibilitychange', recheck);
    window.addEventListener('pageshow', recheck);
    window.addEventListener('online', recheck);
  }

  function handleRememberedAccountChange(event: StorageEvent) {
    const uid = auth.currentUser?.uid;
    if (event.key !== rememberedAccountKey || !uid || uid !== event.oldValue) return;
    if (sessionStorage.getItem(tabAccountKey) === uid) return;

    // Restore through Firebase to rebind its storage listener after a tab switches persistence.
    revision++;
    publish({ status: 'restoring' });
    window.location.reload();
  }

  window.addEventListener('storage', handleRememberedAccountChange);
  return () => {
    revision++;
    clearTimeout(timer);
    if (retry) retry.current = async () => {};
    unsubscribe();
    document.removeEventListener('visibilitychange', recheck);
    window.removeEventListener('pageshow', recheck);
    window.removeEventListener('online', recheck);
    window.removeEventListener('storage', handleRememberedAccountChange);
  };
}

function requireCurrentUser(user: Account) {
  if (auth.currentUser !== user) throw new FirebaseError('auth/session-changed', '');
}

function requireVerifiedUser(user: Account) {
  requireCurrentUser(user);
  if (!user.emailVerified || !user.email) {
    throw new FirebaseError('auth/unverified-email', '');
  }
  return user.email;
}

function selectPersistence(remember: boolean) {
  return setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
}

function recordPersistence(user: Account, remember: boolean) {
  requireCurrentUser(user);
  if (remember) {
    sessionStorage.removeItem(tabAccountKey);
    localStorage.setItem(rememberedAccountKey, user.uid);
  } else {
    sessionStorage.setItem(tabAccountKey, user.uid);
  }
}

export async function signInByEmail(email: string, password: string, remember: boolean) {
  await selectPersistence(remember);
  const { user } = await signInWithEmailAndPassword(auth, email, password);
  recordPersistence(user, remember);
}

export async function registerByEmail(email: string, password: string, remember: boolean) {
  await selectPersistence(remember);
  const { user } = await createUserWithEmailAndPassword(auth, email, password);
  recordPersistence(user, remember);
  try {
    await resendVerification(user);
    return 'Đã gửi email xác minh.';
  } catch {
    throw new FirebaseError('auth/verification-mail-failed', '');
  }
}

export async function signInByGoogle(remember: boolean) {
  await selectPersistence(remember);
  const { user } = await signInWithPopup(auth, googleProvider());
  recordPersistence(user, remember);
}

export async function requestPasswordReset(email: string) {
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (error) {
    if (errorCode(error) !== 'auth/user-not-found') throw error;
  }
  return 'Nếu email có tài khoản, bạn sẽ nhận được liên kết đặt lại mật khẩu.';
}

export async function resendVerification(user: Account) {
  requireCurrentUser(user);
  await sendEmailVerification(user);
  requireCurrentUser(user);
  return 'Đã gửi email xác minh.';
}

export async function refreshVerification(user: Account) {
  requireCurrentUser(user);
  await reload(user);
  requireCurrentUser(user);
  if (!user.emailVerified) return 'Email đang chờ xác minh.';

  const token = await user.getIdTokenResult(true);
  requireCurrentUser(user);
  if (token.claims.email_verified !== true) {
    throw new FirebaseError('auth/verification-pending', '');
  }
}

export async function signOutAccount(user: Account) {
  requireCurrentUser(user);
  const tabOnly = sessionStorage.getItem(tabAccountKey) === user.uid;
  if (pushDevEnabled) {
    const deadline = AbortSignal.timeout(2500);
    await Promise.race([
      revokeDevPush(user).catch(() => {}),
      new Promise<void>(resolve => deadline.addEventListener('abort', () => resolve(), { once: true })),
    ]);
    requireCurrentUser(user);
  }
  await signOut(auth);
  if (tabOnly) {
    sessionStorage.removeItem(tabAccountKey);
  } else if (localStorage.getItem(rememberedAccountKey) === user.uid) {
    localStorage.removeItem(rememberedAccountKey);
  }
}

export async function prepareGoogleLink(user: Account, password: string) {
  const email = requireVerifiedUser(user);
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(email, password));
  requireVerifiedUser(user);
  const expiresAt = Date.now() + 5 * 60 * 1000;

  // Recheck the provider on confirmation, since another session can link it meanwhile.
  return async () => {
    requireVerifiedUser(user);
    await reload(user);
    if (requireVerifiedUser(user) !== email) {
      throw new FirebaseError('auth/session-changed', '');
    }
    if (Date.now() >= expiresAt) throw new FirebaseError('auth/requires-recent-login', '');
    if (user.providerData.some(provider => provider.providerId === GoogleAuthProvider.PROVIDER_ID)) {
      throw new FirebaseError('auth/provider-already-linked', '');
    }
    const result = await linkWithPopup(user, googleProvider());
    return finishLink(user, result.user, 'Đã liên kết Google.');
  };
}

export async function linkPassword(
  user: Account,
  password: string,
  signal: AbortSignal,
  onStage: (stage: PasswordLinkStage) => void,
) {
  const email = requireVerifiedUser(user);
  return runPasswordLink({
    uid: user.uid,
    signal,
    onStage,
    reauthenticate: async () => {
      const { user: reauthenticated } = await reauthenticateWithPopup(user, googleProvider());
      if (reauthenticated.uid !== user.uid) throw new FirebaseError('auth/user-mismatch', '');
    },
    link: async () => {
      if (requireVerifiedUser(user) !== email) {
        throw new FirebaseError('auth/session-changed', '');
      }
      const result = await linkWithCredential(user, EmailAuthProvider.credential(email, password));
      return finishLink(user, result.user, 'Đã liên kết Email/Mật khẩu.');
    },
  });
}

function finishLink(user: Account, linkedUser: User, message: string) {
  if (user.uid !== linkedUser.uid) throw new FirebaseError('auth/link-uid-mismatch', '');
  requireCurrentUser(user);
  return message;
}

function errorCode(error: unknown): string | undefined {
  return error instanceof FirebaseError ? error.code : undefined;
}

export function authErrorMessage(error: unknown, linking = false): string {
  switch (errorCode(error)) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
    case 'auth/user-disabled':
      return 'Thông tin xác thực không hợp lệ. Vui lòng kiểm tra và thử lại.';
    case 'auth/email-already-in-use':
      return linking
        ? 'Thông tin đăng nhập đang thuộc tài khoản khác. Đã dừng liên kết.'
        : 'Không thể đăng ký. Thử đăng nhập hoặc yêu cầu đặt lại mật khẩu.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Mật khẩu chưa đáp ứng yêu cầu. Hãy chọn mật khẩu mạnh hơn.';
    case 'auth/account-exists-with-different-credential':
    case 'auth/credential-already-in-use':
      return linking
        ? 'Phương thức đăng nhập đang thuộc tài khoản khác. Đã dừng liên kết.'
        : 'Không thể đăng nhập bằng Google. Hãy đăng nhập bằng phương thức đã dùng và liên kết trong Cài đặt.';
    case 'auth/provider-already-linked':
      return 'Phương thức này đã được liên kết.';
    case 'auth/user-mismatch':
      return 'Hãy chọn đúng tài khoản Google đã liên kết với tài khoản hiện tại.';
    case 'auth/link-uid-mismatch':
    case 'auth/session-changed':
      return 'Phiên tài khoản đã thay đổi. Vui lòng kiểm tra tài khoản hiện tại.';
    case 'auth/popup-blocked':
      return 'Trình duyệt đã chặn cửa sổ Google. Hãy cho phép cửa sổ bật lên rồi thử lại.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Đã đóng cửa sổ Google. Bạn có thể thử lại.';
    case 'auth/password-link-cancelled':
      return 'Đã dừng liên kết. Bạn có thể đóng cửa sổ Google nếu còn mở.';
    case 'auth/password-link-google-timeout':
      return 'Google chưa trả kết quả xác thực. Hãy đóng cửa sổ Google và thử lại.';
    case 'auth/password-link-in-progress':
      return 'Một yêu cầu liên kết đang xử lý cho tài khoản này. Hãy kiểm tra lại sau.';
    case 'auth/password-link-email-exists':
      return 'Firebase từ chối liên kết vì email đã tồn tại. Hãy kiểm tra phương thức đăng nhập của tài khoản hiện tại.';
    case 'auth/password-link-unconfirmed':
      return 'Chưa xác nhận được kết quả liên kết. Hãy tải lại trang và kiểm tra phương thức đăng nhập trước khi thử lại.';
    case 'auth/unauthorized-domain':
      return 'Tên miền này chưa được phép dùng Google trên Firebase DEV.';
    case 'auth/web-storage-unsupported':
      return 'Trình duyệt đang chặn bộ nhớ cần cho đăng nhập. Hãy mở ứng dụng trong một trình duyệt hỗ trợ.';
    case 'auth/operation-not-allowed':
      return 'Phương thức này chưa được bật hoặc không được phép trên Firebase DEV.';
    case 'auth/too-many-requests':
      return 'Có quá nhiều yêu cầu. Vui lòng thử lại sau.';
    case 'auth/network-request-failed':
      return 'Không kết nối được với Firebase. Kiểm tra mạng rồi thử lại.';
    case 'auth/requires-recent-login':
    case 'auth/user-token-expired':
      return 'Cần xác thực lại để tiếp tục.';
    case 'auth/unverified-email':
    case 'auth/verification-pending':
      return 'Chưa xác nhận được trạng thái xác minh email. Vui lòng thử lại.';
    case 'auth/verification-mail-failed':
      return 'Đã tạo tài khoản. Chưa gửi được email xác minh. Hãy chọn Gửi lại email.';
    default:
      return 'Không thể hoàn tất yêu cầu. Vui lòng thử lại.';
  }
}
