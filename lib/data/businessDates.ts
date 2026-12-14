import { RepositoryError, type BusinessDateRange } from './repository.ts';

export const businessTimeZone = 'Asia/Ho_Chi_Minh';
const businessDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: businessTimeZone, calendar: 'gregory', numberingSystem: 'latn',
  year: 'numeric', month: '2-digit', day: '2-digit',
});
const businessTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: businessTimeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function businessTime(value: string): string {
  return businessTimeFormatter.format(parseInstant(value));
}

export function parseDateOnly(value: string): Date {
  const date = new Date(value + 'T00:00:00.000Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(+date)
      || date.toISOString().slice(0, 10) !== value || value.startsWith('0000')) {
    throw new RepositoryError('invalid-data', 'Ngày phải hợp lệ và sử dụng định dạng YYYY-MM-DD.');
  }
  return date;
}

export function parseInstant(value: string): Date {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value)) {
    throw new RepositoryError('invalid-data', 'Thời điểm ISO phải kèm múi giờ.');
  }
  parseDateOnly(value.slice(0, 10));
  const date = new Date(value);
  if (!Number.isFinite(+date) || date.getUTCFullYear() < 1 || date.getUTCFullYear() > 9999) {
    throw new RepositoryError('invalid-data', 'Thời điểm nằm ngoài phạm vi Firestore.');
  }
  return date;
}

function dayKey(date: Date): string {
  const parts = businessDateFormatter.formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(entry => entry.type === type)?.value;
  return [part('year')?.padStart(4, '0'), part('month'), part('day')].join('-');
}

export function businessDate(value: string): string {
  return dayKey(parseInstant(value));
}

export function businessDateBounds(range: BusinessDateRange): { start: Date; end: Date } {
  const first = parseDateOnly(range.from);
  const last = parseDateOnly(range.through);
  if (last < first) throw new RepositoryError('invalid-data', 'Ngày kết thúc đứng trước ngày bắt đầu.');
  last.setUTCDate(last.getUTCDate() + 1);
  const midnight = (calendar: Date) => {
    const day = calendar.toISOString().slice(0, 10);
    // Resolve local midnight using the IANA zone rather than the device offset.
    let low = +calendar - 24 * 60 * 60 * 1000;
    let high = +calendar + 24 * 60 * 60 * 1000;
    while (high - low > 1) {
      const middle = low + Math.floor((high - low) / 2);
      if (dayKey(new Date(middle)) < day) low = middle;
      else high = middle;
    }
    return new Date(high);
  };
  if (first.getUTCFullYear() < 2 || last.getUTCFullYear() > 9999) {
    throw new RepositoryError('invalid-data', 'Khoảng ngày nằm ngoài phạm vi truy vấn.');
  }
  return { start: midnight(first), end: midnight(last) };
}
