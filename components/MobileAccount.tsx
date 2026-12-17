import { useEffect, useRef, useState } from 'react';
import { accountStorageKey } from '../lib/accountStorage';
import type { User } from 'firebase/auth';
import DevPushSettings from './DevPushSettings';
import { ArrowRightOnRectangleIcon, CheckIcon, ChevronLeftIcon, CloudArrowDownIcon, PencilIcon, SwatchIcon, UsersIcon, XMarkIcon } from './icons';

const avatars = [
  { id: 'woman-01', name: 'Nữ 01 · Tóc đen dài', image: new URL('../assets/avatars/woman-01.webp', import.meta.url).href },
  { id: 'woman-02', name: 'Nữ 02 · Tóc bob, đeo kính', image: new URL('../assets/avatars/woman-02.webp', import.meta.url).href },
  { id: 'woman-03', name: 'Nữ 03 · Tóc búi', image: new URL('../assets/avatars/woman-03.webp', import.meta.url).href },
  { id: 'man-01', name: 'Nam 01 · Tóc đen rẽ ngôi', image: new URL('../assets/avatars/man-01.webp', import.meta.url).href },
  { id: 'man-02', name: 'Nam 02 · Tóc nâu, đeo kính', image: new URL('../assets/avatars/man-02.webp', import.meta.url).href },
  { id: 'man-03', name: 'Nam 03 · Tóc xoăn', image: new URL('../assets/avatars/man-03.webp', import.meta.url).href },
] as const;

type Avatar = typeof avatars[number];
type AvatarId = Avatar['id'] | 'google';

export interface MobileAccountDetails {
  email: string | null;
  hasGoogle: boolean;
  googlePhotoUrl?: string | null;
  hasPassword: boolean;
  pushAccount?: Pick<User, 'uid' | 'getIdToken'>;
  busy: boolean;
  notice: { text: string; error?: boolean } | null;
  clearNotice: () => void;
  logout: () => void;
}

interface Props {
  uid: string;
  account: MobileAccountDetails;
  buildId: string;
  onAccount: () => void;
  onBackup: () => void;
  onTemplate: () => void;
  onRename: () => void;
}

const iconButton = 'ui-button ui-button--icon';
const menuButton = 'w-full text-left ui-button ui-button--ghost ui-button--menu';

function Portrait({ image, size, onError }: { image: string; size: number; onError?: () => void }) {
  return <img src={image} alt="" width={size} height={size} referrerPolicy="no-referrer"
    onError={onError} className="shrink-0 rounded-full object-cover" />;
}

