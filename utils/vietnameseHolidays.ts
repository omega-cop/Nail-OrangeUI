import { vietnameseLunarDate } from './vietnameseLunarDate.ts';

const holidays = {
  newYear: { name: 'Tết Dương lịch', short: 'Tết Tây', official: true },
  tet: { name: 'Tết Nguyên đán', short: 'Tết', official: true },
  valentine: { name: 'Lễ Tình nhân (Valentine)', short: 'Valentine', official: false },
  women: { name: 'Ngày Quốc tế Phụ nữ', short: '8/3', official: false },
  hungKings: { name: 'Giỗ Tổ Hùng Vương', short: 'Giỗ Tổ', official: true },
  reunification: { name: 'Ngày Giải phóng miền Nam, thống nhất đất nước', short: '30/4', official: true },
  labor: { name: 'Ngày Quốc tế Lao động', short: '1/5', official: true },
  children: { name: 'Ngày Quốc tế Thiếu nhi', short: '1/6', official: false },
  national: { name: 'Ngày Quốc khánh', short: 'Quốc khánh', official: true },
  midAutumn: { name: 'Tết Trung thu', short: 'Trung thu', official: false },
  vietnameseWomen: { name: 'Ngày Phụ nữ Việt Nam', short: '20/10', official: false },
  halloween: { name: 'Lễ Halloween', short: 'Halloween', official: false },
  teachers: { name: 'Ngày Nhà giáo Việt Nam', short: '20/11', official: false },
  christmasEve: { name: 'Đêm Giáng sinh', short: 'Đêm Noel', official: false },
  christmas: { name: 'Lễ Giáng sinh', short: 'Giáng sinh', official: false },
  newYearEve: { name: 'Giao thừa Dương lịch', short: 'Giao thừa', official: false },
};

export type HolidayId = keyof typeof holidays;

interface CalendarHoliday {
  id: HolidayId;
  name: string;
  short: string;
  official: boolean;
}

const solarHolidays: Partial<Record<string, HolidayId>> = {
  '1/1': 'newYear', '14/2': 'valentine', '8/3': 'women', '30/4': 'reunification',
  '1/5': 'labor', '1/6': 'children', '2/9': 'national', '20/10': 'vietnameseWomen',
  '31/10': 'halloween', '20/11': 'teachers', '24/12': 'christmasEve',
  '25/12': 'christmas', '31/12': 'newYearEve',
};

export function vietnameseCalendarDay(day: number, month: number, year: number) {
  const lunar = vietnameseLunarDate(day, month, year);
  const events: CalendarHoliday[] = [];
  const solarId = solarHolidays[`${day}/${month}`];
  if (solarId) events.push({ id: solarId, ...holidays[solarId] });

  if (!lunar.isLeap) {
    if (lunar.month === 1 && lunar.day <= 5) {
      events.push({ id: 'tet', ...holidays.tet, name: `${holidays.tet.name} · Mùng ${lunar.day}` });
    }
    if (lunar.month === 3 && lunar.day === 10) events.push({ id: 'hungKings', ...holidays.hungKings });
    if (lunar.month === 8 && lunar.day === 15) events.push({ id: 'midAutumn', ...holidays.midAutumn });
  }
  return { lunar, holidays: events };
}
