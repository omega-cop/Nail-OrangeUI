import React, { useState, useMemo, type CSSProperties } from 'react';
import Icon3D from './Icon3D';
import type { Bill } from '../types';
import { formatCurrency, formatCompactCurrency } from '../utils/dateUtils';
import { businessDate } from '../lib/data/businessDates';
import { revenueByBusinessDay } from '../lib/data/revenue';
import { vietnameseCalendarDay } from '../utils/vietnameseHolidays';
import { HolidayIcon, holidayTint } from './HolidayIcon';
import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from './icons';

interface RevenueCalendarProps {
  bills: Bill[];
  onBack: () => void;
  onSelectDate: (date: string) => void;
  businessZone?: boolean;
  onMonthChange?: (month: string) => void;
}

const MONTH_NAMES = ["Tháng 1", "Tháng 2", "Tháng 3", "Tháng 4", "Tháng 5", "Tháng 6", "Tháng 7", "Tháng 8", "Tháng 9", "Tháng 10", "Tháng 11", "Tháng 12"];
const DAY_NAMES = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const LUNAR_PREFERENCE = 'nailSpa:ui:revenueLunarCalendar';

const RevenueCalendar: React.FC<RevenueCalendarProps> = ({ bills, onBack, onSelectDate, businessZone = false, onMonthChange }) => {
  const today = businessZone ? new Date(businessDate(new Date().toISOString()) + 'T12:00:00') : new Date();
  const [currentDate, setCurrentDate] = useState(today);
  const [showLunar, setShowLunar] = useState(() => {
    try {
      return localStorage.getItem(LUNAR_PREFERENCE) !== 'off';
    } catch {
      return true;
    }
  });

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const revenueByDay = useMemo(() => {
    const revenueMap = new Map<string, number>();
    if (businessZone) {
      const prefix = year + '-' + String(month + 1).padStart(2, '0') + '-';
      for (const [day, revenue] of revenueByBusinessDay(bills)) {
        if (day.startsWith(prefix)) revenueMap.set(String(Number(day.slice(-2))), revenue);
      }
      return revenueMap;
    }
    bills.forEach(bill => {
      const billDate = new Date(bill.date);
      // Add timezone offset to prevent date from shifting to the previous day
      const userTimezoneOffset = billDate.getTimezoneOffset() * 60000;
      const correctedBillDate = new Date(billDate.getTime() + userTimezoneOffset);
        
      if (correctedBillDate.getFullYear() === year && correctedBillDate.getMonth() === month) {
        const day = correctedBillDate.getDate();
        const currentRevenue = revenueMap.get(String(day)) || 0;
        revenueMap.set(String(day), currentRevenue + bill.total);
      }
    });
    return revenueMap;
  }, [bills, year, month, businessZone]);

  const totalMonthRevenue = useMemo(() => {
    return Array.from(revenueByDay.values()).reduce((sum: number, revenue: number) => sum + revenue, 0);
  }, [revenueByDay]);

  const calendarDays = useMemo(() => Array.from(
    { length: new Date(year, month + 1, 0).getDate() },
    (_, index) => ({ day: index + 1, ...vietnameseCalendarDay(index + 1, month + 1, year) }),
  ), [year, month]);

  const monthHolidays = calendarDays.flatMap(({ day, holidays }) =>
    holidays.map(holiday => ({ day, ...holiday })),
  );

  const calendarGrid = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 for Sunday, 1 for Monday...

    const grid: ((typeof calendarDays)[number] & { revenue: number } | null)[] = [];
    
    // Add padding for days before the 1st of the month
    for (let i = 0; i < firstDayOfMonth; i++) {
      grid.push(null);
    }

    // Add days of the month
    for (const cell of calendarDays) {
      grid.push({
        ...cell,
        revenue: revenueByDay.get(String(cell.day)) || 0,
      });
    }

    return grid;
  }, [year, month, calendarDays, revenueByDay]);

  const handleMonthChange = (offset: number) => {
    handleSetDate(month + offset, year);
  };
  
  const handleSetDate = (newMonth: number, newYear: number) => {
    const selected = new Date(newYear, newMonth, 1);
    setCurrentDate(selected);
    onMonthChange?.(selected.getFullYear() + '-' + String(selected.getMonth() + 1).padStart(2, '0'));
  }

  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month;

  const yearOptions = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const years = [];
    for (let i = currentYear - 5; i <= currentYear + 5; i++) {
      years.push(i);
    }
    return years;
  }, []);

  return (
    <div className="space-y-4 sm:space-y-6">
       <div className="flex items-center">
        <button onClick={onBack} className="flex items-center gap-2 text-text-light hover:text-text-main transition-colors">
            <ArrowLeftIcon className="w-5 h-5" />
            <span className="font-semibold text-sm sm:text-base">Quay Lại</span>
        </button>
      </div>

      <div className="bg-surface p-4 sm:p-6 rounded-lg shadow-sm">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="order-2 flex items-center gap-2 sm:order-1">
                <Icon3D name="revenue" size={48} />
                <div className="text-center sm:text-left">
                  <h3 className="text-xs sm:text-sm font-medium text-text-light">Tổng Doanh Thu Tháng</h3>
                  <p className="text-2xl sm:text-3xl font-bold text-primary">{formatCurrency(totalMonthRevenue)}</p>
                </div>
              </div>

              <div className="order-1 sm:order-2 flex w-full flex-col items-end gap-1 sm:w-auto">
                <div className="flex items-center gap-1 self-center sm:gap-2">
                  <button onClick={() => handleMonthChange(-1)} className="p-2 rounded-full hover:bg-secondary-hover active:bg-secondary-pressed transition-colors">
                      <ChevronLeftIcon className="w-5 h-5 text-text-light"/>
                  </button>
                  
                  <div className="flex flex-col sm:flex-row items-center gap-0 sm:gap-1 font-semibold text-base sm:text-lg text-text-main">
                      <select
                          value={month}
                          onChange={(e) => handleSetDate(parseInt(e.target.value), year)}
                          className="bg-transparent border-none focus:ring-0 font-semibold p-1 appearance-none text-center"
                      >
                          {MONTH_NAMES.map((name, index) => (
                              <option key={name} value={index}>{name}</option>
                          ))}
                      </select>
                      <select
                          value={year}
                          onChange={(e) => handleSetDate(month, parseInt(e.target.value))}
                          className="bg-transparent border-none focus:ring-0 font-semibold p-1 appearance-none text-center"
                      >
                          {yearOptions.map(y => <option key={y} value={y}>{y}</option>)}
                      </select>
                  </div>
                  
                  <button onClick={() => handleMonthChange(1)} className="p-2 rounded-full hover:bg-secondary-hover active:bg-secondary-pressed transition-colors">
                      <ChevronRightIcon className="w-5 h-5 text-text-light"/>
                  </button>
                </div>
                <label className="inline-flex min-h-6 cursor-pointer items-center gap-2 text-xs font-medium text-text-light">
                  Âm lịch
                  <input
                    type="checkbox"
                    role="switch"
                    checked={showLunar}
                    onChange={event => {
                      const enabled = event.currentTarget.checked;
                      setShowLunar(enabled);
                      try {
                        localStorage.setItem(LUNAR_PREFERENCE, enabled ? 'on' : 'off');
                      } catch {
                        // The preference still applies for the current view.
                      }
                    }}
                    className="peer sr-only"
                  />
                  <span aria-hidden="true" className="relative h-4 w-7 rounded-full bg-control transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-3 after:w-3 after:rounded-full after:bg-surface after:transition-transform peer-checked:bg-primary-hover peer-checked:after:translate-x-3 peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2" />
                </label>
              </div>
          </div>
      </div>
      
      <div className="bg-surface rounded-lg shadow-sm overflow-hidden">
        <div className="grid grid-cols-7 border-b border-divider">
          {DAY_NAMES.map(day => (
            <div key={day} className="text-center p-2 sm:p-3 font-semibold text-text-light text-xs sm:text-sm">{day}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {calendarGrid.map((cell, index) => {
            const isLastCol = (index + 1) % 7 === 0;

            if (!cell) {
              return <div key={`empty-${index}`} className={`border-b border-divider min-h-[80px] sm:min-h-[128px] ${!isLastCol ? 'border-r border-divider' : ''}`}></div>;
            }
            
            const isToday = isCurrentMonth && cell.day === today.getDate();
            const hasRevenue = cell.revenue > 0;
            const lunar = showLunar ? cell.lunar : null;
            const holiday = cell.holidays[0];
            const dayBackground = holiday ? 'bg-[var(--holiday-tint)] hover:bg-selected'
              : hasRevenue ? 'bg-background hover:bg-selected' : 'hover:bg-secondary';
            const dateString = `${year}-${String(month + 1).padStart(2, '0')}-${String(cell.day).padStart(2, '0')}`;

            return (
              <button
                key={cell.day}
                onClick={() => onSelectDate(dateString)}
                style={holiday ? { '--holiday-tint': holidayTint(holiday.id) } as CSSProperties : undefined}
                className={`p-1 sm:p-2 min-h-[80px] sm:min-h-[128px] flex flex-col justify-between text-left border-b border-divider
                  ${!isLastCol ? 'border-r border-divider' : ''}
                  ${dayBackground} active:bg-secondary-pressed
                  relative transition-colors cursor-pointer group outline-none focus:ring-1 focus:ring-inset focus:ring-primary/50`}
              >
                <span className="flex flex-col items-start">
                  <span className={`text-xs sm:text-sm font-semibold ${isToday ? 'bg-primary text-on-primary rounded-full w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center' : 'text-text-main group-hover:text-primary transition-colors'}`}>
                    {cell.day}
                  </span>
                  {lunar && (
                    <span className="text-[10px] leading-3 text-muted-strong sm:text-xs">
                      <span aria-hidden="true">{lunar.label}</span>
                      <span className="sr-only">
                        Ngày {lunar.day} tháng {lunar.month}{lunar.isLeap ? ' nhuận' : ''} âm lịch
                      </span>
                    </span>
                  )}
                  {holiday && (
                    <span className="mt-0.5 flex w-full min-w-0 items-center" title={cell.holidays.map(event => event.name).join(' · ')}>
                      <HolidayIcon id={holiday.id} className="h-[18px] w-[18px] shrink-0 sm:h-5 sm:w-5" />
                      <span className="sr-only">{cell.holidays.map(event => event.name).join(', ')}</span>
                      {cell.holidays.length > 1 ? (
                        <span aria-hidden="true" className="text-[8px] font-semibold leading-none text-text-main">+{cell.holidays.length - 1}</span>
                      ) : (
                        <span aria-hidden="true" className="ml-1 hidden truncate text-[10px] text-text-main lg:inline">{holiday.short}</span>
                      )}
                    </span>
                  )}
                </span>
                {hasRevenue && (
                  <span className="text-right font-bold text-[10px] sm:text-sm text-primary break-words leading-tight">
                    {formatCompactCurrency(cell.revenue)}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {monthHolidays.length > 0 && (
        <section aria-labelledby="revenue-holidays-heading" className="rounded-lg bg-surface p-4 shadow-sm sm:p-6">
          <h3 id="revenue-holidays-heading" className="text-sm font-semibold text-text-main">Ngày lễ trong tháng</h3>
          <ul className="mt-2 divide-y divide-divider">
            {monthHolidays.map(holiday => (
                <li key={holiday.day + '-' + holiday.id} className="flex items-start gap-2 py-2">
                  <HolidayIcon id={holiday.id} className="mt-0.5 h-[22px] w-[22px] shrink-0" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-text-main">{holiday.name}</p>
                    <p className="text-xs text-muted-strong">{holiday.official ? 'Lễ chính thức' : 'Dịp văn hóa'}</p>
                  </div>
                  <time className="shrink-0 text-sm tabular-nums text-text-main"
                    dateTime={`${year}-${String(month + 1).padStart(2, '0')}-${String(holiday.day).padStart(2, '0')}`}>
                    {holiday.day}/{month + 1}
                  </time>
                </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
};

export default RevenueCalendar;
