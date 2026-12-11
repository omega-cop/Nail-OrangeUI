
import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import type { Bill, Booking, View, Customer } from './types';
import useBills from './hooks/useBills';
import useServices from './hooks/useServices';
import useBookings from './hooks/useBookings';
import useCustomers from './hooks/useCustomers';
import { useShopSettings } from './hooks/useShopSettings';
import BillList from './components/BillList';
import BillEditor from './components/BillEditor';
import Dashboard from './components/Dashboard';
import BrandLogo from './components/BrandLogo';
import ServiceManager from './components/ServiceManager';
import CustomerList from './components/CustomerList';
import RevenueCalendar from './components/RevenueCalendar';
import ManicureLoading from './components/ManicureLoading';
import MobileAccount, { type MobileAccountDetails } from './components/MobileAccount';
import SeasonalHeader from './components/SeasonalHeader';
import { HouseIcon } from '@phosphor-icons/react/dist/csr/House';
import { ReceiptIcon } from '@phosphor-icons/react/dist/csr/Receipt';
import { TagIcon } from '@phosphor-icons/react/dist/csr/Tag';
import { UsersThreeIcon } from '@phosphor-icons/react/dist/csr/UsersThree';
import { UsersIcon, CloudArrowDownIcon, Cog6ToothIcon, SwatchIcon, BellIcon, ArrowRightOnRectangleIcon, CheckIcon, TrashIcon } from './components/icons';
import { formatSpecificDateTime } from './utils/dateUtils';
import { accountStorageKey } from './lib/accountStorage';
import { usingCloudData, usingDataEmulator, usingStaging } from './lib/firebase';
import type { useCloudWorkspace, ActionResult } from './hooks/useCloudWorkspace';
import { observedVersion } from './lib/data/observedVersion';
import type { Revision } from './lib/data/firestoreRepositoryV2';
import { useSessionDraft } from './hooks/useSessionDraft';
import { appBuildId } from './lib/pwaUpdate';

const workspaceNavigation = [
  { view: 'dashboard', label: 'Tổng quan', Icon: HouseIcon },
  { view: 'list', label: 'Hóa đơn', Icon: ReceiptIcon },
  { view: 'services', label: 'Dịch vụ', Icon: TagIcon },
  { view: 'customers', label: 'Khách hàng', Icon: UsersThreeIcon },
] as const;

export type AppProps = { uid: string; onOpenAccount: () => void; account: MobileAccountDetails; sessionLocked?: boolean };
type LocalData = ReturnType<typeof useBills> & ReturnType<typeof useBookings> & ReturnType<typeof useServices>
  & ReturnType<typeof useCustomers> & ReturnType<typeof useShopSettings>;
type AppData = { [K in keyof LocalData]: LocalData[K] extends (...args: infer Args) => void
  ? (...args: Args) => ActionResult : LocalData[K] };
type CloudWorkspace = ReturnType<typeof useCloudWorkspace>;

function LocalApp(props: AppProps) {
  const data = { ...useBills(props.uid), ...useServices(props.uid), ...useBookings(props.uid),
    ...useCustomers(props.uid), ...useShopSettings(props.uid) };
  return <AppView {...props} data={data} />;
}

const CloudApp = import.meta.env.DEV || import.meta.env.MODE === 'iphone-emulator' || import.meta.env.MODE === 'staging'
  ? React.lazy(() => import('./components/CloudApp'))
  : null;

