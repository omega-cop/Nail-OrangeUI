import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import App from '../App';
import BrandLogo from './BrandLogo';
import ManicureLoading from './ManicureLoading';
import { usingCloudData, usingDataEmulator, usingProduction, usingStaging } from '../lib/firebase';
import { SessionDraftContext } from '../hooks/useSessionDraft';
import { useUpdateBlocker } from '../lib/pwaUpdate';
import { listenForBookingPush } from '../lib/pushDev';
import {
  authErrorMessage,
  linkPassword,
  prepareGoogleLink,
  refreshVerification,
  registerByEmail,
  requestPasswordReset,
  resendVerification,
  signInByEmail,
  signInByGoogle,
  signOutAccount,
  watchAuthSession,
  type Account,
  type AuthSession,
} from '../lib/auth';
import type { PasswordLinkStage } from '../lib/passwordLink';

const cardStyle = 'w-full max-w-sm rounded-3xl border border-border bg-surface p-6 shadow-floating sm:p-8';
const inputStyle = 'mt-1 w-full rounded-2xl border border-control bg-background px-4 py-3 focus:outline-none focus:ring-2 focus:ring-focus';
const primaryButton = 'w-full ui-button ui-button--primary';
const secondaryButton = 'w-full ui-button ui-button--secondary';
const textButton = 'text-sm font-semibold text-primary hover:underline disabled:opacity-50';
type Notice = { text: string; error?: boolean };
type RunAction = (action: () => Promise<void | string>, linking?: boolean) => Promise<boolean>;

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <section className={cardStyle} aria-labelledby="auth-title">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
          <BrandLogo size={96} />
          {usingDataEmulator && <span className="emulator-indicator">Firebase Emulator</span>}
          {usingStaging && <span className="staging-indicator">DEV · Staging</span>}
        </div>
        <h1 id="auth-title" className="mb-5 text-2xl font-bold text-text-main">{title}</h1>
        {children}
      </section>
    </main>
  );
}

function AuthNotice({ notice, busy }: { notice: Notice | null; busy: boolean }) {
  if (busy) return <p role="status" className="mt-4 text-sm text-text-main">Đang xử lý…</p>;
  if (!notice) return null;
  return (
    <p role={notice.error ? 'alert' : 'status'} className={`mt-4 text-sm ${notice.error ? 'text-error' : 'text-success'}`}>
      {notice.text}
    </p>
  );
}

type AuthActions = { busy: boolean; notice: Notice | null; run: RunAction; clearNotice: () => void };

function SignInScreen({ busy, notice, run, clearNotice }: AuthActions) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(true);
  const title = mode === 'reset' ? 'Quên mật khẩu' : mode === 'register' ? 'Đăng ký' : 'Đăng nhập';

  function changeMode(next: typeof mode) {
    clearNotice();
    setMode(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    form.reset();
    const address = email.trim();
    if (mode === 'reset') {
      void run(() => requestPasswordReset(address));
    } else if (mode === 'register') {
      void run(() => registerByEmail(address, password, remember));
    } else {
      void run(() => signInByEmail(address, password, remember));
    }
  }

  return (
    <AuthCard title={title}>
      <form key={mode} onSubmit={submit}>
        <fieldset disabled={busy} className="space-y-4">
          <label className="block text-sm font-medium">
            Email
            <input type="email" name="email" autoComplete="username" required maxLength={254}
              value={email} onChange={event => setEmail(event.target.value)} className={inputStyle} />
          </label>
          {mode !== 'reset' && (
            <>
              <label className="block text-sm font-medium">
                Mật khẩu
                <input type="password" name="password" required minLength={mode === 'register' ? 6 : undefined}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'} className={inputStyle} />
              </label>
              <label className="flex items-start gap-2 text-sm text-text-main">
                <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}
                  className="control-checkbox mt-0.5 h-4 w-4 accent-primary" />
                Ghi nhớ trên thiết bị tin cậy
              </label>
            </>
          )}
          <button className={primaryButton} type="submit">{mode === 'reset' ? 'Gửi liên kết đặt lại' : title}</button>
          {mode === 'login' && (
            <button className={secondaryButton} type="button" onClick={() => void run(() => signInByGoogle(remember))}>
              Đăng nhập bằng Google
            </button>
          )}
        </fieldset>
      </form>
      <AuthNotice notice={notice} busy={busy} />
      <div className="mt-5 flex flex-wrap justify-between gap-3">
        {mode === 'login' ? (
          <>
            {!usingStaging && !usingProduction && (
              <button className={textButton} disabled={busy} onClick={() => changeMode('register')}>Tạo tài khoản</button>
            )}
            <button className={textButton} disabled={busy} onClick={() => changeMode('reset')}>Quên mật khẩu?</button>
          </>
        ) : (
          <button className={textButton} disabled={busy} onClick={() => changeMode('login')}>Về đăng nhập</button>
        )}
      </div>
    </AuthCard>
  );
}

