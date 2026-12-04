
import React, { useState, useMemo, useEffect, useRef } from 'react';
import type { Bill, Booking, ServiceItem } from '../types';
import type { ActionResult } from '../hooks/useCloudWorkspace';
import { businessDate } from '../lib/data/businessDates';
import { observedVersion, withObservedVersion } from '../lib/data/observedVersion';
import type { FirestoreV2Repository, Revision, SaleGroup } from '../lib/data/firestoreRepositoryV2';
import { usePagedSales } from '../hooks/usePagedSales';
import { PencilIcon, TrashIcon, PlusIcon, MagnifyingGlassIcon, CalendarDaysIcon, XMarkIcon, ArrowUpIcon, BillIcon, ClockIcon, ArrowRightOnRectangleIcon, CheckIcon } from './icons';
import { formatCurrency, formatDateTime, getBillDateCategory } from '../utils/dateUtils';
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
    <div className="bg-white p-4 rounded-3xl shadow-card animate-pulse flex items-center space-x-4">
        <div className="h-12 w-12 bg-gray-100 rounded-full shrink-0"></div>
        <div className="space-y-2 flex-grow">
            <div className="h-4 bg-gray-100 rounded w-1/3"></div>
            <div className="h-3 bg-gray-100 rounded w-1/4"></div>
        </div>
        <div className="h-4 bg-gray-100 rounded w-16"></div>
    </div>
);

// New Component: Circular Progress Timer for Booking
const BookingProgress: React.FC<{ targetDate: string, createdAt?: string }> = ({ targetDate, createdAt }) => {
    const [percentage, setPercentage] = useState(0);
    const [color, setColor] = useState('text-blue-500');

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
                setColor('text-blue-500');
            } else if (percent <= 80) {
                setColor('text-orange-500');
            } else {
                setColor('text-red-500');
            }
        };

        updateProgress();
        const interval = setInterval(updateProgress, 60000); // Update every minute
        return () => clearInterval(interval);
    }, [targetDate, createdAt]);

    // SVG parameters
    const radius = 20;
    const stroke = 3;
    const normalizedRadius = radius - stroke * 2;
    const circumference = normalizedRadius * 2 * Math.PI;
    const strokeDashoffset = circumference - (percentage / 100) * circumference;

    return (
        <div className="relative w-12 h-12 flex items-center justify-center">
            <svg height={radius * 2} width={radius * 2} className="transform -rotate-90">
                <circle
                    stroke="#E5E7EB"
                    strokeWidth={stroke}
                    fill="transparent"
                    r={normalizedRadius}
                    cx={radius}
                    cy={radius}
                />
                <circle
                    stroke="currentColor"
                    fill="transparent"
                    strokeWidth={stroke}
                    strokeDasharray={circumference + ' ' + circumference}
                    style={{ strokeDashoffset, transition: 'stroke-dashoffset 0.5s ease-in-out' }}
                    strokeLinecap="round"
                    r={normalizedRadius}
                    cx={radius}
                    cy={radius}
                    className={color}
                />
            </svg>
             {/* Optional: Add a small dot or icon in center if needed, or keep clean */}
            <div className={`absolute inset-0 flex items-center justify-center text-[10px] font-bold ${color}`}>
                 {Math.round(percentage)}%
            </div>
        </div>
    );
};

