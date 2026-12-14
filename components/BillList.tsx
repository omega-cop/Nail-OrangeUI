
import React, { useState, useMemo, useEffect, useRef } from 'react';
import type { Bill, Booking, ServiceItem } from '../types';
import type { ActionResult } from '../hooks/useCloudWorkspace';
import { businessDate, businessTime } from '../lib/data/businessDates';
import { observedVersion, withObservedVersion } from '../lib/data/observedVersion';
import type { FirestoreV2Repository, Revision, SaleGroup } from '../lib/data/firestoreRepositoryV2';
import { usePagedSales } from '../hooks/usePagedSales';
import { PencilIcon, TrashIcon, PlusIcon, MagnifyingGlassIcon, CalendarDaysIcon, XMarkIcon, ArrowUpIcon, ChevronDownIcon } from './icons';
import { formatCurrency } from '../utils/dateUtils';
import { NoteIcon } from '@phosphor-icons/react/dist/csr/Note';
import BillViewModal from './BillViewModal';

interface BillListProps {
  bills: Bill[];
  onEdit: (bill: Bill) => void;
  onDelete: (id: string) => ActionResult;
  onAddNew: () => void; // This will now serve as "Add New Bill"
  shopName: string;
  billTheme: string;
  initialDate?: string | null;
  onClearTargetDate?: () => void;
  
  // Booking Props
  bookings?: Booking[];
  onEditBooking?: (booking: Booking) => void;
  onDeleteBooking?: (id: string) => ActionResult;
  onConvertToBill?: (booking: Booking) => void;
  onAddNewBooking?: () => void; // New prop for adding booking
  initialTab?: 'bills' | 'bookings'; // Control which tab is open by default
  onTabChange?: (tab: 'bills' | 'bookings') => void; // Notify parent of tab change
  loadBill?: (id: string) => Promise<Bill | null>;
  businessZone?: boolean;
  serverRepository?: FirestoreV2Repository | null;
  serverRefresh?: number;
  onReadError?: (error: unknown) => void;
  onServerDelete?: (group: SaleGroup, id: string, version?: Revision) => ActionResult;
}

const PAGE_SIZE = 20;

const BillSkeleton = () => (
    <div className="bg-surface p-4 rounded-3xl shadow-card animate-pulse flex items-center space-x-4">
        <div className="h-12 w-12 bg-secondary rounded-full shrink-0"></div>
        <div className="space-y-2 flex-grow">
            <div className="h-4 bg-secondary rounded w-1/3"></div>
            <div className="h-3 bg-secondary rounded w-1/4"></div>
        </div>
        <div className="h-4 bg-secondary rounded w-16"></div>
    </div>
);

// Booking progress uses the existing elapsed-time calculation.
const BookingProgress: React.FC<{ targetDate: string, createdAt?: string }> = ({ targetDate, createdAt }) => {
    const [percentage, setPercentage] = useState(0);
    const [color, setColor] = useState('text-info');

    useEffect(() => {
        const updateProgress = () => {
            const now = new Date().getTime();
            const end = new Date(targetDate).getTime();
            
            // Determine Start Time
            // If createdAt exists, use it. 
            // If not (old data), assume a default window of 24h before due date to avoid errors, or just show 0 if overdue.
            let start = createdAt ? new Date(createdAt).getTime() : end - (24 * 60 * 60 * 1000);
            
            // Safety check: If for some reason start > end (edited backwards), swap or clamp
            if (start > end) start = end - (1 * 60 * 60 * 1000); // Fallback 1 hour

            const totalDuration = end - start;
            const elapsed = now - start;

            // Calculate Percentage
            let percent = 0;
            if (totalDuration <= 0) {
                percent = 100; // Should not happen ideally
            } else {
                percent = (elapsed / totalDuration) * 100;
            }

            // Clamp percent between 0 and 100
            percent = Math.min(100, Math.max(0, percent));
            setPercentage(percent);

            // Determine color based on Percentage
            // 0-50%: Blue
            // 51-80%: Orange
            // 81-100%: Red
            if (percent <= 50) {
                setColor('text-info');
            } else if (percent <= 80) {
                setColor('text-warning');
            } else {
                setColor('text-error');
            }
        };

        updateProgress();
        const interval = setInterval(updateProgress, 60000); // Update every minute
        return () => clearInterval(interval);
    }, [targetDate, createdAt]);

    return (
        <div role="progressbar" aria-label="Tiến độ đến lịch hẹn" aria-valuenow={Math.round(percentage)}
          className={`flex items-center gap-1 text-xs font-semibold tabular-nums ${color}`}>
            <span aria-hidden="true" className="h-1 w-6 overflow-hidden rounded-full bg-divider">
                <span className="block h-full rounded-full bg-current" style={{ width: `${percentage}%` }} />
            </span>
            <span aria-hidden="true">{Math.round(percentage)}%</span>
        </div>
    );
};