function VerifyScreen({ user, unavailable, busy, notice, run, retry, logout }: AuthActions & {
  user: Account; unavailable: boolean; retry?: () => void; logout?: () => void;
}) {
  return (
    <AuthCard title={unavailable ? 'Kiểm tra phiên đăng nhập' : 'Xác minh email'}>
      <p className="mb-4 break-words text-sm text-text-main">
        {unavailable
          ? 'Cần kiểm tra phiên. Kết nối mạng rồi thử lại hoặc đăng nhập lại.'
          : <>Mở liên kết gửi đến <strong>{user.email}</strong>, sau đó quay lại để kiểm tra.</>}
      </p>
      <fieldset disabled={busy} className="space-y-3">
        <button className={primaryButton} onClick={retry ?? (() => void run(() => refreshVerification(user)))}>
          {unavailable ? 'Thử lại' : 'Tôi đã xác minh'}
        </button>
        {!unavailable && (
          <button className={secondaryButton} onClick={() => void run(() => resendVerification(user))}>Gửi lại email</button>
        )}
        <button className={textButton} onClick={logout ?? (() => void run(() => signOutAccount(user)))}>Đăng xuất</button>
      </fieldset>
      <AuthNotice notice={notice} busy={busy} />
    </AuthCard>
  );
}

function usePasswordLink(user: Account) {
  const active = useRef<AbortController | null>(null);
  const [stage, setStage] = useState<PasswordLinkStage | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => () => {
    const attempt = active.current;
    active.current = null;
    attempt?.abort();
  }, []);

  async function start(password: string) {
    if (active.current) return false;
    const attempt = new AbortController();
    active.current = attempt;
    setNotice(null);
    setStage('reauthenticating');
    try {
      const text = await linkPassword(user, password, attempt.signal, next => {
        if (active.current === attempt) setStage(next);
      });
      if (active.current !== attempt) return false;
      setNotice({ text });
      return true;
    } catch (error) {
      if (active.current === attempt) setNotice({ text: authErrorMessage(error, true), error: true });
      return false;
    } finally {
      if (active.current === attempt) {
        active.current = null;
        setStage(null);
      }
    }
  }

  return {
    stage,
    notice,
    start,
    cancel: () => active.current?.abort(),
    clearNotice: () => setNotice(null),
  };
}

