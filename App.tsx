
import React, { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import type { Bill, Booking, View, Customer } from './types';
import { useLocalSales } from './hooks/useLocalSales';
import useServices from './hooks/useServices';
import useCustomers from './hooks/useCustomers';
import { useShopSettings } from './hooks/useShopSettings';
import BillList from './components/BillList';
import BillViewModal from './components/BillViewModal';
import SuccessToast, { successToastDuration } from './components/SuccessToast';
import { prepareCashierSuccess } from './lib/cashierSuccess';
import BookingPushDetail from './components/BookingPushDetail';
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
import { UsersIcon, CloudArrowDownIcon, Cog6ToothIcon, SwatchIcon, ArrowRightOnRectangleIcon, CheckIcon } from './components/icons';
import TodayBookings from './components/TodayBookings';
import { usingCloudData, usingDataEmulator, usingProduction, usingStaging } from './lib/firebase';
import type { useCloudWorkspace, ActionResult } from './hooks/useCloudWorkspace';
import { observedVersion } from './lib/data/observedVersion';
import type { Revision } from './lib/data/firestoreRepositoryV2';
import { useSessionDraft } from './hooks/useSessionDraft';
import { appBuildId } from './lib/pwaUpdate';
import { useMobileNavigation } from './hooks/useMobileNavigation';

const workspaceNavigation = [
  { view: 'dashboard', label: 'Tổng quan', Icon: HouseIcon },
  { view: 'list', label: 'Hóa đơn', Icon: ReceiptIcon },
  { view: 'services', label: 'Dịch vụ', Icon: TagIcon },
  { view: 'customers', label: 'Khách hàng', Icon: UsersThreeIcon },
] as const;

export type AppProps = { uid: string; onOpenAccount: () => void; account: MobileAccountDetails; sessionLocked?: boolean };
type LocalSalesData = ReturnType<typeof useLocalSales>;
type LocalData = Omit<LocalSalesData, 'convertBooking'> & ReturnType<typeof useServices>
  & ReturnType<typeof useCustomers> & ReturnType<typeof useShopSettings>;
type AppData = { [K in keyof LocalData]: K extends 'addBill'
  ? (bill: Omit<Bill, 'id'>) => Bill | false | Promise<Bill | false>
  : LocalData[K] extends (...args: infer Args) => void ? (...args: Args) => ActionResult : LocalData[K] };
type CloudWorkspace = ReturnType<typeof useCloudWorkspace>;

function LocalApp(props: AppProps) {
  const { convertBooking, ...sales } = useLocalSales(props.uid);
  const data = { ...sales, ...useServices(props.uid), ...useCustomers(props.uid), ...useShopSettings(props.uid) };
  return <AppView {...props} data={data} convertLocalBooking={convertBooking} />;
}

const CloudApp = import.meta.env.DEV || import.meta.env.MODE === 'iphone-emulator' || import.meta.env.MODE === 'staging' || __NAIL_PROD_BUILD__
  ? React.lazy(() => import('./components/CloudApp'))
  : null;

export const AppView: React.FC<AppProps & {
  data: AppData; cloud?: CloudWorkspace; convertLocalBooking?: LocalSalesData['convertBooking'];
}> = ({ uid, onOpenAccount, account, sessionLocked, data, cloud, convertLocalBooking }) => {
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
  const [createdBill, setCreatedBill] = useState<Bill | null>(null);
  const [successNotice, setSuccessNotice] = useState<{ startedAt: number; message: string }>();
  const toastStartedAt = successNotice?.startedAt;
  const showSuccess = (message: string) => setSuccessNotice({ startedAt: performance.now(), message });
  const notifyOnSuccess = async (result: ActionResult, message?: string) => {
    if (await result !== true) return false;
    if (message) showSuccess(message);
    return true;
  };
  const [localBillSaveFailed, setLocalBillSaveFailed] = useState(false);
  useEffect(() => {
    if (toastStartedAt === undefined) return;
    const timer = window.setTimeout(() => setSuccessNotice(undefined),
      Math.max(0, successToastDuration - (performance.now() - toastStartedAt)));
    return () => window.clearTimeout(timer);
  }, [toastStartedAt]);

  const [selectedBill, setSelectedBill] = useState<Bill | null>(null);
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [conversion, setConversion] = useState<{ source: Booking; from: View } | null>(null);
  const openingConversion = useRef(false);
  const [isSettingsMenuOpen, setIsSettingsMenuOpen] = useState(false);
  
  // State for Date Navigation (Calendar -> List)
  const [targetDate, setTargetDate] = useState<string | null>(null);
  const conversionDraft = useMemo(() => conversion ? { ...conversion.source, date: new Date().toISOString() } : null,
    [conversion]);

  // State for Shop Name Editor
  const [isEditingShopName, setIsEditingShopName] = useState(false);
  const [tempShopName, setTempShopName] = useState('');
  useSessionDraft(isEditingShopName && tempShopName !== shopName, isEditingShopName);
  const editShopVersion = useRef<Revision | null>(null);

  // State for Theme Selector
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false);
  useSessionDraft(false, isThemeModalOpen);

  // Persist Tab Selection in BillList
  const [activeListTab, setActiveListTab] = useState<'bills' | 'bookings'>('bills');
  const mobileNavigation = useMobileNavigation(currentView, activeListTab);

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
      if (!await notifyOnSuccess(stored, tempShopName.trim() !== shopName ? 'Lưu cài đặt thành công' : undefined)) return;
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
    if (!await notifyOnSuccess(stored, themeId !== billTheme ? 'Lưu cài đặt thành công' : undefined)) return;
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
    setLocalBillSaveFailed(false);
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
      setLocalBillSaveFailed(false);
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

  const finishConversion = (bill: Bill | null, playCashierSuccess?: () => void) => {
    if (conversion) {
      setCurrentView(conversion.from);
      setConversion(null);
    }
    if (bill) {
      setCreatedBill(bill);
      showSuccess('Chuyển lịch hẹn thành hóa đơn thành công');
      playCashierSuccess?.();
    }
  };

  const handleRetryUnknown = async () => {
    if (!cloud) return;
    const playCashierSuccess = cloud.retryingConversion ? prepareCashierSuccess() : undefined;
    const receipt = await cloud.retryUnknown();
    if (receipt && typeof receipt === 'object') finishConversion(receipt.bill, playCashierSuccess);
  };

  const onSaveItem = async (item: Bill) => {
      if (conversion) {
        setLocalBillSaveFailed(false);
        const playCashierSuccess = prepareCashierSuccess();
        if (cloud) {
          const receipt = await cloud.convert(conversion.source, item);
          if (receipt) finishConversion(receipt.bill, playCashierSuccess);
        } else {
          const receipt = await convertLocalBooking?.(conversion.source, item);
          if (!receipt) setLocalBillSaveFailed(true);
          else if (receipt.status === 'created') finishConversion(receipt.bill, playCashierSuccess);
          else if (receipt.status === 'already-completed') finishConversion(null);
          else alert('Lịch hẹn đã thay đổi hoặc đã bị xóa. Hãy mở lại danh sách lịch hẹn.');
        }
        return;
      }
      if (!selectedBooking && !selectedBill && createModeRef.current === 'bill') {
        setLocalBillSaveFailed(false);
        const playCashierSuccess = prepareCashierSuccess();
        const savedBill = await addBill(item);
        if (!savedBill) {
          if (!cloud) setLocalBillSaveFailed(true);
          return;
        }
        setCreatedBill(savedBill);
        showSuccess('Tạo hóa đơn mới thành công');
        playCashierSuccess?.();
      } else if (selectedBill) {
        setLocalBillSaveFailed(false);
        if (await updateBill(item) !== true) {
          if (!cloud) setLocalBillSaveFailed(true);
          return;
        }
        showSuccess('Cập nhật hóa đơn thành công');
      } else {
        const result = selectedBooking ? updateBooking(item) : addBooking(item);
        if (!await notifyOnSuccess(result, selectedBooking ? 'Cập nhật lịch hẹn thành công' : 'Tạo lịch hẹn mới thành công')) return;
      }
      setCurrentView('list');
      setSelectedBill(null);
      setSelectedBooking(null);
  };

  const handleCancel = useCallback(() => {
    setLocalBillSaveFailed(false);
    setCurrentView(conversion?.from ?? (bills.length > 0 || bookings.length > 0 ? 'list' : 'dashboard'));
    setConversion(null);
    setSelectedBill(null);
    setSelectedBooking(null);
  }, [bills.length, bookings.length, conversion]);

  const handleConvertToBill = async (booking: Booking) => {
    if (openingConversion.current) return;
    openingConversion.current = true;
    try {
      const source = cloud ? await cloud.detail('bookings', booking.id) : booking;
      if (!source) return;
      setLocalBillSaveFailed(false);
      setConversion({ source, from: currentView });
      setSelectedBill(null);
      setSelectedBooking(null);
      setCurrentView('editor');
    } finally {
      openingConversion.current = false;
    }
  };

  const handleCustomerUpdateCascade = async (oldName: string, customerData: Customer) => {
    const { id, ...profile } = customerData;
    const saved = await (id ? updateCustomer(customerData) : addCustomer(cloud ? customerData : profile));
    if (saved !== true) return false;

    const oldNormalized = oldName.trim().toLowerCase();
    const newName = customerData.name.trim();
    if (!cloud && oldNormalized !== newName.toLowerCase()) {
      const matches = (row: Bill) => row.customerName.trim().toLowerCase() === oldNormalized;
      const results = await Promise.all([
        ...bills.filter(matches).map(row => updateBill({ ...row, customerName: newName })),
        ...bookings.filter(matches).map(row => updateBooking({ ...row, customerName: newName })),
      ]);
      if (results.some(result => result !== true)) return false;
    }
    showSuccess('Cập nhật khách hàng thành công');
    return true;
  };

  const handleFullCustomerDelete = async (customer: { id?: string, name: string }) => {
    const message = 'Xóa khách hàng thành công';
    if (cloud) {
      return customer.id ? notifyOnSuccess(cloud.removeRecord('customers', customer.id, observedVersion(customer)), message) : false;
    }

    const name = customer.name.trim().toLowerCase();
    const matches = (row: Bill) => row.customerName.trim().toLowerCase() === name;
    const results = await Promise.all([
      ...bills.filter(matches).map(row => deleteBill(row.id)),
      ...bookings.filter(matches).map(row => deleteBooking(row.id)),
      ...(customer.id ? [deleteCustomer(customer.id)] : []),
    ]);
    if (results.some(result => result !== true)) return false;
    showSuccess(message);
    return true;
  };

  // Determine if we are editing a booking
  // If selectedBooking is set, it's definitely a booking.
  // If selectedBill is set, it's definitely NOT a booking (even if it came from one).
  // If both are null, we rely on createModeRef.
  const isBookingEditor = !conversion && (selectedBooking !== null || (!selectedBill && createModeRef.current === 'booking'));

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <>
          <Dashboard bills={bills} businessZone={Boolean(cloud)} onAddBill={handleAddNewBill}
            onViewRevenueHistory={() => setCurrentView('revenue-calendar')} />
          <TodayBookings bookings={cloud?.todayBookings ?? bookings} onConvert={handleConvertToBill}
            previews={cloud?.todayPreviews} onViewAll={day => {
              setActiveListTab('bookings');
              setTargetDate(day);
              setCurrentView('list');
            }} />
        </>;
      case 'editor':
        return <BillEditor 
            linkCustomers={Boolean(cloud)}
            saving={cloud?.saving}
            bill={conversionDraft || selectedBill || selectedBooking}
            convertingBooking={Boolean(conversion)}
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
            addService={service => notifyOnSuccess(addService(service), 'Thêm dịch vụ mới thành công')}
            updateService={service => notifyOnSuccess(updateService(service), 'Cập nhật dịch vụ thành công')}
            deleteService={(id, expected) => notifyOnSuccess(
              cloud ? cloud.removeRecord('services', id, expected) : deleteService(id), 'Xóa dịch vụ thành công')}
            categories={categories}
            addCategory={name => notifyOnSuccess(addCategory(name), 'Thêm danh mục mới thành công')}
            updateCategory={category => notifyOnSuccess(updateCategory(category), 'Cập nhật danh mục thành công')}
            deleteCategory={(id, expected) => notifyOnSuccess(
              cloud ? cloud.removeCategory(id, expected) : deleteCategory(id), 'Xóa danh mục thành công')}
            reorderCategories={rows => notifyOnSuccess(reorderCategories(rows),
              rows.some((row, index) => row.id !== categories[index]?.id) ? 'Cập nhật danh mục thành công' : undefined)}
        />;
      case 'customers':
        return <CustomerList 
          linkCustomers={Boolean(cloud)}
          bills={bills} 
          customers={customers}
          onAddCustomer={customer => notifyOnSuccess(addCustomer(customer), 'Thêm khách hàng mới thành công')}
          onUpdateCustomer={handleCustomerUpdateCascade}
          onDeleteCustomer={handleFullCustomerDelete}
        />;
      case 'revenue-calendar':
        return <RevenueCalendar bills={bills} businessZone={Boolean(cloud)} onMonthChange={cloud?.setMonth}
          onBack={() => setCurrentView('dashboard')} onSelectDate={(date) => {
            setActiveListTab('bills');
            setTargetDate(date);
            setCurrentView('list');
          }} />;
      case 'list':
      default:
        return <BillList 
            serverRepository={cloud?.realtimeRepository}
            serverRefresh={cloud?.refresh}
            onReadError={cloud?.reportError}
            onServerDelete={cloud && ((group, id, version) => notifyOnSuccess(cloud.removeRecord(group, id, version),
              group === 'bills' ? 'Xóa hóa đơn thành công' : 'Xóa lịch hẹn thành công'))}
            loadBill={cloud ? id => cloud.detail('bills', id) : undefined}
            businessZone={Boolean(cloud)}
            bills={bills} 
            onEdit={handleEditBill} 
            onDelete={async id => {
              const confirmed = await deleteBill(id);
              if (confirmed === true) showSuccess('Xóa hóa đơn thành công');
              return confirmed;
            }}
            onAddNew={handleAddNewBill}
            billTheme={billTheme}
            initialDate={targetDate}
            onClearTargetDate={() => setTargetDate(null)}
            
            bookings={bookings}
            onEditBooking={handleEditBooking}
            onDeleteBooking={id => notifyOnSuccess(deleteBooking(id), 'Xóa lịch hẹn thành công')}
            onConvertToBill={handleConvertToBill}
            onAddNewBooking={handleAddNewBooking}
            initialTab={activeListTab}
            onTabChange={setActiveListTab} // Allow child to update parent tab state
        />;
    }
  };

  const activeDestination = currentView === 'revenue-calendar' ? 'dashboard'
    : currentView === 'editor' ? 'list' : currentView;

  const successToast = !sessionLocked && successNotice
    ? <SuccessToast key={successNotice.startedAt} {...successNotice} /> : null;
  const showCreatedBill = !sessionLocked && createdBill;

  return (
    <div className="app-shell min-h-screen font-sans text-text-main selection:bg-primary/20">
      {showCreatedBill ? (
        <BillViewModal bill={createdBill} billTheme={billTheme} notification={successToast}
          onClose={() => setCreatedBill(null)} />
      ) : successToast}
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
                  className="ui-button ui-button--secondary"
                >
                  Hủy
                </button>
                <button 
                  type="submit" 
                  className="ui-button ui-button--primary"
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
                  className="ui-button ui-button--secondary"
                >
                  Đóng
                </button>
             </div>
          </div>
        </div>
      )}

      <aside ref={mobileNavigation.navigation} className={currentView === 'editor' ? 'app-navigation app-navigation--editing' : 'app-navigation'}>
        <button type="button" onClick={openShopNameEditor} className="app-rail-brand" title="Đổi tên tiệm">
          <BrandLogo size={96} />
          {shopName !== 'Nail Spa' && <span className="mt-2 block break-words">{shopName}</span>}
        </button>
        <nav aria-label="Điều hướng chính" className="app-destinations"
          style={{ '--active-destination': workspaceNavigation.findIndex(({ view }) => view === activeDestination) } as React.CSSProperties}>
          {workspaceNavigation.map(({ view, label, Icon }) => (
            <button key={view} type="button" onClick={() => { setConversion(null); setCurrentView(view); }}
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
          {(usingDataEmulator || (usingCloudData && !usingStaging && !usingProduction)) && <span className="staging-indicator ml-auto lg:hidden">DEV</span>}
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
                    className="w-full text-left ui-button ui-button--ghost ui-button--menu"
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
                     className="w-full text-left ui-button ui-button--ghost ui-button--menu"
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
                    className="w-full text-left ui-button ui-button--ghost ui-button--menu"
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

        <main ref={mobileNavigation.content} className={currentView === 'editor' ? 'app-main app-main--editing' : 'app-main'}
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
                onClick={() => void handleRetryUnknown()} className="ml-2 font-semibold text-primary">Đối chiếu và thử lại</button>}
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
          {currentView === 'editor' && localBillSaveFailed && (
            <p role="alert" className="mb-4 rounded-xl border border-border bg-error-surface px-4 py-3 text-sm text-error">
              Chưa lưu được hóa đơn. Vui lòng thử lại.
            </p>
          )}
          <div data-workspace-view={currentView} className={cloud?.viewLoading ? 'invisible' : undefined}>
            {__NAIL_PUSH_DEV_ORIGIN__ && !sessionLocked && cloud?.realtimeRepository && (
              <BookingPushDetail key={uid} uid={uid} repository={cloud.realtimeRepository} />
            )}
            {(!cloud || cloud.ready) && renderView()}
          </div>
        </main>
      </div>
    </div>
  );
};

export default function App(props: AppProps) {
  if (!__NAIL_PROD_BUILD__ && !usingCloudData) return <LocalApp {...props} />;
  if (!CloudApp) throw new Error('Bản build thiếu workspace Firestore.');
  return <React.Suspense fallback={<ManicureLoading message="Đang tải dữ liệu…" />}>
    <CloudApp {...props} />
  </React.Suspense>;
}
