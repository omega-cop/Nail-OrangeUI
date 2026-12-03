import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import App from '../App';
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

const cardStyle = 'w-full max-w-sm rounded-3xl border border-pink-100 bg-white p-6 shadow-floating sm:p-8';
const inputStyle = 'mt-1 w-full rounded-2xl border border-gray-200 bg-gray-50 px-4 py-3 focus:outline-none focus:ring-2 focus:ring-pink-500';
const primaryButton = 'w-full rounded-2xl bg-fuchsia-700 px-4 py-3 font-semibold text-white hover:bg-fuchsia-800 disabled:opacity-50';
const secondaryButton = 'w-full rounded-2xl border border-gray-200 px-4 py-3 font-semibold hover:bg-pink-50 disabled:opacity-50';
const textButton = 'text-sm font-semibold text-fuchsia-800 hover:underline disabled:opacity-50';
type Notice = { text: string; error?: boolean };
type RunAction = (action: () => Promise<void | string>, linking?: boolean) => Promise<boolean>;

function AuthCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="grid min-h-screen place-items-center p-4">
      <section className={cardStyle} aria-labelledby="auth-title">
        <p className="mb-1 text-sm font-semibold text-fuchsia-800">Nail Spa</p>
        <h1 id="auth-title" className="mb-5 text-2xl font-bold text-text-main">{title}</h1>
        {children}
      </section>
    </main>
  );
}

function AuthNotice({ notice, busy }: { notice: Notice | null; busy: boolean }) {
  if (busy) return <p role="status" className="mt-4 text-sm text-gray-700">Đang xử lý…</p>;
  if (!notice) return null;
  return (
    <p role={notice.error ? 'alert' : 'status'} className={`mt-4 text-sm ${notice.error ? 'text-red-700' : 'text-gray-700'}`}>
      {notice.text}
    </p>
  );
}

type AuthActions = { busy: boolean; notice: Notice | null; run: RunAction; clearNotice: () => void };

function SignInScreen({ busy, notice, run, clearNotice }: AuthActions) {
  const [mode, setMode] = useState<'login' | 'register' | 'reset'>('login');
  const [email, setEmail] = useState('');
  const [remember, setRemember] = useState(false);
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
              <label className="flex items-start gap-2 text-sm text-gray-700">
                <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-fuchsia-700" />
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
            <button className={textButton} disabled={busy} onClick={() => changeMode('register')}>Tạo tài khoản</button>
            <button className={textButton} disabled={busy} onClick={() => changeMode('reset')}>Quên mật khẩu?</button>
          </>
        ) : (
          <button className={textButton} disabled={busy} onClick={() => changeMode('login')}>Về đăng nhập</button>
        )}
      </div>
    </AuthCard>
  );
}

function VerifyScreen({ user, unavailable, busy, notice, run }: AuthActions & { user: Account; unavailable: boolean }) {
  return (
    <AuthCard title={unavailable ? 'Kiểm tra phiên đăng nhập' : 'Xác minh email'}>
      <p className="mb-4 break-words text-sm text-gray-700">
        {unavailable
          ? 'Phiên chưa tải được. Kiểm tra mạng rồi thử lại.'
          : <>Mở liên kết gửi đến <strong>{user.email}</strong>, sau đó quay lại để kiểm tra.</>}
      </p>
      <fieldset disabled={busy} className="space-y-3">
        <button className={primaryButton} onClick={() => void run(() => refreshVerification(user))}>
          {unavailable ? 'Thử lại' : 'Tôi đã xác minh'}
        </button>
        {!unavailable && (
          <button className={secondaryButton} onClick={() => void run(() => resendVerification(user))}>Gửi lại email</button>
        )}
        <button className={textButton} onClick={() => void run(() => signOutAccount(user))}>Đăng xuất</button>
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

function AccountDialog({ user, close, busy, notice, run, clearNotice, passwordLink }: AuthActions & {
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
      className={`${cardStyle} m-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] backdrop:bg-black/30`}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="account-title" className="text-xl font-bold">Tài khoản</h2>
        <button className={textButton} disabled={busy} onClick={close}>Đóng</button>
      </div>
      <p className="break-words text-sm font-semibold">{user.email}</p>
      <ul className="my-4 space-y-1 text-sm text-gray-700" aria-label="Phương thức đăng nhập">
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
                <p className="text-sm text-gray-700">Chọn tài khoản Google để thêm vào tài khoản hiện tại.</p>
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
          <button className={secondaryButton} onClick={() => void run(() => signOutAccount(user))}>Đăng xuất</button>
        )}
      </fieldset>
      {passwordLink.stage === 'reauthenticating' && (
        <button className={`${textButton} mt-3`} onClick={passwordLink.cancel}>Hủy thao tác</button>
      )}
      {passwordLink.stage === 'waiting-for-firebase' ? (
        <p role="status" className="mt-4 text-sm text-gray-700">
          Firebase đang xác nhận liên kết. Bạn có thể đóng hộp thoại và kiểm tra lại sau.
        </p>
      ) : (
        <AuthNotice notice={passwordLink.notice ?? notice} busy={busy || passwordLink.stage !== null} />
      )}
    </dialog>
  );
}

function SignedInApp({ user, ...actions }: AuthActions & { user: Account }) {
  const [accountOpen, setAccountOpen] = useState(false);
  const passwordLink = usePasswordLink(user);
  function openAccount() {
    actions.clearNotice();
    setAccountOpen(true);
  }
  function closeAccount() {
    if (passwordLink.stage === 'reauthenticating') passwordLink.cancel();
    setAccountOpen(false);
  }
  return (
    <>
      <App uid={user.uid} onOpenAccount={openAccount} />
      {accountOpen && <AccountDialog user={user} {...actions} close={closeAccount} passwordLink={passwordLink} />}
    </>
  );
}

export default function AuthGate() {
  const [session, setSession] = useState<AuthSession>({ status: 'restoring' });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const running = useRef(false);

  useEffect(() => watchAuthSession(setSession), []);

  const run: RunAction = async (action, linking) => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setNotice(null);
    try {
      const text = await action();
      if (text) setNotice({ text });
      return true;
    } catch (error) {
      setNotice({ text: authErrorMessage(error, linking), error: true });
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const actions: AuthActions = { busy, notice, run, clearNotice: () => setNotice(null) };
  if (session.status === 'restoring') {
    return <AuthCard title="Đang khôi phục phiên"><p role="status" className="text-sm text-gray-700">Vui lòng chờ…</p></AuthCard>;
  }
  if (session.status === 'signed-out') return <SignInScreen {...actions} />;
  if (session.status === 'unavailable' || !session.verified) {
    return <VerifyScreen user={session.user} unavailable={session.status === 'unavailable'} {...actions} />;
  }

  return <SignedInApp key={session.user.uid} user={session.user} {...actions} />;
}
