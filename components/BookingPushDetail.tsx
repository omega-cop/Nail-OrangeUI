import Icon3D from './Icon3D';
import { useEffect, useId, useRef, useState } from 'react';
import type { FirestoreV2Repository } from '../lib/data/firestoreRepositoryV2';
import { businessDate, businessTime } from '../lib/data/businessDates';
import type { Booking } from '../types';

export default function BookingPushDetail({ uid, repository }: { uid: string; repository: FirestoreV2Repository }) {
  const [booking, setBooking] = useState<Booking | null>();
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const showing = booking !== undefined;

  useEffect(() => {
    let sequence = 0;
    async function open() {
      const hash = location.hash;
      const params = new URLSearchParams(hash.slice(1));
      const id = params.get('booking');
      if (!id || !params.has('owner')) return;
      const request = ++sequence;
      function clearLink() {
        if (location.hash === hash) history.replaceState(history.state, '', location.pathname + location.search);
      }
      if (params.get('owner') !== uid || !/^[\w.-]{1,128}$/.test(id) || id === '.' || id === '..') {
        clearLink();
        setBooking(undefined);
        return;
      }
      try {
        const row = await repository.readOne('bookings', id);
        const result = row ? await repository.detail('bookings', row) : null;
        if (request === sequence) { clearLink(); setBooking(result); }
      } catch {
        if (request === sequence) { clearLink(); setBooking(null); }
      }
    }
    function onHash() { void open(); }
    window.addEventListener('hashchange', onHash);
    onHash();
    return () => { sequence++; window.removeEventListener('hashchange', onHash); };
  }, [uid, repository]);

  useEffect(() => {
    if (showing && !dialog.current?.open) dialog.current?.showModal();
  }, [showing]);

  if (!showing) return null;
  return <dialog ref={dialog} aria-labelledby={title} onClose={() => setBooking(undefined)}
    className="m-auto max-h-[80dvh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-panel bg-surface p-5 text-text-main backdrop:bg-overlay/60">
    <div className="mb-3 flex items-center justify-between gap-3">
      <h2 id={title} className="text-lg font-bold">Chi tiết lịch hẹn</h2>
      <button type="button" className="ui-button ui-button--secondary" onClick={() => dialog.current?.close()}>Đóng</button>
    </div>
    <Icon3D name="booking" size={64} className="mx-auto mb-3" />
    {booking ? <>
      <p className="font-semibold">{booking.customerName}</p>
      <time dateTime={booking.date} className="text-sm text-muted-strong">
        {businessTime(booking.date)} · {businessDate(booking.date).split('-').reverse().join('/')}
      </time>
      <ul className="mt-3 list-inside list-disc text-sm">
        {booking.items.map(item => <li key={item.id}>{item.name}{item.variantName ? ` · ${item.variantName}` : ''}</li>)}
      </ul>
    </> : <p>Không mở được lịch hẹn. Lịch có thể đã được xử lý hoặc bạn cần tải lại.</p>}
  </dialog>;
}