const localDay = new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
const localTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

function saleDay(date: string, businessZone: boolean) {
  return businessZone ? businessDate(date).split('-').reverse().join('/') : localDay.format(new Date(date));
}

const BillList: React.FC<BillListProps> = ({ 
    bills, onEdit, onDelete, onAddNew, shopName, billTheme, initialDate, onClearTargetDate,
    bookings = [], onEditBooking, onDeleteBooking, onConvertToBill, onAddNewBooking, initialTab = 'bills', onTabChange,
    loadBill, businessZone = false, serverRepository = null, serverRefresh = 0, onReadError, onServerDelete
}) => {
  const [activeTab, setActiveTab] = useState<'bills' | 'bookings'>(initialTab);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDate, setFilterDate] = useState(initialDate ?? '');
  const [viewingBill, setViewingBill] = useState<Bill | null>(null);
  const [previews, setPreviews] = useState(new Map<string, ServiceItem[]>());
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [openSaleActions, setOpenSaleActions] = useState<string | null>(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteType, setDeleteType] = useState<'bill' | 'booking'>('bill');
  const deleteVersion = useRef<Revision>();
  
  // Lazy Load States
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const observerTarget = useRef<HTMLDivElement>(null);
  const localPageTimer = useRef<ReturnType<typeof setTimeout>>();
  const remote = usePagedSales(serverRepository, activeTab, filterDate, searchTerm, PAGE_SIZE, serverRefresh, onReadError);
  useEffect(() => () => clearTimeout(localPageTimer.current), []);

  useEffect(() => {
    if (initialDate) {
      setFilterDate(initialDate);
    }
  }, [initialDate]);

  // Sync activeTab with initialTab prop when it changes
  useEffect(() => {
      setActiveTab(initialTab);
  }, [initialTab]);

  // Reset visible count when filters change
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchTerm, filterDate, bills, activeTab]);

  // Handle Scroll To Top Button Visibility
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 300) {
        setShowScrollTop(true);
      } else {
        setShowScrollTop(false);
      }
    };

    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: 'smooth'
    });
  };

  const handleDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFilterDate(e.target.value);
    if (onClearTargetDate && e.target.value === '') {
        onClearTargetDate();
    }
  };

  const handleClearDate = () => {
      setFilterDate('');
      if (onClearTargetDate) onClearTargetDate();
  };

  const handleDeleteClick = (e: React.MouseEvent, row: Bill, type: 'bill' | 'booking') => {
      e.stopPropagation();
      deleteVersion.current = observedVersion(row);
      setDeleteConfirmId(row.id);
      setDeleteType(type);
  };

  const confirmDelete = async () => {
      if (deleteConfirmId) {
          if (serverRepository && onServerDelete) {
            if (await onServerDelete(deleteType === 'bill' ? 'bills' : 'bookings', deleteConfirmId, deleteVersion.current) === false) return;
          } else if (deleteType === 'bill') {
            if (await onDelete(deleteConfirmId) === false) return;
          } else if (deleteType === 'booking' && onDeleteBooking) {
            if (await onDeleteBooking(deleteConfirmId) === false) return;
          }
          setDeleteConfirmId(null);
      }
  };
  
  const handleAddNewClick = () => {
      if (activeTab === 'bills') {
          onAddNew();
      } else if (activeTab === 'bookings' && onAddNewBooking) {
          onAddNewBooking();
      } else {
          // Fallback
          onAddNew();
      }
  }

  const handleTabSwitch = (tab: 'bills' | 'bookings') => {
    if (tab === activeTab) return;
    setOpenSaleActions(null);
    handleClearDate();
    setActiveTab(tab);
    onTabChange?.(tab);
  };

  // --- Filter and Sort Bills ---
  const filteredBills = useMemo(() => {
    return bills.filter(bill => {
      const matchName = bill.customerName.toLowerCase().includes(searchTerm.toLowerCase());
      const matchDate = filterDate ? (businessZone ? businessDate(bill.date) === filterDate : bill.date.startsWith(filterDate)) : true;
      return matchName && matchDate;
    }).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [bills, searchTerm, filterDate, businessZone]);

  // --- Filter and Sort Bookings ---
  const filteredBookings = useMemo(() => {
      return bookings.filter(booking => {
          const matchName = booking.customerName.toLowerCase().includes(searchTerm.toLowerCase());
          const matchDate = !filterDate || businessDate(booking.date) === filterDate;
          return matchName && matchDate;
      }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()); // Sort ascending for bookings
  }, [bookings, searchTerm, filterDate]);

  // --- Data for display (Pagination) ---
  const currentList = activeTab === 'bills' ? filteredBills : filteredBookings;
  const visibleItems = useMemo(() => {
    if (serverRepository) return remote.rows.map(row => withObservedVersion({ ...row.data, items: [] }, row.version));
    return currentList.slice(0, visibleCount);
  }, [currentList, visibleCount, remote.rows, serverRepository]);

  useEffect(() => {
    if (!serverRepository) return;
    let active = true;
    setPreviews(new Map());
    const details = serverRepository.previews(remote.rows);
    void details.then(items => { if (active) setPreviews(items); }, reason => { if (active) onReadError?.(reason); });
    return () => { active = false; };
  }, [serverRepository, remote.rows, onReadError]);

  async function showBill(bill: Bill) {
    const full = loadBill ? await loadBill(bill.id) : bill;
    if (full) setViewingBill(full);
  }
  
  const hasMore = serverRepository ? remote.more : visibleCount < currentList.length;

  const groups = useMemo(() => {
    const result = new Map<string, Booking[]>();
    for (const row of visibleItems) {
      const day = saleDay(row.date, businessZone);
      const rows = result.get(day);
      if (rows) rows.push(row);
      else result.set(day, [row]);
    }
    return result;
  }, [visibleItems, businessZone]);

  const counts = useMemo(() => {
    if (serverRepository && (remote.more || remote.loading)) return null;
    const result = new Map<string, number>();
    for (const row of serverRepository ? visibleItems : currentList) {
      const day = saleDay(row.date, businessZone);
      result.set(day, (result.get(day) ?? 0) + 1);
    }
    return result;
  }, [serverRepository, remote.more, remote.loading, visibleItems, currentList, businessZone]);

  // Intersection Observer for Infinite Scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !isLoadingMore && !remote.loading) {
          if (serverRepository) { remote.next(); return; }
          setIsLoadingMore(true);
          // Simulate network delay for smoother UX (like Facebook)
          localPageTimer.current = setTimeout(() => {
            setVisibleCount((prev) => prev + PAGE_SIZE);
            setIsLoadingMore(false);
          }, 800); 
        }
      },
      { threshold: 0.5 } // Trigger when 50% of the target is visible
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [hasMore, isLoadingMore, remote.loading, remote.next, serverRepository]);

  const isBookingTab = activeTab === 'bookings';
  const saleLabel = isBookingTab ? 'lịch hẹn' : 'hóa đơn';


  return (
    <div className="sales-list space-y-5">
      <header className="md:pr-48">
        <h2 className="workspace-title">
          {activeTab === 'bills' ? 'Hóa đơn' : 'Lịch hẹn'}
        </h2>
      </header>
      <div className="sales-create">
        <button type="button" onClick={handleAddNewClick}
          className="sales-create-button workspace-action min-h-11 flex items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary hover:bg-primary-hover active:bg-primary-pressed">
          <PlusIcon className="h-5 w-5 shrink-0" aria-hidden="true" />
          {activeTab === 'bills' ? 'Tạo hóa đơn' : 'Tạo lịch hẹn'}
        </button>
      </div>

      <div className="workspace-surface sales-body space-y-5">
      <div role="group" aria-label="Loại giao dịch" className="sales-mode">
        <button type="button" onClick={() => handleTabSwitch('bills')} aria-pressed={activeTab === 'bills'}
          className="min-h-11 font-semibold text-muted-strong">
          Hóa đơn
        </button>
        <button type="button" onClick={() => handleTabSwitch('bookings')} aria-pressed={activeTab === 'bookings'}
          className="min-h-11 font-semibold text-muted-strong">
          Lịch hẹn
        </button>
      </div>

      <div className="sales-filters">
        <label className="min-w-0">
          <span className="mb-1 block text-xs font-semibold text-muted-strong">Tìm khách</span>
          <span className="relative block">
            <MagnifyingGlassIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-icon" aria-hidden="true" />
            <input type="search" placeholder="Tên khách" value={searchTerm} onChange={event => setSearchTerm(event.target.value)}
              className="min-h-11 w-full rounded-xl bg-secondary/60 pl-9 pr-2 text-base placeholder:text-muted-strong" />
          </span>
        </label>
        <div className="min-w-0">
          <label htmlFor="sales-date-filter" className="mb-1 block text-xs font-semibold text-muted-strong">
            {isBookingTab ? 'Ngày hẹn' : 'Ngày hóa đơn'}
          </label>
          <div className="relative flex min-h-11 items-center gap-2 rounded-xl bg-secondary/60 px-2.5 text-sm focus-within:outline focus-within:outline-2 focus-within:outline-focus">
            <CalendarDaysIcon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span aria-hidden="true">{filterDate ? filterDate.split('-').reverse().join('/') : 'Tất cả ngày'}</span>
            <input id="sales-date-filter" type="date" value={filterDate} onChange={handleDateChange}
              className="sales-date-input absolute inset-0 h-full w-full cursor-pointer opacity-0" />
          </div>
        </div>
        {filterDate && (
          <button type="button" onClick={handleClearDate}
            className="col-span-2 flex min-h-11 items-center gap-1.5 justify-self-end rounded-lg px-2 text-sm font-semibold text-primary hover:bg-selected">
            <XMarkIcon className="h-4 w-4" aria-hidden="true" /> Bỏ lọc ngày
          </button>
        )}
      </div>
      {groups.size > 0 ? (
        <div className="space-y-6">
          {[...groups].map(([day, rows]) => (
            <section key={day} aria-label={day}>
              <h3 className="mb-2 flex flex-wrap items-baseline justify-between gap-x-2 px-1 text-sm font-bold">
                {day}
                {counts?.has(day) && <span className="text-xs font-semibold text-muted-strong">{counts.get(day)} {saleLabel}</span>}
              </h3>
              <ul className="divide-y divide-divider rounded-2xl bg-secondary/45">
                {rows.map(row => {
                  const items = previews.get(row.id) ?? row.items;
                  const time = businessZone ? businessTime(row.date) : localTime.format(new Date(row.date));
                  const name = <span className="block min-w-0 text-base font-semibold leading-snug [overflow-wrap:anywhere]">{row.customerName}</span>;
                  const amount = <span className="sales-amount">{formatCurrency(row.total)}</span>;
                  const actionsOpen = openSaleActions === row.id;
                  const remaining = items.length - 2;

                  return (
                    <li key={row.id} className="sales-row">
                      {isBookingTab ? (
                        <>
                          <div className="col-start-1 row-start-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 self-center">
                            <time dateTime={row.date} className="text-base font-bold tabular-nums text-primary">{time}</time>
                            <BookingProgress targetDate={row.date} createdAt={row.createdAt} />
                          </div>
                          <div className="col-span-2 min-w-0">
                            {name}
                            {items.length > 0 && (
                              <p className="mt-1 text-[.8125rem] leading-snug text-muted-strong [overflow-wrap:anywhere]">
                                {items.slice(0, 2).map(item => item.name).join(', ')}
                                {remaining > 0 && <span className="ml-1 whitespace-nowrap font-semibold">+{remaining} dịch vụ</span>}
                              </p>
                            )}
                            {(items.length > 0 || row.note) && (
                              <details className="sales-booking-details">
                                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-lg text-[.8125rem] font-semibold text-muted-strong">
                                  {row.note && <><NoteIcon className="h-4 w-4" aria-hidden="true" /> Có ghi chú</>}
                                  {row.note ? <span className="sr-only">Xem chi tiết lịch hẹn</span> : 'Xem chi tiết'}
                                  <ChevronDownIcon className="h-4 w-4" aria-hidden="true" />
                                </summary>
                                <div className="mb-2 space-y-2 text-sm [overflow-wrap:anywhere]">
                                  {items.length > 0 && <ul className="space-y-1">
                                    {items.map(item => <li key={item.id}>{item.name} × {item.quantity}</li>)}
                                  </ul>}
                                  {row.note && <p className="whitespace-pre-wrap text-muted-strong">{row.note}</p>}
                                </div>
                              </details>
                            )}
                          </div>
                          <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                            {amount}
                            {onConvertToBill && (
                              <button type="button" onClick={() => { setOpenSaleActions(null); onConvertToBill(row); }}
                                className="min-h-11 rounded-xl bg-surface px-3 text-left text-sm font-semibold text-primary hover:bg-selected">
                                Chuyển sang hóa đơn
                              </button>
                            )}
                          </div>
                        </>
                      ) : (
                        <button type="button" onClick={() => void showBill(row)}
                          aria-label={'Xem hóa đơn của ' + row.customerName}
                          className="sales-invoice-open col-start-1 row-start-1 min-h-11 rounded-lg text-left hover:text-primary">
                          {name}
                          {amount}
                          <span className="col-span-2 min-w-0">
                            <time dateTime={row.date} className="block text-xs tabular-nums text-muted-strong">{time}</time>
                            {items.length > 0 && <span className="mt-0.5 line-clamp-2 text-[.8125rem] leading-snug text-muted-strong [overflow-wrap:anywhere]">
                              {items.map(item => item.name).join(', ')}
                            </span>}
                          </span>
                        </button>
                      )}
                      <button type="button" onClick={() => setOpenSaleActions(actionsOpen ? null : row.id)}
                        aria-label={'Thao tác ' + saleLabel + ' của ' + row.customerName} aria-expanded={actionsOpen}
                        className="workspace-action col-start-2 row-start-1 flex h-11 w-11 items-center justify-center gap-1 rounded-full text-muted-strong hover:bg-secondary">
                        <span className="h-1 w-1 rounded-full bg-current" aria-hidden="true" />
                        <span className="h-1 w-1 rounded-full bg-current" aria-hidden="true" />
                        <span className="h-1 w-1 rounded-full bg-current" aria-hidden="true" />
                      </button>
                      {actionsOpen && (
                        <div className="col-span-2 flex flex-wrap justify-end gap-1 rounded-xl bg-surface px-2">
                          <button type="button" onClick={() => {
                            setOpenSaleActions(null);
                            if (isBookingTab) onEditBooking?.(row);
                            else onEdit(row);
                          }} className="flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold hover:bg-secondary">
                            <PencilIcon className="h-4 w-4" aria-hidden="true" /> Sửa {saleLabel}
                          </button>
                          <button type="button" onClick={event => {
                            setOpenSaleActions(null);
                            handleDeleteClick(event, row, isBookingTab ? 'booking' : 'bill');
                          }} className="flex min-h-11 min-w-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-error hover:bg-error-surface">
                            <TrashIcon className="h-4 w-4" aria-hidden="true" /> Xóa
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

          {/* Skeleton Loader / Observer Target */}
          <div ref={observerTarget} className="py-4 space-y-4">
             {(isLoadingMore || remote.loading) && (
                <>
                    <BillSkeleton />
                    <BillSkeleton />
                </>
             )}
          </div>

          {!hasMore && currentList.length > PAGE_SIZE && (
              <p className="text-center text-text-light text-sm italic">Đã hiển thị hết danh sách.</p>
          )}
        </div>
      ) : (
        <div className="text-center py-12 px-4">
          <div className="bg-secondary h-11 w-11 rounded-full flex items-center justify-center mx-auto mb-3">
            <MagnifyingGlassIcon className="h-5 w-5 text-primary" />
          </div>
          <p className="text-xl font-bold text-text-main">Không tìm thấy {activeTab === 'bills' ? 'hóa đơn' : 'lịch hẹn'}</p>
          <p className="text-text-light mt-2 max-w-xs mx-auto">
             Hãy thử tìm kiếm với từ khóa khác hoặc tạo mới.
          </p>
        </div>
      )}
      </div>

      {viewingBill && (
        <BillViewModal bill={viewingBill} onClose={() => setViewingBill(null)} shopName={shopName} billTheme={billTheme} />
      )}
      
      {/* Scroll To Top Button */}
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-[calc(var(--app-bottom-space)+4.75rem)] right-6 z-30 md:bottom-[calc(var(--app-bottom-space)+1rem)] bg-surface text-primary p-3 rounded-full shadow-floating hover:bg-background transition-all duration-300 border border-border"
          aria-label="Lên đầu trang"
        >
          <ArrowUpIcon className="w-6 h-6" />
        </button>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-overlay/60 flex items-center justify-center z-[60] p-4" onClick={() => setDeleteConfirmId(null)}>
            <div className="bg-surface w-full max-w-sm rounded-3xl shadow-floating p-6 animate-in fade-in zoom-in duration-200" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-xl font-bold text-text-main mb-2">Xác nhận xóa</h3>
                <p className="text-text-light mb-6">
                    Bạn có chắc chắn muốn xóa {deleteType === 'bill' ? 'hóa đơn' : 'lịch hẹn'} này không? Hành động này không thể hoàn tác.
                </p>
                <div className="flex justify-end gap-3">
                    <button 
                        onClick={() => setDeleteConfirmId(null)} 
                        className="min-h-11 px-5 py-2.5 bg-secondary text-text-main rounded-2xl font-bold hover:bg-secondary-hover transition-colors"
                    >
                        Hủy
                    </button>
                    <button 
                        onClick={confirmDelete} 
                        className="min-h-11 px-5 py-2.5 bg-error text-on-primary rounded-2xl font-bold hover:bg-error-hover transition-colors shadow-lg shadow-error/30"
                    >
                        Xóa
                    </button>
                </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default BillList;
