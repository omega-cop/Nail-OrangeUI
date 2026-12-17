import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { bookingPushKinds, enableDevPush, prepareDevPush, revokeDevPush, setBookingPushPreference,
  supportsDevPush, testDevPush, type BookingPushKind } from '../lib/pushDev';

const labels: Record<BookingPushKind, string> = {
  BOOKING_CREATED: 'Lịch hẹn mới',
  BOOKING_REMINDER_24H: 'Nhắc trước 24 tiếng',
  BOOKING_REMINDER_2H: 'Nhắc trước 2 tiếng',
};

export default function DevPushSettings({ account }: { account: Pick<User, 'uid' | 'getIdToken'> }) {
  const supported = supportsDevPush();
  const [device, setDevice] = useState<Awaited<ReturnType<typeof prepareDevPush>>>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!supported) return;
    let active = true;
    void prepareDevPush(account).then(value => { if (active) setDevice(value); })
      .catch(() => { if (active) setNotice('Chưa tải được cài đặt thông báo DEV. Hãy mở lại mục này.'); });
    return () => { active = false; };
  }, [account, supported]);

  async function run(action: 'enable' | 'disable' | 'test') {
    if (!device || busy) return;
    setBusy(true);
    setNotice('');
    try {
      if (action === 'enable') await enableDevPush(account, device);
      else if (action === 'disable') await revokeDevPush(account);
      else {
        await testDevPush(account, device);
        setNotice('Dịch vụ push đã nhận yêu cầu gửi thử.');
      }
      if (action !== 'test') setDevice(await prepareDevPush(account));
    } catch (error) {
      const status = error instanceof Error ? error.message : '';
      if (status === '410') {
        setDevice(undefined);
        try {
          await revokeDevPush(account);
          setDevice(await prepareDevPush(account));
        } catch {
          setNotice('Đăng ký đã hết hạn. Hãy mở lại mục Thông báo DEV để thử lại.');
          return;
        }
      } else if (status === '404') {
        setDevice({ ...device, enabled: false });
      }
      setNotice(status === '429' ? 'Vui lòng chờ một phút giữa các lần gửi thử.'
        : status === '410' || status === '404' ? 'Đăng ký đã hết hạn. Hãy bật lại thông báo.'
        : Notification.permission === 'denied' ? 'Thông báo đang bị chặn trong cài đặt thiết bị.'
        : 'Chưa thực hiện được thao tác. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(kind: BookingPushKind, enabled: boolean) {
    if (!device?.enabled || busy) return;
    setBusy(true);
    setNotice('');
    try {
      const preferences = await setBookingPushPreference(account, device.binding, kind, enabled);
      setDevice({ ...device, preferences });
    } catch {
      setNotice('Chưa lưu được tùy chọn thông báo. Hãy thử lại.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="border-t border-divider py-2" aria-label="Thông báo DEV">
    <h3 className="px-2 text-sm font-bold">Thông báo DEV</h3>
    {supported ? <div className="mt-1 flex flex-wrap gap-2">
      <button type="button" className="ui-button ui-button--secondary" disabled={!device || busy}
        onClick={() => void run(device?.enabled ? 'disable' : 'enable')}>
        {device?.enabled ? 'Tắt thông báo' : 'Bật thông báo'}
      </button>
      <button type="button" className="ui-button ui-button--secondary" disabled={!device?.enabled || busy}
        onClick={() => void run('test')}>Gửi thông báo thử</button>
    </div> : <p className="px-2 text-sm">Trên iPhone, hãy thêm app vào Màn hình chính rồi mở từ biểu tượng app.</p>}
    {device?.enabled && <fieldset className="mt-2 px-2" disabled={busy} aria-label="Loại thông báo lịch hẹn">
      {bookingPushKinds.map(kind => <label key={kind} className="flex min-h-11 items-center gap-2 text-sm">
        <input type="checkbox" checked={device.preferences.includes(kind)}
          onChange={event => void toggle(kind, event.currentTarget.checked)} />
        {labels[kind]}
      </label>)}
    </fieldset>}
    {notice && <p className="px-2 pt-1 text-sm" role="status">{notice}</p>}
  </section>;
}