const formatBookingDateTime = (isoString: string): string => {
    const date = new Date(isoString);
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${hours}:${minutes}, ${day}/${month}/${year}`;
};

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
      setActiveTab(tab);
      if (onTabChange) onTabChange(tab);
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
          return matchName;
      }).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()); // Sort ascending for bookings
  }, [bookings, searchTerm]);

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

  // --- Grouping Logic for Bills ---
  const groupedBills = useMemo(() => {
    return (visibleItems as Bill[]).reduce((acc, bill) => {
        const category = getBillDateCategory(bill.date);
        if (!acc[category]) {
            acc[category] = [];
        }
        acc[category].push(bill);
        return acc;
    }, {} as Record<string, Bill[]>);
  }, [visibleItems]);

  // --- Grouping Logic for Bookings ---
  const groupedBookings = useMemo(() => {
      const today = new Date();
      today.setHours(0,0,0,0);
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);

      return (visibleItems as Booking[]).reduce((acc, booking) => {
          const bDate = new Date(booking.date);
          bDate.setHours(0,0,0,0);
          
          let category = '';
          if (bDate.getTime() === today.getTime()) category = 'Hôm nay';
          else if (bDate.getTime() === tomorrow.getTime()) category = 'Ngày mai';
          else category = `${bDate.getDate()}/${bDate.getMonth() + 1}/${bDate.getFullYear()}`;

          if (!acc[category]) acc[category] = [];
          acc[category].push(booking);
          return acc;
      }, {} as Record<string, Booking[]>);
  }, [visibleItems]);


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

  const categories = activeTab === 'bills' ? Object.keys(groupedBills) : Object.keys(groupedBookings);

  return (
    <div className="space-y-6 pb-[40px]">
       <div className="flex justify-between items-center">
        <div>
          <h2 className="text-3xl font-bold text-text-main tracking-tight">
              {activeTab === 'bills' ? 'Hóa Đơn' : 'Đặt Lịch'}
          </h2>
          <p className="text-text-light mt-1">
              {activeTab === 'bills' ? 'Danh sách hóa đơn' : 'Quản lý lịch hẹn'}
          </p>
        </div>
        <button
            onClick={handleAddNewClick}
            className="flex items-center gap-2 px-5 py-3 bg-primary text-white rounded-2xl shadow-lg shadow-primary/30 hover:bg-primary-hover transition-all transform hover:-translate-y-0.5 font-semibold"
            >
            <PlusIcon className="w-5 h-5" />
            <span className="hidden sm:inline">Tạo Mới</span>
        </button>
      </div>
      
      {/* Tab Switcher */}
      <div className="flex p-1 bg-gray-100 rounded-2xl w-fit">
          <button
            onClick={() => handleTabSwitch('bills')}
            className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === 'bills' ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
          >
              Hóa Đơn
          </button>
          <button
            onClick={() => handleTabSwitch('bookings')}
            className={`px-6 py-2 rounded-xl text-sm font-bold transition-all ${activeTab === 'bookings' ? 'bg-white text-primary shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
          >
              Đặt Lịch
          </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
        {/* Search Bar */}
        <div className="relative group flex-grow">
            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                <MagnifyingGlassIcon className="w-5 h-5 text-gray-400 group-focus-within:text-primary transition-colors" />
            </div>
            <input
                type="text"
                placeholder="Tìm tên khách..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-11 pr-4 py-3.5 border-none rounded-2xl outline-none text-text-main placeholder:text-gray-400 bg-white shadow-card focus:shadow-md focus:ring-2 focus:ring-primary/20 transition-all duration-300"
            />
        </div>
        
        {/* Date Filter (Only for Bills) */}
        {activeTab === 'bills' && (
            <div className="relative group sm:w-48">
                <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <CalendarDaysIcon className="w-5 h-5 text-gray-400 group-focus-within:text-primary transition-colors" />
                </div>
                <input
                    type={filterDate ? "date" : "text"}
                    value={filterDate}
                    onChange={handleDateChange}
                    onFocus={(e) => {
                        e.target.type = 'date';
                        e.target.showPicker?.();
                    }}
                    onBlur={(e) => {
                        if (!e.target.value) {
                            e.target.type = 'text';
                        }
                    }}
                    onClick={(e) => {
                        e.currentTarget.type = 'date';
                        e.currentTarget.showPicker?.();
                    }}
                    onKeyDown={(e) => e.preventDefault()}
                    className="w-full pl-11 pr-10 py-3.5 border-none rounded-2xl outline-none text-text-main bg-white shadow-card focus:shadow-md focus:ring-2 focus:ring-primary/20 transition-all duration-300 [color-scheme:light] placeholder:text-gray-400 cursor-pointer caret-transparent"
                    placeholder="Chọn ngày"
                />
                {filterDate && (
                    <button 
                        onClick={handleClearDate}
                        className="absolute inset-y-0 right-0 pr-4 flex items-center cursor-pointer text-gray-400 hover:text-primary transition-colors"
                    >
                        <XMarkIcon className="w-5 h-5" />
                    </button>
                )}
            </div>
        )}
      </div>

      {categories.length > 0 ? (
        <div className="space-y-6">
          {categories.map(category => (
            <div key={category}>
              <h3 className="text-sm font-bold text-gray-400 uppercase tracking-wider mb-3 px-2">{category}</h3>
              <div className="grid grid-cols-1 gap-3">
                {activeTab === 'bills' ? (
                     // --- BILL LIST RENDER ---
                    groupedBills[category].map(bill => (
                        <div key={bill.id} onClick={() => void showBill(bill)} className="group bg-white p-4 rounded-3xl shadow-card hover:shadow-lg transition-all duration-300 cursor-pointer border border-transparent hover:border-pink-200 relative overflow-hidden">
                            <div className="flex items-center gap-4">
                                {/* Icon Avatar */}
                                <div className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 shadow-sm bg-pink-100 text-primary">
                                    <BillIcon className="w-6 h-6" />
                                </div>

                                {/* Info */}
                                <div className="flex-grow min-w-0">
                                    <div className="flex justify-between items-center mb-0.5">
                                        <h4 className="text-base font-bold text-text-main truncate">{bill.customerName}</h4>
                                    </div>
                                    <div className="flex flex-col sm:flex-row sm:items-center text-xs text-text-light gap-1 sm:gap-3">
                                        <span className="whitespace-nowrap opacity-60">{formatDateTime(bill.date).split(' ')[1]}</span>
                                        <p className="truncate opacity-80 sm:border-l sm:border-gray-200 sm:pl-3">{(previews.get(bill.id) ?? bill.items).map(i => i.name).join(', ')}</p>
                                    </div>
                                </div>

                                {/* Actions & Price */}
                                <div className="flex items-center gap-3 sm:gap-5 shrink-0 pl-2">
                                    <span className="font-bold text-primary whitespace-nowrap text-base">{formatCurrency(bill.total)}</span>
                                    
                                    <div className="flex items-center gap-1">
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); onEdit(bill); }} 
                                            className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-full transition-colors"
                                            title="Sửa"
                                        >
                                            <PencilIcon className="w-5 h-5" />
                                        </button>
                                        <button 
                                            onClick={(e) => handleDeleteClick(e, bill, 'bill')}
                                            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                                            title="Xóa"
                                        >
                                            <TrashIcon className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                    ))
                ) : (
                    // --- BOOKING LIST RENDER ---
                     groupedBookings[category].map(booking => (
                        <div key={booking.id} className="group bg-white p-4 rounded-3xl shadow-card hover:shadow-lg transition-all duration-300 border border-transparent hover:border-blue-200 relative overflow-hidden">
                             <div className="flex items-center gap-4">
                                {/* Timer Progress Avatar - Pass createdAt here */}
                                <div className="shrink-0">
                                    <BookingProgress targetDate={booking.date} createdAt={booking.createdAt} />
                                </div>

                                {/* Info */}
                                <div className="flex-grow min-w-0">
                                    <div className="flex justify-between items-center mb-0.5">
                                        <h4 className="text-base font-bold text-text-main truncate">{booking.customerName}</h4>
                                    </div>
                                    <div className="flex flex-col text-xs text-text-light gap-1">
                                        {/* Date and Time: HH:mm, dd/MM/yyyy */}
                                        <span className="font-bold text-blue-500">
                                            {formatBookingDateTime(booking.date)}
                                        </span>
                                        {/* Service list: separated by commas, full text */}
                                        <p className="opacity-80 whitespace-normal line-clamp-2 leading-relaxed">
                                            {(previews.get(booking.id) ?? booking.items).map(i => i.name).join(', ')}
                                        </p>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-3 sm:gap-5 shrink-0 pl-2">
                                    <div className="flex flex-col items-end">
                                        <span className="font-bold text-gray-600 whitespace-nowrap text-base">{formatCurrency(booking.total)}</span>
                                        {booking.note && <span className="text-[10px] text-gray-400 italic max-w-[80px] truncate">{booking.note}</span>}
                                    </div>
                                    
                                    <div className="flex items-center gap-1">
                                        <button 
                                            onClick={(e) => { e.stopPropagation(); if (onEditBooking) onEditBooking(booking); }} 
                                            className="p-2 text-gray-400 hover:text-blue-500 hover:bg-blue-50 rounded-full transition-colors"
                                            title="Sửa"
                                        >
                                            <PencilIcon className="w-5 h-5" />
                                        </button>
                                        <button 
                                            onClick={(e) => handleDeleteClick(e, booking, 'booking')}
                                            className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-full transition-colors"
                                            title="Xóa"
                                        >
                                            <TrashIcon className="w-5 h-5" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>
                     ))
                )}
              </div>
            </div>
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
        <div className="text-center py-20 px-6">
          <div className="bg-white w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-floating">
            <MagnifyingGlassIcon className="w-10 h-10 text-primary/50" />
          </div>
          <p className="text-xl font-bold text-text-main">Không tìm thấy {activeTab === 'bills' ? 'hóa đơn' : 'lịch hẹn'}</p>
          <p className="text-text-light mt-2 max-w-xs mx-auto">
             Hãy thử tìm kiếm với từ khóa khác hoặc tạo mới.
          </p>
        </div>
      )}

      {viewingBill && (
        <BillViewModal bill={viewingBill} onClose={() => setViewingBill(null)} shopName={shopName} billTheme={billTheme} />
      )}
      
      {/* Scroll To Top Button */}
      {showScrollTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-28 right-6 z-40 bg-white text-primary p-3 rounded-full shadow-floating hover:bg-gray-50 transition-all duration-300 animate-bounce-short border border-pink-100"
          aria-label="Lên đầu trang"
        >
          <ArrowUpIcon className="w-6 h-6" />
        </button>
      )}

      {/* Delete Confirmation Modal */}
      {deleteConfirmId && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-[60] p-4" onClick={() => setDeleteConfirmId(null)}>
            <div className="bg-white w-full max-w-sm rounded-3xl shadow-floating p-6 animate-in fade-in zoom-in duration-200" onClick={(e) => e.stopPropagation()}>
                <h3 className="text-xl font-bold text-text-main mb-2">Xác nhận xóa</h3>
                <p className="text-text-light mb-6">
                    Bạn có chắc chắn muốn xóa {deleteType === 'bill' ? 'hóa đơn' : 'lịch hẹn'} này không? Hành động này không thể hoàn tác.
                </p>
                <div className="flex justify-end gap-3">
                    <button 
                        onClick={() => setDeleteConfirmId(null)} 
                        className="px-5 py-2.5 bg-gray-100 text-text-main rounded-2xl font-bold hover:bg-gray-200 transition-colors"
                    >
                        Hủy
                    </button>
                    <button 
                        onClick={confirmDelete} 
                        className="px-5 py-2.5 bg-red-500 text-white rounded-2xl font-bold hover:bg-red-600 transition-colors shadow-lg shadow-red-500/30"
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