export const AppView: React.FC<AppProps & { data: AppData; cloud?: CloudWorkspace }> = ({ uid, onOpenAccount, account, sessionLocked, data, cloud }) => {
  const notifiedBookingsKey = accountStorageKey(uid, 'nailSpaNotifiedBookings');
  const { bills, addBill, updateBill, deleteBill } = data;
  const { 
      services, addService, updateService, deleteService,
      categories, addCategory, updateCategory, deleteCategory, reorderCategories
  } = data;
  const { bookings, addBooking, updateBooking, deleteBooking } = data;
  const { customers, addCustomer, updateCustomer, deleteCustomer } = data;
  const { shopName, updateShopName, billTheme, updateBillTheme } = data;
  
  const [currentView, setCurrentView] = useState<View>('dashboard');
  const selectCloudView = cloud?.setView;
  const selectCloudMonth = cloud?.setMonth;
  useEffect(() => {
    selectCloudView?.(currentView);
    if (currentView === 'revenue-calendar') selectCloudMonth?.('');
  }, [currentView, selectCloudView, selectCloudMonth]);
  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState(false);
  
  // State for Date Navigation (Calendar -> List)
  const [targetDate, setTargetDate] = useState<string | null>(null);

  // State for Shop Name Editor
  const [isEditingShopName, setIsEditingShopName] = useState(false);
  const [tempShopName, setTempShopName] = useState('');
  useSessionDraft(isEditingShopName && tempShopName !== shopName, isEditingShopName);
  const editShopVersion = useRef<Revision | null>(null);

  // State for Theme Selector
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  useSessionDraft(false, isThemeModalOpen);

  // --- Notification / Booking Check Logic ---
  // Using a queue for multiple concurrent notifications
  const [dueBookingQueue, setDueBookingQueue] = useState<Booking[]>([]);
  
  // Persist notified IDs to localStorage so we don't spam users on reload, 
  // but we CAN catch up on missed notifications.
  const [notifiedBookingIds, setNotifiedBookingIds] = useState<Set<string>>(() => {
      if (cloud) return new Set();
      try {
          const stored = localStorage.getItem(notifiedBookingsKey);
          return stored ? new Set(JSON.parse(stored)) : new Set();
      } catch {
          return new Set();
      }
  });

  // Effect to save notified IDs
  useEffect(() => {
      if (cloud) return;
      try {
          localStorage.setItem(notifiedBookingsKey, JSON.stringify([...notifiedBookingIds]));
      } catch (error) {
          console.error("Error saving booking reminders", error);
      }
  }, [notifiedBookingIds, notifiedBookingsKey, Boolean(cloud)]);
  
  // Snooze Logic
  const [isSnoozeMode, setIsSnoozeMode] = useState(false);
  const [snoozeDuration, setSnoozeDuration] = useState<number | null>(null);
  useSessionDraft(isSnoozeMode && snoozeDuration !== null, isSnoozeMode);

  // Persist Tab Selection in BillList
  const [activeListTab, setActiveListTab] = useState<'bills' | 'bookings'>('bills');

  const settingsMenuRef = useRef<HTMLDivElement>(null);
  const createModeRef = useRef<'bill' | 'booking'>('bill');

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsMenuRef.current && !settingsMenuRef.current.contains(event.target as Node)) {
        setIsSettingsMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [currentView]);

  // --- Booking Timer Logic (Catch-up Mechanism) ---
  const reminderBookings = cloud?.dueBookings ?? bookings;
  const refreshDueQueue = Boolean(cloud?.dueReady);
  useEffect(() => {
    if (!refreshDueQueue) return;
    const current = new Map(reminderBookings.map(booking => [booking.id, booking]));
    setDueBookingQueue(queue => {
      const next = queue.flatMap(booking => {
        const active = current.get(booking.id);
        return active && Date.parse(active.date) <= Date.now() ? [active] : [];
      });
      return next.length === queue.length && next.every((booking, index) => booking === queue[index]) ? queue : next;
    });
  }, [refreshDueQueue, reminderBookings]);
  useEffect(() => {
      const checkBookings = () => {
          const now = new Date();
          const newDueBookings: Booking[] = [];
          
          reminderBookings.forEach(booking => {
              const bookingDate = new Date(booking.date);
              
              // CATCH-UP LOGIC:
              // 1. Check if booking time is NOW or IN THE PAST (bookingDate <= now)
              // 2. Check if we haven't notified yet (!notifiedBookingIds.has)
              // 3. Optional: Only catch up within last 24 hours to avoid notifying ancient bookings
              const isDue = bookingDate <= now;
              const isRecent = bookingDate.getTime() > (now.getTime() - 24 * 60 * 60 * 1000); // Within last 24h

              if (isDue && isRecent && !notifiedBookingIds.has(booking.id)) {
                   // Check if already in queue to avoid duplicates in state
                   setDueBookingQueue(prevQueue => {
                       if (prevQueue.some(b => b.id === booking.id)) return prevQueue;
                       return [...prevQueue, booking];
                   });
                   
                   setNotifiedBookingIds(prev => {
                       const next = new Set(prev);
                       next.add(booking.id);
                       return next;
                   });
              }
          });
      };

      // Check immediately on mount (to handle "opening the app" scenario)
      checkBookings();

      const intervalId = setInterval(checkBookings, 5000); // Check every 5 seconds
      return () => clearInterval(intervalId);
  }, [reminderBookings, notifiedBookingIds]);


  const handleDownloadData = async () => {
    try {
      const backupData = cloud ? await cloud.exportSnapshot() : {
        bills,
        services,
        categories,
        settings: { shopName, billTheme },
        bookings,
        customers,
      };
      if (!backupData) return;

      const blob = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const date = new Date().toISOString().split('T')[0];
      
      a.href = url;
      a.download = `nail-spa-backup-${date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setIsSettingsMenuOpen(false);
    } catch (error) {
      console.error("Failed to download data", error);
      alert("Đã xảy ra lỗi khi tải xuống dữ liệu.");
    }
  };

  // Handlers for Shop Name Editing
  const openShopNameEditor = () => {
    editShopVersion.current = cloud?.settingsVersion ?? null;
    setTempShopName(shopName);
    setIsEditingShopName(true);
  };

  const openBillTemplate = () => {
    editShopVersion.current = cloud?.settingsVersion ?? null;
    setIsThemeModalOpen(true);
    setIsSettingsMenuOpen(false);
  };

  const saveShopName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tempShopName.trim()) {
      const stored = cloud ? cloud.saveSettings({ shopName: tempShopName.trim() }, editShopVersion.current)
        : updateShopName(tempShopName.trim());
      if (await stored === false) return;
      setIsEditingShopName(false);
    }
  };

  // Themes Data
  const themes = [
    { id: 'default', name: 'Mặc định (Hồng)', color: 'bg-selected border-primary/40' },
    { id: 'blue', name: 'Chuyên nghiệp', color: 'bg-info-surface border-info/40' },
    { id: 'gold', name: 'Sang trọng', color: 'bg-receipt-gold-surface border-receipt-gold/40' },
    { id: 'green', name: 'Tươi mới', color: 'bg-success-surface border-success/40' },
    { id: 'orange', name: 'Năng động', color: 'bg-receipt-warm-surface border-receipt-warm/40' },
  ];

  const handleSelectTheme = async (themeId: string) => {
    const stored = cloud ? cloud.saveSettings({ billTheme: themeId }, editShopVersion.current) : updateBillTheme(themeId);
    if (await stored === false) return;
    setIsThemeModalOpen(false);
    setIsSettingsMenuOpen(false);
  };

  const customerNames = useMemo(() => {
    const names = bills.map(bill => bill.customerName.trim());
    const bookingNames = bookings.map(b => b.customerName.trim());
    // Also include manually added customer names
    const manualNames = customers.map(c => c.name.trim());
    return [...new Set([...names, ...bookingNames, ...manualNames])].filter(name => name); 
  }, [bills, bookings, customers]);

  // --- Bill/Booking Handlers ---

  const handleEditBill = async (bill: Bill) => {
    const detail = cloud ? await cloud.detail('bills', bill.id) : bill;
    if (!detail) return;
    setSelectedBill(detail);
    setSelectedBooking(null);
    setCurrentView('editor');
    setActiveListTab('bills'); // Ensure we return to bills tab
  };

  const handleEditBooking = async (booking: Booking) => {
    const detail = cloud ? await cloud.detail('bookings', booking.id) : booking;
    if (!detail) return;
    setSelectedBooking(detail);
    setSelectedBill(null);
    setCurrentView('editor');
    setActiveListTab('bookings'); // Ensure we return to bookings tab
  };
  
  const handleAddNewBill = () => {
      createModeRef.current = 'bill';
      setActiveListTab('bills'); // Prepare tab for return
      setSelectedBill(null);
      setSelectedBooking(null);
      setCurrentView('editor');
  };

  const handleAddNewBooking = () => {
      createModeRef.current = 'booking';
      setActiveListTab('bookings'); // Prepare tab for return
      setSelectedBill(null);
      setSelectedBooking(null);
      setCurrentView('editor');
  };

  // Actual Save Handler
  const onSaveItem = async (item: Bill) => {
      const result = selectedBooking ? updateBooking(item as Booking) : selectedBill ? updateBill(item)
        : createModeRef.current === 'booking' ? addBooking(item as Booking) : addBill(item);
      if (await result === false) return;
      setCurrentView('list');
      setSelectedBill(null);
      setSelectedBooking(null);
  };

  const handleCancel = useCallback(() => {
    setCurrentView(bills.length > 0 || bookings.length > 0 ? 'list' : 'dashboard');
    setSelectedBill(null);
    setSelectedBooking(null);
  }, [bills.length, bookings.length]);

  const handleConvertToBill = async (booking: Booking) => {
      if (window.confirm(`Xác nhận chuyển lịch hẹn của "${booking.customerName}" thành hóa đơn?`)) {
          if (cloud) { await cloud.convert(booking.id, observedVersion(booking)); return; }
          const { id, ...billData } = booking;
          const currentTimestamp = new Date().toISOString();
          const newBill = {
              ...billData,
              date: currentTimestamp
          };
          addBill(newBill); 
          deleteBooking(booking.id);
          alert("Đã chuyển thành hóa đơn thành công!");
      }
  };

  // --- Cascade Update Customer Logic ---
  const handleCustomerUpdateCascade = (oldName: string, customerData: Customer) => {
      if (cloud) return customerData.id ? updateCustomer(customerData) : addCustomer(customerData);
      // 1. Update (or Create if virtual) the Profile
      if (customerData.id) {
          updateCustomer(customerData);
      } else {
          // If editing a "virtual" customer (from bills), we create a real profile now
          const { id, ...dataWithoutId } = customerData;
          addCustomer(dataWithoutId);
      }

      // 2. Cascade Update to Bills & Bookings
      const normalizedOld = oldName.trim().toLowerCase();
      const normalizedNew = customerData.name.trim();

      // Only perform cascade if name changed
      if (normalizedOld !== normalizedNew.toLowerCase()) {
           let billUpdatedCount = 0;
           // Update Bills
           bills.forEach(b => {
               if (b.customerName.trim().toLowerCase() === normalizedOld) {
                   updateBill({ ...b, customerName: normalizedNew });
                   billUpdatedCount++;
               }
           });
           
           // Update Bookings
           bookings.forEach(b => {
               if (b.customerName.trim().toLowerCase() === normalizedOld) {
                   updateBooking({ ...b, customerName: normalizedNew });
               }
           });
           
           if (billUpdatedCount > 0) {
               console.log(`Updated ${billUpdatedCount} bills for customer rename.`);
           }
      }
  };

  // --- Cascade Delete Customer Logic ---
  const handleFullCustomerDelete = (customer: { id?: string, name: string }) => {
      if (cloud) return customer.id ? cloud.removeRecord('customers', customer.id, observedVersion(customer)) : false;
      // 1. Delete all bills for this customer
      const customerNameNormalized = customer.name.toLowerCase().trim();
      
      bills.forEach(b => {
          if (b.customerName.toLowerCase().trim() === customerNameNormalized) {
              deleteBill(b.id);
          }
      });

      // 2. Delete all bookings for this customer
      bookings.forEach(b => {
          if (b.customerName.toLowerCase().trim() === customerNameNormalized) {
              deleteBooking(b.id);
          }
      });

      // 3. Delete profile if exists
      if (customer.id) {
          deleteCustomer(customer.id);
      }
  };

  // --- Notification / Queue Handlers ---
  const currentDueBooking = dueBookingQueue.length > 0 ? dueBookingQueue[0] : null;

  const processNextBooking = () => {
      setDueBookingQueue(prev => prev.filter(booking => booking.id !== currentDueBooking?.id));
      // Reset states
      setIsSnoozeMode(false);
      setSnoozeDuration(null);
      setShowDeleteConfirmForDue(false);
  };

  const confirmDueBooking = async () => {
      if (currentDueBooking) {
          if (cloud) { if (await cloud.convert(currentDueBooking.id, observedVersion(currentDueBooking))) processNextBooking(); return; }
          const { id, ...billData } = currentDueBooking;
          // Set to current time when converting
          const newBill = { ...billData, date: new Date().toISOString() };
          addBill(newBill);
          deleteBooking(currentDueBooking.id);
          processNextBooking();
      }
  };

  const openSnoozeOptions = () => {
      setIsSnoozeMode(true);
  };

  const cancelSnooze = () => {
      setIsSnoozeMode(false);
      setSnoozeDuration(null);
  };

  const confirmSnooze = async () => {
      if (currentDueBooking && snoozeDuration) {
          const newDate = new Date(new Date().getTime() + snoozeDuration * 60000);
          const updatedBooking = { ...currentDueBooking, date: newDate.toISOString() };
          
          if (await updateBooking(updatedBooking) === false) return;
          // When snoozing, we update the booking time.
          // CRITICAL: We must remove it from `notifiedBookingIds` so the "Catch-up" logic
          // picks it up again when the new time arrives.
          setNotifiedBookingIds(prev => {
              const next = new Set(prev);
              next.delete(currentDueBooking.id);
              return next;
          });

          processNextBooking();
      }
  };
  
  const [showDeleteConfirmForDue, setShowDeleteConfirmForDue] = useState(false);

  const deleteDueBooking = async () => {
      if (currentDueBooking) {
          const answer = cloud ? await cloud.removeRecord('bookings', currentDueBooking.id, observedVersion(currentDueBooking))
            : await deleteBooking(currentDueBooking.id);
          if (answer === false) return;
          processNextBooking();
      }
  };

  // Determine if we are editing a booking
  // If selectedBooking is set, it's definitely a booking.
  // If selectedBill is set, it's definitely NOT a booking (even if it came from one).
  // If both are null, we rely on createModeRef.
  const isBookingEditor = selectedBooking !== null || (!selectedBill && createModeRef.current === 'booking');

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard bills={bills} businessZone={Boolean(cloud)} onAddBill={handleAddNewBill}
          onViewRevenueHistory={() => setCurrentView('revenue-calendar')} />;
      case 'editor':
        return <BillEditor 
            linkCustomers={Boolean(cloud)}
            saving={cloud?.saving}
            bill={selectedBill || selectedBooking} 
            onSave={onSaveItem} 
            onCancel={handleCancel} 
            services={services} 
            customerNames={customerNames} 
            customers={customers} // Pass full customers list
            categories={categories}
            isBooking={isBookingEditor}
        />;
      case 'services':
        return <ServiceManager 
            saving={cloud?.saving}
            services={services} 
            addService={addService} 
            updateService={updateService} 
            deleteService={cloud ? (id, expected) => cloud.removeRecord('services', id, expected) : deleteService}
            categories={categories}
            addCategory={addCategory}
            updateCategory={updateCategory}
            deleteCategory={cloud ? cloud.removeCategory : deleteCategory}
            reorderCategories={reorderCategories}
        />;
      case 'customers':
        return <CustomerList 
          linkCustomers={Boolean(cloud)}
          bills={bills} 
          customers={customers}
          onAddCustomer={addCustomer}
          onUpdateCustomer={handleCustomerUpdateCascade}
          onDeleteCustomer={handleFullCustomerDelete}
        />;
      case 'revenue-calendar':
        return <RevenueCalendar bills={bills} businessZone={Boolean(cloud)} onMonthChange={cloud?.setMonth}
          onBack={() => setCurrentView('dashboard')} onSelectDate={(date) => {
            if (cloud) setActiveListTab('bills');
            setTargetDate(date);
            setCurrentView('list');
          }} />;
      case 'list':
      default:
        return <BillList 
            serverRepository={cloud?.realtimeRepository}
            serverRefresh={cloud?.refresh}
            onReadError={cloud?.reportError}
            onServerDelete={cloud?.removeRecord}
            loadBill={cloud ? id => cloud.detail('bills', id) : undefined}
            businessZone={Boolean(cloud)}
            bills={bills} 
            onEdit={handleEditBill} 
            onDelete={deleteBill} 
            onAddNew={handleAddNewBill}
            shopName={shopName}
            billTheme={billTheme}
            initialDate={targetDate}
            onClearTargetDate={() => setTargetDate(null)}
            
            bookings={bookings}
            onEditBooking={handleEditBooking}
            onDeleteBooking={deleteBooking}
            onConvertToBill={handleConvertToBill}
            onAddNewBooking={handleAddNewBooking}
            initialTab={activeListTab}
            onTabChange={setActiveListTab} // Allow child to update parent tab state
        />;
    }
  };

  const activeDestination = currentView === 'revenue-calendar' ? 'dashboard'
    : currentView === 'editor' ? 'list' : currentView;

  return (
    <div className="app-shell min-h-screen font-sans text-text-main selection:bg-primary/20">
      {/* Shop Name Edit Modal */}
      {isEditingShopName && (
        <div className="fixed inset-0 bg-overlay-soft/20 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="bg-surface p-6 rounded-3xl shadow-floating w-full max-w-sm">
            <h2 className="text-xl font-bold text-text-main mb-4">Đổi Tên Tiệm</h2>
            <form onSubmit={saveShopName} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-text-light mb-1">Tên Tiệm Mới</label>
                <input 
                  type="text" 
                  value={tempShopName}
                  onChange={(e) => setTempShopName(e.target.value)}
                  className="w-full px-4 py-3 border border-control rounded-2xl focus:outline-none focus:ring-2 focus:ring-primary/50 bg-background text-text-main placeholder-muted-strong"
                  placeholder="Nhập tên tiệm của bạn"
                  autoFocus
                />
              </div>
              <div className="flex justify-end space-x-2">
                <button 
                  type="button" 
                  onClick={() => setIsEditingShopName(false)}
                  className="px-5 py-2.5 text-sm font-semibold text-text-main bg-secondary rounded-2xl hover:bg-secondary-hover active:bg-secondary-pressed transition-colors"
                >
                  Hủy
                </button>
                <button 
                  type="submit" 
                  className="px-5 py-2.5 text-sm font-semibold text-on-primary bg-primary rounded-2xl hover:bg-primary-hover active:bg-primary-pressed shadow-lg shadow-primary/30 transition-all"
                >
                  Lưu
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Theme Selection Modal */}
      {isThemeModalOpen && (
        <div className="fixed inset-0 bg-overlay-soft/20 backdrop-blur-sm flex items-center justify-center z-[100] p-4">
          <div className="bg-surface p-6 rounded-3xl shadow-floating w-full max-w-sm">
             <h2 className="text-xl font-bold text-text-main mb-4">Chọn Giao Diện Hóa Đơn</h2>
             <div className="grid grid-cols-1 gap-3">
               {themes.map(theme => (
                 <button
                   key={theme.id}
                   onClick={() => handleSelectTheme(theme.id)}
                   className={`flex items-center p-3 rounded-2xl border-2 transition-all ${
                     billTheme === theme.id ? 'border-primary bg-selected' : 'border-transparent hover:bg-background'
                   }`}
                 >
                   <div className={`w-8 h-8 rounded-full border ${theme.color} mr-3 shadow-sm`}></div>
                   <span className={`font-medium ${billTheme === theme.id ? 'text-primary' : 'text-text-main'}`}>
                     {theme.name}
                   </span>
                 </button>
               ))}
             </div>
             <div className="mt-6 text-right">
                <button 
                  onClick={() => setIsThemeModalOpen(false)}
                  className="px-5 py-2.5 text-sm font-semibold text-text-main bg-secondary rounded-2xl hover:bg-secondary-hover active:bg-secondary-pressed transition-colors"
                >
                  Đóng
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Booking Due Notification Popup */}
      {currentDueBooking && !showDeleteConfirmForDue && (
          <div className="fixed inset-0 bg-overlay/60 backdrop-blur-sm flex items-center justify-center z-[110] p-4 animate-in fade-in duration-300">
              <div className="bg-surface p-6 rounded-3xl shadow-floating w-full max-w-sm border-2 border-primary/20 relative">
                  <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 w-20 h-20 bg-surface rounded-full p-2 shadow-lg">
                      <div className="w-full h-full bg-selected rounded-full flex items-center justify-center animate-bounce-short">
                          <BellIcon className="w-8 h-8 text-primary" />
                      </div>
                  </div>
                  
                  <div className="mt-8 text-center">
                      <h3 className="text-xl font-bold text-text-main">Nhắc Hẹn</h3>
                      <p className="text-muted-strong mt-2 text-sm">
                          Lịch hẹn của <strong className="text-primary text-base">{currentDueBooking.customerName}</strong>
                      </p>
                      <p className="font-semibold text-text-main text-lg mt-1">
                          {formatSpecificDateTime(currentDueBooking.date)}
                      </p>
                      {dueBookingQueue.length > 1 && (
                          <p className="text-xs text-icon mt-2">
                              (Còn {dueBookingQueue.length - 1} thông báo khác)
                          </p>
                      )}
                  </div>

                  {!isSnoozeMode ? (
                      <div className="mt-8 flex flex-col gap-3">
                          <button 
                              onClick={confirmDueBooking}
                              className="w-full py-3 bg-primary text-on-primary rounded-2xl font-bold hover:bg-primary-hover active:bg-primary-pressed shadow-lg shadow-primary/30 flex items-center justify-center gap-2"
                          >
                              <ArrowRightOnRectangleIcon className="w-5 h-5"/>
                              Chuyển sang hóa đơn
                          </button>
                          <button 
                              onClick={openSnoozeOptions}
                              className="w-full py-3 bg-surface border-2 border-border text-text-main rounded-2xl font-bold hover:bg-background flex items-center justify-center gap-2"
                          >
                              <CheckIcon className="w-5 h-5 text-icon"/>
                              Giữ lịch hẹn
                          </button>
                          <button 
                              onClick={() => setShowDeleteConfirmForDue(true)}
                              className="w-full py-3 bg-surface text-error rounded-2xl font-bold hover:bg-error-surface flex items-center justify-center gap-2"
                          >
                              <TrashIcon className="w-5 h-5"/>
                              Xóa lịch hẹn
                          </button>
                      </div>
                  ) : (
                      <div className="mt-6">
                           <p className="text-center text-sm font-semibold text-text-light mb-3">Chờ thêm:</p>
                           <div className="grid grid-cols-2 gap-3 mb-6">
                               {[5, 10, 15, 30].map(mins => (
                                   <button
                                      key={mins}
                                      onClick={() => setSnoozeDuration(mins)}
                                      className={`py-2 rounded-xl border-2 font-bold transition-all ${snoozeDuration === mins ? 'border-primary bg-primary-light text-primary' : 'border-border bg-surface text-muted-strong hover:bg-background'}`}
                                   >
                                       {mins} phút
                                   </button>
                               ))}
                           </div>
                           <div className="flex gap-3">
                                <button 
                                    onClick={cancelSnooze}
                                    className="flex-1 py-3 bg-secondary text-text-main rounded-2xl font-bold hover:bg-secondary-hover active:bg-secondary-pressed"
                                >
                                    Hủy
                                </button>
                                <button 
                                    onClick={confirmSnooze}
                                    disabled={!snoozeDuration}
                                    className={`flex-1 py-3 rounded-2xl font-bold transition-all shadow-lg ${snoozeDuration ? 'bg-primary text-on-primary hover:bg-primary-hover active:bg-primary-pressed shadow-primary/30' : 'bg-disabled text-on-disabled cursor-not-allowed'}`}
                                >
                                    Xác nhận
                                </button>
                           </div>
                      </div>
                  )}
              </div>
          </div>
      )}

      {/* Delete Confirmation for Notification */}
      {showDeleteConfirmForDue && (
           <div className="fixed inset-0 bg-overlay/60 z-[120] flex items-center justify-center p-4">
                <div className="bg-surface w-full max-w-sm rounded-3xl shadow-floating p-6">
                    <h3 className="text-xl font-bold text-text-main mb-2">Xác nhận xóa</h3>
                    <p className="text-text-light mb-6">
                        Bạn có chắc chắn muốn xóa lịch hẹn này không?
                    </p>
                    <div className="flex justify-end gap-3">
                        <button 
                            onClick={() => setShowDeleteConfirmForDue(false)} 
                            className="px-5 py-2.5 bg-secondary text-text-main rounded-2xl font-bold hover:bg-secondary-hover active:bg-secondary-pressed transition-colors"
                        >
                            Hủy
                        </button>
                        <button 
                            onClick={deleteDueBooking} 
                            className="px-5 py-2.5 bg-error text-on-primary rounded-2xl font-bold hover:bg-error-hover transition-colors shadow-lg shadow-error/30"
                        >
                            Xóa
                        </button>
                    </div>
                </div>
            </div>
      )}

      <aside className={currentView === 'editor' ? 'app-navigation app-navigation--editing' : 'app-navigation'}>
        <button type="button" onClick={openShopNameEditor} className="app-rail-brand" title="Đổi tên tiệm">
          <BrandLogo size={96} />
          {shopName !== 'Nail Spa' && <span className="mt-2 block break-words">{shopName}</span>}
        </button>
        <nav aria-label="Điều hướng chính" className="app-destinations"
          style={{ '--active-destination': workspaceNavigation.findIndex(({ view }) => view === activeDestination) } as React.CSSProperties}>
          {workspaceNavigation.map(({ view, label, Icon }) => (
            <button key={view} type="button" onClick={() => setCurrentView(view)}
              aria-current={activeDestination === view ? 'page' : undefined} className="app-destination">
              <Icon className="h-[1.375rem] w-[1.375rem] shrink-0" weight={activeDestination === view ? 'fill' : 'regular'} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </aside>

      <div className="app-workspace">
        <div className="app-toolbar">
          <SeasonalHeader />
          {!sessionLocked && (
            <MobileAccount key={uid} uid={uid} account={account} buildId={appBuildId} onAccount={onOpenAccount}
              onBackup={handleDownloadData} onTemplate={openBillTemplate} onRename={openShopNameEditor} />
          )}
          {usingDataEmulator && <span className="emulator-indicator ml-auto hidden lg:inline">Firebase Emulator</span>}
          {(usingDataEmulator || (usingCloudData && !usingStaging)) && <span className="staging-indicator ml-auto lg:hidden">DEV</span>}
          {usingStaging && <span className="staging-indicator ml-auto" title="Firebase DEV">DEV</span>}
          <div ref={settingsMenuRef} className="relative hidden lg:block">
            <button
              onClick={() => setIsSettingsMenuOpen(prev => !prev)}
              className="app-settings-button flex min-h-11 items-center gap-2 rounded-full px-2.5 sm:px-3 text-sm font-semibold transition-colors"
              aria-expanded={isSettingsMenuOpen}
              aria-label="Cài đặt"
              title="Cài đặt"
            >
              <Cog6ToothIcon className="h-5 w-5" />
              <span>Cài đặt</span>
            </button>
            {isSettingsMenuOpen && (
              <div className="app-toolbar-menu absolute right-0 mt-2 w-64 rounded-2xl z-20 overflow-hidden animate-in fade-in slide-in-from-top-1 duration-200">
                <div className="p-2">
                  <div className="px-3 py-2 text-[10px] font-bold text-icon uppercase tracking-wider">
                    Dữ liệu
                  </div>
                  <button
                    onClick={handleDownloadData}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-sm text-text-main rounded-2xl hover:bg-background transition-colors"
                  >
                    <CloudArrowDownIcon className="w-5 h-5 text-primary" />
                    <span>Sao lưu dữ liệu</span>
                  </button>

                  <div className="border-t border-border my-2"></div>

                  <div className="px-3 py-2 text-[10px] font-bold text-icon uppercase tracking-wider">
                    Giao diện
                  </div>
                  <button
                    onClick={openBillTemplate}
                     className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-sm text-text-main rounded-2xl hover:bg-background transition-colors"
                  >
                    <SwatchIcon className="w-5 h-5 text-primary" />
                    <span>Mẫu Hóa Đơn</span>
                  </button>
                  <div className="border-t border-border my-2"></div>
                  <button
                    onClick={() => {
                      setIsSettingsMenuOpen(false);
                      onOpenAccount();
                    }}
                    className="w-full text-left flex items-center gap-3 px-3 py-2.5 text-sm text-text-main rounded-2xl hover:bg-background transition-colors"
                  >
                    <UsersIcon className="w-5 h-5 text-primary" />
                    <span>Tài khoản</span>
                  </button>
                  <p className="px-3 pt-2 pb-1 text-xs text-text-light">Phiên bản {appBuildId}</p>
                </div>
              </div>
            )}
          </div>
        </div>

        <main className={currentView === 'editor' ? 'app-main app-main--editing' : 'app-main'}
          aria-busy={cloud?.loading || cloud?.viewLoading || cloud?.saving || undefined}>
          {cloud && (cloud.loading || cloud.viewLoading || cloud.checkingConnection || cloud.saving
            || cloud.error || cloud.saved || cloud.offline || cloud.outcomeUnknown) && (
            <div className={`mb-4 rounded-xl border border-border px-4 py-3 text-sm ${
              cloud.saving ? 'bg-info-surface text-info' : cloud.saved ? 'bg-success-surface text-success'
                : cloud.error && cloud.writeError !== 'unavailable' ? 'bg-error-surface text-error'
                : cloud.offline || cloud.outcomeUnknown || cloud.writeError === 'unavailable' ? 'bg-warning-surface text-warning'
                : 'bg-info-surface text-info'
            }`}>
              {cloud.saving ? <span role="status">Đang lưu…</span> : cloud.saved ? <span role="status">Đã lưu.</span> : cloud.error ? (
                <span role="alert">{cloud.writeError === 'unavailable' ? 'Mất kết nối Firebase. Thay đổi chưa lưu.' : cloud.error}</span>
              ) : (
                <span role="status">{cloud.offline ? cloud.viewLoading || !cloud.ready
                    ? 'Mất kết nối. Cần có mạng để tải phần dữ liệu còn thiếu.'
                    : 'Mất kết nối. Đang xem dữ liệu đã tải.'
                  : cloud.checkingConnection ? 'Đang kiểm tra kết nối…'
                  : cloud.loading || cloud.viewLoading ? 'Đang tải dữ liệu…' : 'Có lượt lưu chưa rõ kết quả.'}</span>
              )}
              {cloud.outcomeUnknown && <button type="button" disabled={cloud.loading || cloud.saving}
                onClick={() => void cloud.retryUnknown()} className="ml-2 font-semibold text-primary">Đối chiếu và thử lại</button>}
              {cloud.inspectConflict && !cloud.conflictPreview && <button type="button" disabled={cloud.loading || cloud.saving}
                onClick={() => void cloud.inspectConflict?.()} className="ml-2 font-semibold text-primary">Xem bản trên máy chủ</button>}
              {!cloud.outcomeUnknown && !cloud.inspectConflict && (cloud.error || cloud.offline) && <button type="button" disabled={cloud.loading || cloud.saving}
                onClick={() => void cloud.reload()} className="ml-2 font-semibold text-primary">Tải lại dữ liệu</button>}
              {cloud.conflictPreview && <section aria-label="Dữ liệu trên máy chủ" className="mt-2 max-h-48 max-w-sm overflow-auto border-t pt-2">
                <p className="font-semibold">Dữ liệu trên máy chủ</p>
                {cloud.conflictPreview.map((line, index) => <p key={index} className="break-words">{line}</p>)}
                <p className="mt-2 text-muted-strong">Bản nháp vẫn còn. Mở bản mới nhất để áp dụng lại thay đổi.</p>
                <button type="button" onClick={cloud.closeConflictPreview} className="mt-1 font-semibold text-primary">Đóng</button>
              </section>}
            </div>
          )}
          <div data-workspace-view={currentView} className={cloud?.viewLoading ? 'invisible' : undefined}>
            {(!cloud || cloud.ready) && renderView()}
          </div>
        </main>
      </div>
    </div>
  );
};

export default function App(props: AppProps) {
  if (!usingCloudData) return <LocalApp {...props} />;
  if (!CloudApp) throw new Error('Bản build thiếu workspace Firestore.');
  return <React.Suspense fallback={<ManicureLoading message="Đang tải dữ liệu…" />}>
    <CloudApp {...props} />
  </React.Suspense>;
}