function AccountDialog({ user, close, busy, notice, run, clearNotice, passwordLink, logout }: AuthActions & {
  logout: () => void;
  user: Account;
  close: () => void;
  passwordLink: ReturnType<typeof usePasswordLink>;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'google' | 'password' | null>(null);
  const [continueGoogleLink, setContinueGoogleLink] = useState<(() => Promise<string>) | null>(null);
  const hasGoogle = user.providerData.some(provider => provider.providerId === 'google.com');
  const hasPassword = user.providerData.some(provider => provider.providerId === 'password');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  function changeMode(next: typeof mode) {
    clearNotice();
    passwordLink.clearNotice();
    setContinueGoogleLink(null);
    setMode(next);
  }

  function confirmLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const password = String(new FormData(form).get('password') ?? '');
    form.reset();
    if (mode === 'google') {
      void run(async () => {
        const proceed = await prepareGoogleLink(user, password);
        setContinueGoogleLink(() => proceed);
      }, true);
    } else if (mode === 'password') {
      void passwordLink.start(password).then(success => {
        if (success) setMode(null);
      });
    }
  }

  return (
    <dialog ref={dialogRef} aria-labelledby="account-title"
      onCancel={event => { event.preventDefault(); if (!busy) close(); }}
      className={`${cardStyle} m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] backdrop:bg-overlay/30`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="account-title" className="text-xl font-bold">Tài khoản</h2>
        <button className={textButton} disabled={busy} onClick={close}>Đóng</button>
      </div>
      <p className="break-words text-sm font-semibold">{user.email}</p>
      <ul className="my-4 space-y-1 text-sm text-text-main" aria-label="Phương thức đăng nhập">
        <li>Email/Mật khẩu · {hasPassword ? 'Đã liên kết' : 'Chưa liên kết'}</li>
        <li>Google · {hasGoogle ? 'Đã liên kết' : 'Chưa liên kết'}</li>
      </ul>

      <fieldset disabled={busy || passwordLink.stage !== null} className="space-y-3">
        {!mode && hasPassword && !hasGoogle && (
          <button className={secondaryButton} onClick={() => changeMode('google')}>Liên kết Google</button>
        )}
        {!mode && hasGoogle && !hasPassword && (
          <button className={secondaryButton} onClick={() => changeMode('password')}>Thêm Email/Mật khẩu</button>
        )}
        {mode && (
          <>
            {continueGoogleLink ? (
              <>
                <p className="text-sm text-text-main">Chọn tài khoản Google để thêm vào tài khoản hiện tại.</p>
                <button className={primaryButton} onClick={() => {
                  setContinueGoogleLink(null);
                  void run(continueGoogleLink, true).then(success => { if (success) setMode(null); });
                }}>Xác nhận liên kết Google</button>
              </>
            ) : (
              <form onSubmit={confirmLink} className="space-y-3">
                <label className="block text-sm font-medium">
                  {mode === 'google' ? 'Mật khẩu hiện tại' : 'Mật khẩu mới'}
                  <input name="password" type="password" required minLength={mode === 'password' ? 6 : undefined}
                    autoComplete={mode === 'google' ? 'current-password' : 'new-password'} className={inputStyle} />
                </label>
                <button className={primaryButton} type="submit">
                  {mode === 'google' ? 'Xác thực mật khẩu' : 'Xác thực với Google và liên kết'}
                </button>
              </form>
            )}
            {!passwordLink.stage && (
              <button className={textButton} onClick={() => changeMode(null)}>Hủy thao tác</button>
            )}
          </>
        )}
        {!mode && (
          <button className={secondaryButton} onClick={logout}>Đăng xuất</button>
        )}
      </fieldset>
      {passwordLink.stage === 'reauthenticating' && (
        <button className={`${textButton} mt-3`} onClick={passwordLink.cancel}>Hủy thao tác</button>
      )}
      {passwordLink.stage === 'waiting-for-firebase' ? (
        <p role="status" className="mt-4 text-sm text-text-main">
          Firebase đang xác nhận liên kết. Bạn có thể đóng hộp thoại và kiểm tra lại sau.
        </p>
      ) : (
        <AuthNotice notice={passwordLink.notice ?? notice} busy={busy || passwordLink.stage !== null} />
      )}
    </dialog>
  );
}

function SignedInApp({ user, locked, retry, ...actions }: AuthActions & {
  user: Account; locked: boolean; retry: () => void;
}) {
  const [accountOpen, setAccountOpen] = useState(false);
  const passwordLink = usePasswordLink(user);
  const drafts = useRef(new Set<symbol>());
  const leaving = useRef(false);
  const [draftContext] = useState(() => {
    const activeDrafts = new Set<symbol>();
    return { activeDrafts, register(key: symbol, dirty: boolean, active: boolean) {
      if (dirty) drafts.current.add(key);
      else drafts.current.delete(key);
      if (active) activeDrafts.add(key);
      else activeDrafts.delete(key);
    } };
  });
  useUpdateBlocker(() => drafts.current.size > 0 || draftContext.activeDrafts.size > 0
    || passwordLink.stage !== null || leaving.current);
  useEffect(() => {
    if (!usingCloudData) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (!drafts.current.size || leaving.current) return;
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  function logout() {
    if (usingCloudData && drafts.current.size && !window.confirm('Có bản nháp hoặc lượt lưu chưa rõ kết quả. Bạn vẫn muốn đăng xuất?')) return;
    leaving.current = true;
    void actions.run(() => signOutAccount(user)).then(() => { leaving.current = false; });
  }
  function openAccount() {
    actions.clearNotice();
    setAccountOpen(true);
  }
  function closeAccount() {
    if (passwordLink.stage === 'reauthenticating') passwordLink.cancel();
    setAccountOpen(false);
  }
  return (
    <SessionDraftContext.Provider value={draftContext}>
      <div hidden={locked}>
        <App uid={user.uid} onOpenAccount={openAccount} sessionLocked={locked} account={{
          email: user.email,
          hasGoogle: user.providerData.some(provider => provider.providerId === 'google.com'),
          googlePhotoUrl: user.providerData.find(provider => provider.providerId === 'google.com')?.photoURL,
          hasPassword: user.providerData.some(provider => provider.providerId === 'password'),
          pushAccount: __NAIL_PUSH_DEV_ORIGIN__ ? user : undefined,
          busy: actions.busy,
          notice: actions.notice,
          clearNotice: actions.clearNotice,
          logout,
        }} />
        {!locked && accountOpen && <AccountDialog user={user} {...actions} close={closeAccount}
          passwordLink={passwordLink} logout={logout} />}
      </div>
      {locked && <VerifyScreen user={user} unavailable {...actions} retry={retry} logout={logout} />}
    </SessionDraftContext.Provider>
  );
}

export default function AuthGate() {
  useEffect(listenForBookingPush, []);
  const [session, setSession] = useState<AuthSession>({ status: 'restoring' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const running = useRef(false);
  const retry = useRef(async () => {});
  const workspaceUser = useRef<Account | null>(null);
  const observedSession = useRef<AuthSession>(session);
  useUpdateBlocker(() => running.current || observedSession.current.status === 'restoring');

  useEffect(() => watchAuthSession(next => {
    observedSession.current = next;
    if (next.status === 'restoring' || next.status === 'signed-out') setNotice(null);
    setSession(next);
  }, retry), []);

  const run: RunAction = async (action, linking) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setNotice(null);
    const owner = 'user' in session ? session.user : null;
    const stillCurrent = () => !owner || ('user' in observedSession.current && observedSession.current.user === owner);
    try {
      const text = await action();
      if (!stillCurrent()) return false;
      if (text) setNotice({ text });
      return true;
    } catch (error) {
      if (stillCurrent()) setNotice({ text: authErrorMessage(error, linking), error: true });
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const actions: AuthActions = { busy, notice, run, clearNotice: () => setNotice(null) };
  if (session.status !== 'unavailable') {
    workspaceUser.current = session.status === 'signed-in' && session.verified && session.workspaceAllowed
      ? session.user : null;
  }
  if (session.status === 'restoring') {
    return <ManicureLoading message="Đang khôi phục phiên…" />;
  }
  if (session.status === 'signed-out') return <SignInScreen {...actions} />;
  const retrySession = () => void run(retry.current);
  if (usingCloudData && session.status === 'unavailable' && workspaceUser.current === session.user) {
    return <SignedInApp key={session.user.uid} user={session.user} locked retry={retrySession} {...actions} />;
  }
  if (session.status === 'unavailable' || !session.verified) {
    return <VerifyScreen user={session.user} unavailable={session.status === 'unavailable'}
      retry={usingCloudData && session.status === 'unavailable' ? retrySession : undefined} {...actions} />;
  }
  if (!session.workspaceAllowed) {
    return (
      <AuthCard title={usingProduction ? 'Chưa có quyền truy cập' : 'Chưa có quyền thử nghiệm'}>
        <p className="mb-4 text-sm text-text-main">
          Nhờ quản trị viên cấp quyền cho tài khoản này. Sau khi được cấp, chọn Kiểm tra lại quyền.
        </p>
        <fieldset disabled={busy} className="space-y-3">
          <button className={primaryButton} onClick={retrySession}>Kiểm tra lại quyền</button>
          <button className={textButton} onClick={() => void run(() => signOutAccount(session.user))}>Đăng xuất</button>
        </fieldset>
        <AuthNotice notice={notice} busy={busy} />
      </AuthCard>
    );
  }

  return <SignedInApp key={session.user.uid} user={session.user} locked={false} retry={retrySession} {...actions} />;
}
