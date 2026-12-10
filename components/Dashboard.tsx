import React, { useMemo, useSyncExternalStore } from 'react';
import type { Bill } from '../types';
import { isToday, isWithinThisWeek, isWithinThisMonth, formatCurrency } from '../utils/dateUtils';
import { ChartBarIcon } from './icons';
import { businessDate } from '../lib/data/businessDates';
import { businessRevenueWindows, revenueByBusinessDay } from '../lib/data/revenue';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

const reducedMotionQuery = '(prefers-reduced-motion: reduce)';

function subscribeToReducedMotion(onChange: () => void) {
  const media = window.matchMedia(reducedMotionQuery);
  media.addEventListener('change', onChange);
  return () => media.removeEventListener('change', onChange);
}

const prefersReducedMotion = () => window.matchMedia(reducedMotionQuery).matches;

interface DashboardProps {
  bills: Bill[];
  onViewRevenueHistory: () => void;
  onAddBill: () => void;
  businessZone?: boolean;
}

// Helper to get local YYYY-MM-DD string from a date object or string
const getLocalDateKey = (dateInput: string | Date): string => {
    const d = new Date(dateInput);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const Dashboard: React.FC<DashboardProps> = ({ bills, onViewRevenueHistory, onAddBill, businessZone = false }) => {
  const reduceMotion = useSyncExternalStore(subscribeToReducedMotion, prefersReducedMotion, () => true);
  const businessToday = businessZone ? businessDate(new Date().toISOString()) : '';
  const businessTotals = useMemo(() => businessZone ? revenueByBusinessDay(bills) : null, [bills, businessZone]);
    
  const dailyRevenueData = useMemo(() => {
    if (businessTotals) {
      const { weekStart, weekEnd } = businessRevenueWindows(businessToday);
      return [...businessTotals].filter(([date]) => date >= weekStart && date < weekEnd)
        .map(([date, revenue]) => ({ date, revenue })).sort((a, b) => a.date.localeCompare(b.date));
    }
    const data: { [key: string]: number } = {};
    bills.forEach(bill => {
        if(isWithinThisWeek(bill.date)) {
            const dateKey = getLocalDateKey(bill.date);
            data[dateKey] = (data[dateKey] || 0) + bill.total;
        }
    });
    return Object.entries(data).map(([date, revenue]) => ({ date, revenue })).sort((a,b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [bills, businessTotals, businessToday]);

  const revenueToday = useMemo(() => 
    businessTotals ? businessTotals.get(businessToday) ?? 0
      : bills.filter(bill => isToday(bill.date)).reduce((sum, bill) => sum + bill.total, 0),
    [bills, businessTotals, businessToday]
  );

  const revenueThisWeek = useMemo(() => 
    businessTotals ? dailyRevenueData.reduce((sum, day) => sum + day.revenue, 0)
      : bills.filter(bill => isWithinThisWeek(bill.date)).reduce((sum, bill) => sum + bill.total, 0),
    [bills, businessTotals, dailyRevenueData]
  );
  
  const revenueThisMonth = useMemo(() => 
    businessTotals ? [...businessTotals].filter(([day]) => day.startsWith(businessToday.slice(0, 7)))
      .reduce((sum, [, revenue]) => sum + revenue, 0)
      : bills.filter(bill => isWithinThisMonth(bill.date)).reduce((sum, bill) => sum + bill.total, 0),
    [bills, businessTotals, businessToday]
  );

  const weeklyChartData = useMemo(() => {
    const today = businessTotals ? new Date(businessToday + 'T12:00:00') : new Date();
    // Initialize array for last 7 days
    const data = Array(7).fill(null).map((_, i) => {
        const d = new Date(today);
        d.setDate(today.getDate() - i);
        return {
            name: d.toLocaleDateString('vi-VN', { weekday: 'short' }),
            date: getLocalDateKey(d), // Key format: YYYY-MM-DD
            revenue: 0
        };
    }).reverse();

    // Populate revenue
    if (businessTotals) return data.map(day => ({ ...day, revenue: businessTotals.get(day.date) ?? 0 }));
    bills.forEach(bill => {
        const billDateKey = getLocalDateKey(bill.date);
        const dayData = data.find(d => d.date === billDateKey);
        if(dayData) {
            dayData.revenue += bill.total;
        }
    });

    return data;
  }, [bills, businessTotals, businessToday]);

  return (
    <div className="space-y-6 sm:space-y-8">
      <h2 className="workspace-title">Tổng quan</h2>
      <section aria-label="Tổng hợp doanh thu" className="workspace-surface overview-summary">
        <div className="overview-today">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-muted-strong">Doanh thu hôm nay</h3>
            <p className="overview-amount font-bold tabular-nums tracking-tight text-primary">{formatCurrency(revenueToday)}</p>
          </div>
          <button type="button" onClick={onAddBill}
            className="workspace-action min-h-11 inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-bold text-on-primary hover:bg-primary-hover">
            <span aria-hidden="true" className="text-lg leading-none">+</span> Tạo hóa đơn
          </button>
        </div>
        <dl className="overview-periods">
          <div className="min-w-0">
            <dt className="text-sm text-muted-strong">Tuần này</dt>
            <dd className="overview-period-amount font-bold tabular-nums">{formatCurrency(revenueThisWeek)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-sm text-muted-strong">Tháng này</dt>
            <dd className="overview-period-amount font-bold tabular-nums">{formatCurrency(revenueThisMonth)}</dd>
          </div>
        </dl>
      </section>

      <section aria-labelledby="revenue-chart-title" className="workspace-surface">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2 sm:mb-4">
          <div>
            <h3 id="revenue-chart-title" className="text-lg font-bold sm:text-xl">Biểu đồ doanh thu</h3>
            <p className="mt-0.5 text-sm text-muted-strong">7 ngày gần đây</p>
          </div>
          <button type="button" onClick={onViewRevenueHistory}
            className="workspace-action min-h-11 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full text-sm font-semibold text-primary px-3 hover:bg-selected">
            Lịch doanh thu <span aria-hidden="true">→</span>
          </button>
        </div>
        {bills.length > 0 ? (
          <div className="h-56 sm:h-72 min-w-0" role="group" aria-label="Doanh thu từng ngày trong 7 ngày gần đây">
              <ResponsiveContainer>
                  <BarChart accessibilityLayer data={weeklyChartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                      <CartesianGrid stroke="rgb(var(--color-chart-grid) / 0.24)" vertical={false}/>
                      <XAxis 
                        dataKey="name" 
                        stroke="rgb(var(--color-chart-axis))"
                        tick={{ fill: 'rgb(var(--color-chart-axis))' }}
                        fontSize={12} 
                        tickLine={false} 
                        axisLine={false} 
                        tickFormatter={(value: string) => value.replace(/^Th(?:ứ)?\s+/i, 'T')}
                        dy={10} 
                        fontWeight={500}
                      />
                      <YAxis width={40}
                        stroke="rgb(var(--color-chart-axis))"
                        tick={{ fill: 'rgb(var(--color-chart-axis))' }}
                        fontSize={11} 
                        tickLine={false} 
                        axisLine={false} 
                        tickFormatter={(value) => `${new Intl.NumberFormat('vi-VN', { notation: "compact" }).format(value)}`}
                      />
                      <Tooltip 
                        isAnimationActive={!reduceMotion}
                        formatter={(value: number) => [formatCurrency(value), "Doanh thu"]} 
                        contentStyle={{ backgroundColor: 'rgb(var(--color-surface))', border: '1px solid rgb(var(--color-border))', borderRadius: 'var(--radius-16)', fontSize: '13px', boxShadow: 'var(--shadow-floating)' }}
                        labelStyle={{ fontWeight: 'bold', color: 'rgb(var(--color-text-primary))', marginBottom: '4px' }}
                        cursor={{fill: 'rgb(var(--color-chart-highlight))', radius: 8}}
                      />
                      <Bar 
                        isAnimationActive={!reduceMotion}
                        dataKey="revenue" 
                        fill="rgb(var(--color-chart-series))"
                        name="Doanh thu" 
                        radius={[6, 6, 2, 2]}
                        maxBarSize={40}
                      />
                  </BarChart>
              </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-16 flex flex-col items-center justify-center">
            <div className="w-16 h-16 bg-background rounded-full flex items-center justify-center mb-3">
                <ChartBarIcon className="w-8 h-8 text-icon"/>
            </div>
            <p className="text-text-light font-medium">Chưa có dữ liệu biểu đồ</p>
          </div>
        )}
      </section>
    </div>
  );
};

export default Dashboard;