function googleImageUrl(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export default function MobileAccount({ uid, account, buildId, onAccount, onBackup, onTemplate, onRename }: Props) {
  const storageKey = accountStorageKey(uid, 'avatarId');
  const [saved, setSaved] = useState<AvatarId>(() => {
    try {
      const id = localStorage.getItem(storageKey);
      return id === 'google' ? id : avatars.find(avatar => avatar.id === id)?.id ?? avatars[0].id;
    } catch {
      return avatars[0].id;
    }
  });
  const [panel, setPanel] = useState<'account' | 'picker' | null>(null);
  const [draft, setDraft] = useState(saved);
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const [saveError, setSaveError] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const open = panel !== null;
  const username = account.email?.split('@')[0] || 'Tài khoản';
  const photo = account.hasGoogle ? googleImageUrl(account.googlePhotoUrl) : null;
  const googlePhoto = photo === failedPhoto ? null : photo;
  const selected = draft === 'google' && !googlePhoto ? avatars[0].id : draft;

  function portrait(id: AvatarId, size: number) {
    if (id === 'google' && googlePhoto) {
      return <Portrait image={googlePhoto} size={size} onError={() => setFailedPhoto(googlePhoto)} />;
    }
    return <Portrait image={(avatars.find(avatar => avatar.id === id) ?? avatars[0]).image} size={size} />;
  }

  useEffect(() => {
    if (!open || !dialog.current) return;
    const modal = dialog.current;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = 'hidden';
    modal.showModal();
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onResize = () => { if (desktop.matches) setPanel(null); };
    desktop.addEventListener('change', onResize);
    return () => {
      desktop.removeEventListener('change', onResize);
      root.style.overflow = previousOverflow;
      modal.close();
      trigger.current?.focus({ preventScroll: true });
    };
  }, [open]);

  useEffect(() => {
    if (panel) heading.current?.focus();
  }, [panel]);

  function openPicker() {
    setDraft(saved);
    setSaveError(false);
    setPanel('picker');
  }

  function saveAvatar() {
    try {
      localStorage.setItem(storageKey, selected);
      setSaved(selected);
      setPanel('account');
    } catch {
      setSaveError(true);
    }
  }

  function openExisting(action: () => void) {
    setPanel(null);
    action();
  }

  return (
    <>
      <button ref={trigger} type="button" className="flex min-h-11 min-w-0 max-w-full items-center gap-3 rounded-full text-left lg:hidden"
        aria-haspopup="dialog" aria-expanded={open} aria-label={`Mở tài khoản của ${username}`}
        onClick={() => { account.clearNotice(); setPanel('account'); }}>
        {portrait(saved, 44)}
        <span className="min-w-0">
          <span className="block text-xs font-medium leading-4">Chào,</span>
          <span className="block truncate text-lg font-bold leading-6">{username}</span>
        </span>
      </button>
      {panel && (
        <dialog ref={dialog} className="mobile-account-sheet" aria-labelledby="mobile-account-title"
          onCancel={event => { event.preventDefault(); setPanel(null); }}
          onClick={event => { if (event.target === event.currentTarget) setPanel(null); }}>
          <div className="mobile-account-content">
            <div aria-hidden="true" className="mx-auto h-1 w-9 rounded-full bg-control" />
            <div className="mt-1 flex items-center justify-between gap-2">
              {panel === 'picker' && (
                <button type="button" className={iconButton} aria-label="Quay lại tài khoản" onClick={() => setPanel('account')}>
                  <ChevronLeftIcon aria-hidden="true" className="size-5" />
                </button>
              )}
              <h2 ref={heading} tabIndex={-1} id="mobile-account-title" className="min-w-0 flex-1 text-xl font-bold outline-none">
                {panel === 'picker' ? 'Chọn avatar' : 'Tài khoản'}
              </h2>
              <button type="button" className={iconButton} aria-label="Đóng" onClick={() => setPanel(null)}>
                <XMarkIcon aria-hidden="true" className="size-5" />
              </button>
            </div>
            {panel === 'picker' ? (
              <>
                <div className="my-4 flex justify-center">{portrait(selected, 96)}</div>
                <div className="grid grid-cols-3 gap-2 sm:gap-3" role="group" aria-label="Avatar nhân vật">
                  {avatars.map(avatar => (
                    <button type="button" key={avatar.id} aria-label={avatar.name} aria-pressed={selected === avatar.id}
                      onClick={() => { setDraft(avatar.id); setSaveError(false); }}
                      className={`relative mx-auto flex size-[72px] items-center justify-center rounded-full border-2 ${selected === avatar.id ? 'border-primary bg-selected' : 'border-transparent hover:bg-secondary'}`}>
                      <Portrait image={avatar.image} size={56} />
                      {selected === avatar.id && <CheckIcon aria-hidden="true" className="absolute bottom-0 right-0 size-5 rounded-full bg-primary p-0.5 text-on-primary" />}
                    </button>
                  ))}
                </div>
                {googlePhoto && (
                  <button type="button" aria-pressed={selected === 'google'}
                    onClick={() => { setDraft('google'); setSaveError(false); }}
                    className={`mt-3 flex min-h-12 w-full items-center gap-2 rounded-xl border px-2 py-1 text-left text-sm font-semibold ${selected === 'google' ? 'border-primary bg-selected' : 'border-divider hover:bg-secondary'}`}>
                    {portrait('google', 32)}
                    <span className="flex-1">Ảnh đại diện Google</span>
                    <svg viewBox="0 0 48 48" className="size-4 shrink-0" aria-hidden="true">
                      <path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11a9.4 9.4 0 0 1-4.1 6.2l6.6 5.1c3.9-3.6 6.1-8.8 6.1-15z" />
                      <path fill="#34A853" d="M24 44c5.5 0 10.1-1.8 13.5-4.9l-6.6-5.1c-1.8 1.2-4.2 1.9-6.9 1.9-5.3 0-9.8-3.6-11.4-8.4l-6.8 5.3C9.2 39.6 16 44 24 44z" />
                      <path fill="#FBBC05" d="M12.6 27.5a12 12 0 0 1 0-7l-6.8-5.3a20 20 0 0 0 0 17.6z" />
                      <path fill="#EA4335" d="M24 12.1c3 0 5.7 1 7.8 3.1l5.9-5.9C34.1 6 29.5 4 24 4 16 4 9.2 8.4 5.8 15.2l6.8 5.3c1.6-4.8 6.1-8.4 11.4-8.4z" />
                    </svg>
                    {selected === 'google' && <CheckIcon aria-hidden="true" className="size-5 shrink-0 text-primary" />}
                  </button>
                )}
                {saveError && <p role="alert" className="mt-3 text-sm text-error">Chưa lưu được avatar. Hãy thử lại.</p>}
                <button type="button" onClick={saveAvatar}
                  className="mt-5 w-full ui-button ui-button--primary">Lưu thay đổi</button>
              </>
            ) : (
              <>
                <div className="my-3 flex flex-col items-center text-center">
                  {portrait(saved, 64)}
                  <button type="button" className="ui-button ui-button--ghost" onClick={openPicker}>Đổi avatar</button>
                  <p className="max-w-full break-all text-sm font-semibold">{account.email}</p>
                </div>
                <ul className="mb-3 grid gap-1 text-sm" aria-label="Phương thức đăng nhập">
                  {([['mật khẩu', account.hasPassword], ['Google', account.hasGoogle]] as const).map(([label, linked]) => (
                    <li key={label} className={`flex items-center gap-2 ${linked ? 'text-success' : 'text-muted-strong'}`}>
                      {linked ? <CheckIcon className="size-4 shrink-0" aria-hidden="true" /> : <span className="size-4 shrink-0 text-center" aria-hidden="true">–</span>}
                      {linked ? 'Đã liên kết' : 'Chưa liên kết'} {label}
                    </li>
                  ))}
                </ul>
                <div className="border-t border-divider py-1">
                  {(!account.hasGoogle || !account.hasPassword) && (
                    <button type="button" className={menuButton} onClick={() => openExisting(onAccount)}>
                      <UsersIcon aria-hidden="true" className="size-5 text-primary" /> Quản lý liên kết
                    </button>
                  )}
                  <button type="button" className={menuButton} onClick={() => openExisting(onBackup)}><CloudArrowDownIcon aria-hidden="true" className="size-5 text-primary" /> Sao lưu dữ liệu</button>
                  <button type="button" className={menuButton} onClick={() => openExisting(onTemplate)}><SwatchIcon aria-hidden="true" className="size-5 text-primary" /> Mẫu hóa đơn</button>
                  <button type="button" className={menuButton} onClick={() => openExisting(onRename)}><PencilIcon aria-hidden="true" className="size-5 text-primary" /> Đổi tên tiệm</button>
                </div>
                {__NAIL_PUSH_DEV_ORIGIN__ && account.pushAccount && <DevPushSettings account={account.pushAccount} />}
                <div className="border-t border-divider pt-1">
                  <button type="button" disabled={account.busy} className={`${menuButton} ui-button--danger-ghost`} onClick={account.logout}>
                    <ArrowRightOnRectangleIcon aria-hidden="true" className="size-5" /> Đăng xuất
                  </button>
                  {account.busy ? <p role="status" className="text-sm text-muted-strong">Đang xử lý…</p> : account.notice && (
                    <p role={account.notice.error ? 'alert' : 'status'} className={account.notice.error ? 'text-sm text-error' : 'text-sm text-success'}>{account.notice.text}</p>
                  )}
                  <p className="px-2 pt-1 text-xs text-muted-strong">Phiên bản {buildId}</p>
                </div>
              </>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
