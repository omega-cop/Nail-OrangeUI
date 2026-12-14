import { useEffect, useMemo, useState } from 'react';
import type { Booking, ServiceItem } from '../types';
import { businessDate, businessDateBounds, businessTime } from '../lib/data/businessDates';
import { formatCurrency } from '../utils/dateUtils';

interface TodayBookingsProps {
  bookings: Booking[];
  previews?: Map<string, ServiceItem[]>;
  onConvert?: (booking: Booking) => void;
  onViewAll: (day: string) => void;
}

export default function TodayBookings({ bookings, previews, onConvert, onViewAll }: TodayBookingsProps) {
  const [now, setNow] = useState(Date.now);
  const day = businessDate(new Date(now).toISOString());
  const { start, end } = useMemo(() => businessDateBounds({ from: day, through: day }), [day]);
  const today = useMemo(() => bookings.filter(booking => {
    const timestamp = Date.parse(booking.date);
    return timestamp >= +start && timestamp < +end;
  }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date)), [bookings, start, end]);

  useEffect(() => {
    const next = today.find(booking => Date.parse(booking.date) > now);
    const wakeAt = next ? Date.parse(next.date) : +end;
    const update = () => setNow(Date.now());
    const timer = window.setTimeout(update, Math.max(0, wakeAt - Date.now()));
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, [today, now, end]);

  if (!today.length) return null;
  return (
    <section aria-labelledby="today-bookings-title" className="workspace-surface mt-6 p-4 sm:mt-8 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 id="today-bookings-title" className="text-lg font-bold">Lịch hẹn hôm nay</h3>
        <span className="text-sm font-semibold text-muted-strong">{today.length} lịch hẹn</span>
      </div>
      <ul className="mt-3 divide-y divide-divider border-t border-divider">
        {today.slice(0, 3).map(booking => {
          const due = Date.parse(booking.date) <= now;
          const items = previews?.get(booking.id) ?? booking.items;
          return (
            <li key={booking.id} className="grid gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <time dateTime={booking.date} className="font-bold tabular-nums text-primary">
                    {businessTime(new Date(booking.date).toISOString())}
                  </time>
                  <span className={due ? 'font-semibold text-warning' : 'text-muted-strong'}>
                    {due ? 'Đã đến giờ hẹn' : 'Sắp tới'}
                  </span>
                </div>
                <p className="font-semibold [overflow-wrap:anywhere]">{booking.customerName}</p>
                <p className="text-sm text-muted-strong [overflow-wrap:anywhere]">
                  {items.map(item => item.name).join(', ')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end sm:gap-4">
                <span className="font-bold tabular-nums text-primary">{formatCurrency(booking.total)}</span>
                {onConvert && (
                  <button type="button" onClick={() => onConvert(booking)}
                    className="min-h-11 rounded-xl bg-selected px-3 text-sm font-semibold text-primary hover:bg-secondary-hover">
                    Chuyển sang hóa đơn
                  </button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {today.length > 3 && (
        <button type="button" onClick={() => onViewAll(day)}
          className="min-h-11 rounded-xl px-3 text-sm font-semibold text-primary hover:bg-selected">
          Xem tất cả
        </button>
      )}
    </section>
  );
}
