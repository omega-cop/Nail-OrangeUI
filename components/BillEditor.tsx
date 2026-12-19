
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { Bill, ServiceItem, PredefinedService, ServiceCategory, Booking, Customer } from '../types';
import { TrashIcon, ChevronDownIcon, ChevronUpIcon, CakeIcon } from './icons';
import { getTodayDateString, formatCurrency, getCurrentTimeString } from '../utils/dateUtils';
import { businessDate, businessDateBounds, businessTime } from '../lib/data/businessDates';
import { observedVersion, withObservedVersion } from '../lib/data/observedVersion';
import { useSessionDraft } from '../hooks/useSessionDraft';

interface BillEditorProps {
  bill: Bill | null;
  onSave: (bill: Bill) => Promise<void>;
  onCancel: () => void;
  services: PredefinedService[];
  categories?: ServiceCategory[];
  customerNames: string[];
  customers?: Customer[];
  isBooking?: boolean;
  linkCustomers?: boolean;
  saving?: boolean;
  convertingBooking?: boolean;
}

const BillEditor: React.FC<BillEditorProps> = ({ bill, onSave, onCancel, services, categories, customerNames,
  customers = [], isBooking = false, linkCustomers = false, saving: repositorySaving = false, convertingBooking = false }) => {
  const submitting = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const saving = repositorySaving || isSubmitting;
  const [customerName, setCustomerName] = useState('');
  const [customerId, setCustomerId] = useState<string>();
  const [date, setDate] = useState(getTodayDateString());
  const [time, setTime] = useState(getCurrentTimeString());
  const [items, setItems] = useState<ServiceItem[]>([]);
  const unitPrices = useRef(new Map<string, number>());
  const [suggestions, setSuggestions] = useState<{ name: string; id?: string; hint?: string }[]>([]);
  const [isSuggestionsVisible, setIsSuggestionsVisible] = useState(false);
  const [note, setNote] = useState('');
  const [birthdayAlert, setBirthdayAlert] = useState<string | null>(null);
  
  // Discount states
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [discountType, setDiscountType] = useState<'percent' | 'amount'>('amount');

  // Collapsible State
  const [isCustomerInfoOpen, setIsCustomerInfoOpen] = useState(true);
  const [dirty, setDirty] = useState(false);
  useSessionDraft(dirty);

  useEffect(() => {
    setDirty(false);
    unitPrices.current.clear();
    if (bill) {
      setCustomerName(bill.customerName);
      setCustomerId(bill.customerId);
      const billDate = new Date(bill.date);
      setDate(linkCustomers ? businessDate(bill.date) : billDate.toISOString().split('T')[0]);
      const hours = String(billDate.getHours()).padStart(2, '0');
      const minutes = String(billDate.getMinutes()).padStart(2, '0');
      setTime(linkCustomers ? businessTime(bill.date) : `${hours}:${minutes}`);
      
      const enrichedItems = bill.items.map(item => ({
        ...item,
        quantity: item.quantity || 1,
      }));
      for (const item of enrichedItems) unitPrices.current.set(item.id, item.price / item.quantity);
      setItems(enrichedItems);

      setDiscountValue(bill.discountValue || 0);
      setDiscountType(bill.discountType || 'amount');
      setNote((bill as any).note || ''); // Cast to any to access optional note property safely
      setIsCustomerInfoOpen(false); 
    } else {
      setCustomerName('');
      setCustomerId(undefined);
      const now = new Date().toISOString();
      setDate(linkCustomers ? businessDate(now) : getTodayDateString());
      setTime(linkCustomers ? businessTime(now) : getCurrentTimeString());
      setItems([{ id: linkCustomers ? crypto.randomUUID() : `temp-${Date.now()}`, serviceId: '', name: '', price: 0, quantity: 1 }]);
      setDiscountValue(0);
      setDiscountType('amount');
      setNote('');
      setIsCustomerInfoOpen(true);
    }
  }, [bill, linkCustomers]);

  // Birthday Check Effect
  useEffect(() => {
      if (!customerName || !customers.length) {
          setBirthdayAlert(null);
          return;
      }

      const normalizedInput = customerName.trim().toLowerCase();
      // Find customer exactly (case-insensitive)
      const customer = customers.find(c => linkCustomers ? c.id === customerId : c.name.trim().toLowerCase() === normalizedInput);

      if (customer && customer.dob) {
          try {
              // Parse YYYY-MM-DD manually to avoid timezone shifts
              const [year, month, day] = customer.dob.split('-').map(Number);
              const today = new Date();
              const currentMonth = today.getMonth() + 1; // getMonth is 0-indexed

              if (month === currentMonth) {
                  setBirthdayAlert(`Khách hàng có sinh nhật trong tháng này (${day}/${month}/${year})`);
                  return;
              }
          } catch (e) {
              // ignore invalid dates
          }
      }
      setBirthdayAlert(null);
  }, [customerName, customers, customerId, linkCustomers]);

  const updateSuggestions = (value: string) => {
    if (convertingBooking) return;
    if (value) {
        const input = value.toLowerCase();
        const profiles = linkCustomers ? customers.filter(row => row.name.toLowerCase().includes(input))
          .map(row => ({ name: row.name, id: row.id, hint: row.phone || row.id.slice(-6) })) : [];
        const names = new Set(profiles.map(profile => profile.name.toLowerCase()));
        const history = customerNames.filter(name => name.toLowerCase().includes(input)
          && name.toLowerCase() !== input && !names.has(name.toLowerCase())).map(name => ({ name }));
        const filteredSuggestions = [...profiles, ...history];
        setSuggestions(filteredSuggestions);
        setIsSuggestionsVisible(filteredSuggestions.length > 0);
    } else {
        setSuggestions([]);
        setIsSuggestionsVisible(false);
    }
  };

  const handleCustomerNameChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setCustomerName(value);
    if (!convertingBooking) setCustomerId(undefined);
    updateSuggestions(value);
  };

  const handleSuggestionClick = (name: string, id?: string) => {
    setDirty(true);
    setCustomerName(name);
    setCustomerId(id);
    setSuggestions([]);
    setIsSuggestionsVisible(false);
  };

  const handleItemChange = (index: number, selectedServiceId: string) => {
    const service = services.find(s => s.id === selectedServiceId);
    if (!service) return;

    const newItems = [...items];
    const item = { ...newItems[index] };
    item.serviceId = service.id;
    item.name = service.name;
    item.quantity = 1;
    
    // Handle Variable Price
    if (service.priceType === 'variable' && service.variants && service.variants.length > 0) {
        const defaultVariant = service.variants[0];
        item.price = defaultVariant.price;
        item.variantName = defaultVariant.name;
    } else {
        item.price = service.price;
        item.variantName = undefined;
    }

    newItems[index] = item;
    unitPrices.current.set(item.id, item.price);
    setItems(newItems);
  };

  const handleVariantChange = (index: number, variantName: string) => {
      const newItems = [...items];
      const item = { ...newItems[index] };
      const service = services.find(s => s.id === item.serviceId);
      
      if (service && service.variants) {
          const variant = service.variants.find(v => v.name === variantName);
          if (variant) {
              item.price = variant.price * item.quantity;
              unitPrices.current.set(item.id, variant.price);
              item.variantName = variant.name;
              newItems[index] = item;
              setItems(newItems);
          }
      }
  };

  const handleQuantityChange = (index: number, value: string) => {
    // Allow empty string to represent 0 temporarily for UX
    const newQuantity = value === '' ? 0 : parseInt(value);
    
    const newItems = [...items];
    const item = { ...newItems[index] };
    const service = services.find(s => s.id === item.serviceId);
    
    const snapshotPrice = linkCustomers || convertingBooking ? unitPrices.current.get(item.id) : undefined;
    if (snapshotPrice !== undefined) {
        item.quantity = isNaN(newQuantity) ? 0 : newQuantity;
        item.price = snapshotPrice * item.quantity;
        newItems[index] = item;
        setItems(newItems);
    } else if (service) {
        item.quantity = isNaN(newQuantity) ? 0 : newQuantity;
        
        let unitPrice = service.price;
        if (service.priceType === 'variable' && service.variants) {
            const variant = service.variants.find(v => v.name === item.variantName);
            if (variant) unitPrice = variant.price;
        }

        item.price = unitPrice * item.quantity;
        newItems[index] = item;
        setItems(newItems);
    }
  };

  const handleQuantityBlur = (index: number) => {
    const item = items[index];
    if (!item.quantity || item.quantity < 1) {
        // Reset to 1 if empty or 0 on blur
        handleQuantityChange(index, "1");
    }
  }

  const addItem = () => {
    setDirty(true);
    setItems([...items, { id: linkCustomers ? crypto.randomUUID() : `temp-${Date.now()}`, serviceId: '', name: '', price: 0, quantity: 1 }]);
  };

  const removeItem = (index: number) => {
    setDirty(true);
    const newItems = items.filter((_, i) => i !== index);
    setItems(newItems);
  };
  
  const calculateSubtotal = useCallback(() => {
    return items.reduce((sum, item) => sum + item.price, 0);
  }, [items]);

  const calculateDiscountAmount = useCallback(() => {
    const subtotal = calculateSubtotal();
    if (discountType === 'percent') {
        return Math.round(subtotal * (discountValue / 100));
    }
    return discountValue;
  }, [calculateSubtotal, discountType, discountValue]);

  const calculateTotal = useCallback(() => {
    const subtotal = calculateSubtotal();
    const discount = calculateDiscountAmount();
    return Math.max(0, subtotal - discount);
  }, [calculateSubtotal, calculateDiscountAmount]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || submitting.current) return;
    
    const finalItems = items.filter(item => item.serviceId);

    if (!customerName.trim()) {
        alert("Vui lòng điền tên khách hàng.");
        setIsCustomerInfoOpen(true);
        return;
    }

    if (finalItems.length === 0) {
        alert("Vui lòng thêm ít nhất một dịch vụ hợp lệ vào hóa đơn.");
        return;
    }
    
    const [hours, minutes] = time.split(':').map(Number);
    const finalDate = linkCustomers
      ? new Date(+businessDateBounds({ from: date, through: date }).start + (hours * 60 + minutes) * 60000)
      : new Date(date);
    if (!linkCustomers) finalDate.setHours(hours, minutes, 0, 0);

    // Validation for Booking: Cannot select past time
    if (isBooking) {
        const now = new Date();
        if (finalDate < now) {
            const diff = now.getTime() - finalDate.getTime();
            if (diff > 60000) { // 1 minute tolerance
                 alert("Thời gian đặt lịch không thể ở trong quá khứ!");
                 return;
            }
        }
    }

    const finalTotal = calculateTotal();

    const billData = {
      id: bill?.id || '',
      customerName: customerName.trim(),
      ...((linkCustomers || convertingBooking) && customerId ? { customerId } : {}),
      date: finalDate.toISOString(),
      items: finalItems,
      total: finalTotal,
      discountValue: discountValue,
      discountType: discountType,
      note: note.trim()
    };

    if (isBooking && bill && (bill as Booking).createdAt) {
        (billData as any).createdAt = (bill as Booking).createdAt;
    }

    submitting.current = true;
    setIsSubmitting(true);
    try {
      await onSave(withObservedVersion(billData as Bill, bill ? observedVersion(bill) : undefined));
    } finally {
      submitting.current = false;
      setIsSubmitting(false);
    }
  };

  const handleBlur = () => {
    setTimeout(() => {
      setIsSuggestionsVisible(false);
    }, 150);
  };

  // Sort services alphabetically for better UX
  const sortedServices = useMemo(() => {
    return [...services].sort((a, b) => a.name.localeCompare(b.name));
  }, [services]);

  const serviceOptions = useMemo(() => {
      if (!categories) {
          return sortedServices.map(service => (
              <option key={service.id} value={service.id}>{service.name}</option>
          ));
      }

      const groupedServices: Record<string, PredefinedService[]> = {};
      categories.forEach(cat => groupedServices[cat.id] = []);
      groupedServices['uncategorized'] = [];

      sortedServices.forEach(service => {
          if (service.categoryId && groupedServices[service.categoryId]) {
              groupedServices[service.categoryId].push(service);
          } else {
              groupedServices['uncategorized'].push(service);
          }
      });

      return (
          <>
              <option value="" disabled>-- Chọn dịch vụ --</option>
              {categories.map(cat => {
                  const catServices = groupedServices[cat.id];
                  if (!catServices || catServices.length === 0) return null;
                  return (
                      <optgroup key={cat.id} label={cat.name}>
                          {catServices.map(service => (
                              <option key={service.id} value={service.id}>{service.name}</option>
                          ))}
                      </optgroup>
                  );
              })}
              {groupedServices['uncategorized'].length > 0 && (
                  <optgroup label="Khác">
                      {groupedServices['uncategorized'].map(service => (
                          <option key={service.id} value={service.id}>{service.name}</option>
                      ))}
                  </optgroup>
              )}
          </>
      );
  }, [categories, sortedServices]);

  const inputBaseClasses = "mt-1 min-h-11 w-full min-w-0 max-w-full rounded-lg field-edge bg-background px-3 py-2.5 text-base text-text-main placeholder:text-muted-strong focus:bg-surface";
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const updateKeyboard = () => {
      setKeyboardOpen(viewport.scale === 1 && document.documentElement.clientHeight - viewport.height > 120);
    };
    updateKeyboard();
    viewport.addEventListener('resize', updateKeyboard);
    return () => viewport.removeEventListener('resize', updateKeyboard);
  }, []);

  return (
    <form onSubmit={handleSubmit} onChangeCapture={() => setDirty(true)} className={isBooking ? 'invoice-editor' : 'invoice-editor invoice-editor--refined'}
      data-keyboard-open={keyboardOpen ? 'true' : undefined}>
      <h2 className={isBooking ? 'mb-5 text-2xl font-bold tracking-tight sm:mb-7 sm:text-4xl' : 'workspace-title mb-5 sm:mb-7'}>
        {isBooking ? (bill ? 'Chỉnh sửa lịch hẹn' : 'Tạo lịch hẹn') : (bill && !convertingBooking ? 'Chỉnh sửa hóa đơn' : 'Tạo hóa đơn')}
      </h2>
      <div className="invoice-layout">
        <div className={isBooking ? 'min-w-0 space-y-4' : 'workspace-surface invoice-fields min-w-0 space-y-4'}>
        <section aria-label="Thông tin khách hàng" className="invoice-section rounded-2xl border border-border bg-surface px-4 sm:px-5">
            <button
              type="button"
              onClick={() => setIsCustomerInfoOpen(!isCustomerInfoOpen)}
              aria-expanded={isCustomerInfoOpen}
              className="min-h-14 w-full flex justify-between items-center gap-2 rounded-lg text-left hover:text-primary transition-colors"
            >
                <span className="font-bold text-text-main">Thông tin khách hàng</span>
                {isCustomerInfoOpen ? <ChevronUpIcon className="w-5 h-5 text-muted-strong"/> : <ChevronDownIcon className="w-5 h-5 text-muted-strong"/>}
            </button>

            {isCustomerInfoOpen && (
              <div className="invoice-customer-fields space-y-4 pb-4">
                  <div className="relative" onBlur={handleBlur}>
                  <label htmlFor="customerName" className="block text-sm font-medium text-text-main mb-1 pl-1">Tên Khách Hàng</label>
                  <input
                      id="customerName"
                      type="text"
                      value={customerName}
                      onChange={handleCustomerNameChange}
                      onFocus={() => updateSuggestions(customerName)}
                      autoComplete="off"
                      required
                      className={inputBaseClasses}
                      placeholder="ví dụ: Nguyễn Thị A"
                  />

                  {birthdayAlert && (
                    <div className="mt-2 flex items-center gap-2 text-warning bg-warning-surface px-3 py-2 rounded-xl text-sm font-medium animate-in fade-in slide-in-from-top-1 border border-warning/25">
                        <CakeIcon className="w-5 h-5 shrink-0" />
                        <span>{birthdayAlert}</span>
                    </div>
                  )}

                  {isSuggestionsVisible && suggestions.length > 0 && (
                      <ul className="absolute z-20 w-full bg-surface border border-border rounded-2xl shadow-lg max-h-48 overflow-y-auto mt-2 p-1">
                      {suggestions.map(({ name, id, hint }, index) => (
                          <li
                          key={id || index}
                          >
                          <button type="button" onMouseDown={event => event.preventDefault()}
                            onClick={() => handleSuggestionClick(name, id)}
                            className="w-full text-left px-4 py-2 hover:bg-primary-light rounded-xl text-sm">
                            {name}{hint && <span className="ml-2 text-xs text-muted-strong">{hint}</span>}
                          </button>
                          </li>
                      ))}
                      </ul>
                  )}
                  </div>
                  <div className="grid grid-cols-2 gap-3 [&>div]:min-w-0">
                      <div>
                      <label htmlFor="date" className="block text-sm font-medium text-text-main mb-1 pl-1">Ngày</label>
                      <input
                          id="date"
                          type="date"
                          value={date}
                          onChange={(e) => setDate(e.target.value)}
                          onClick={event => event.currentTarget.showPicker?.()}
                          required
                          min={isBooking ? (linkCustomers ? businessDate(new Date().toISOString()) : getTodayDateString()) : undefined}
                          className={`${inputBaseClasses} invoice-native-picker [color-scheme:light] cursor-pointer`}
                      />
                      </div>
                      <div>
                      <label htmlFor="time" className="block text-sm font-medium text-text-main mb-1 pl-1">Giờ</label>
                      <input
                          id="time"
                          type="time"
                          value={time}
                          onChange={(e) => setTime(e.target.value)}
                          onClick={event => event.currentTarget.showPicker?.()}
                          required
                          className={`${inputBaseClasses} invoice-native-picker [color-scheme:light] cursor-pointer`}
                      />
                      </div>
                  </div>
                  <div>
                      <label htmlFor="note" className="block text-sm font-medium text-text-main mb-1 pl-1">Ghi chú</label>
                      <textarea
                          id="note"
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          className={`${inputBaseClasses} min-h-[80px] resize-y`}
                          placeholder="Ghi chú thêm về khách hàng hoặc dịch vụ..."
                      />
                  </div>
              </div>
            )}
            {!isCustomerInfoOpen && customerName && (
                <div className="flex flex-wrap justify-between items-center gap-2 border-t border-divider py-3 text-sm text-muted-strong">
                    <span className="font-semibold text-text-main">{customerName}</span>
                    <span className="bg-secondary px-2 py-1 rounded-lg text-xs">{date} - {time}</span>
                </div>
            )}
        </section>
        <section aria-labelledby="invoice-services" className="invoice-section invoice-services rounded-2xl border border-border bg-surface px-4 py-4 sm:px-5">
          <h3 id="invoice-services" className="text-lg font-bold">Dịch vụ</h3>
          <div className="mt-2 divide-y divide-divider">
            {items.map((item, index) => {
              const serviceDef = services.find(service => service.id === item.serviceId);
              const hasVariants = serviceDef?.priceType === 'variable' && Boolean(serviceDef.variants?.length);

              return (
                <div key={item.id} className="flex flex-wrap items-end gap-x-3 gap-y-2 py-3">
                  <div className="min-w-0 basis-full sm:basis-[12rem] sm:flex-1 space-y-2">
                    <div>
                      <label htmlFor={`invoice-service-${index}`} className="block text-sm font-semibold text-muted-strong">
                        Dịch vụ {index + 1}
                      </label>
                      <div className="invoice-select">
                        <select id={`invoice-service-${index}`} value={item.serviceId} onChange={event => handleItemChange(index, event.target.value)}
                          required className={inputBaseClasses}>
                          {convertingBooking && item.serviceId && !serviceDef && (
                            <option value={item.serviceId}>{item.name}</option>
                          )}
                          {serviceOptions}
                        </select>
                        {!isBooking && <ChevronDownIcon className="invoice-select-icon" aria-hidden="true" />}
                      </div>
                    </div>
                    {hasVariants && (
                      <div>
                        <label htmlFor={`invoice-variant-${index}`} className="block text-sm font-semibold text-muted-strong">Biến thể</label>
                        <div className="invoice-select">
                          <select id={`invoice-variant-${index}`} value={item.variantName || ''} onChange={event => handleVariantChange(index, event.target.value)}
                            className={inputBaseClasses}>
                            {serviceDef?.variants?.map(variant => (
                              <option key={variant.id} value={variant.name}>{variant.name} ({formatCurrency(variant.price)})</option>
                            ))}
                          </select>
                          {!isBooking && <ChevronDownIcon className="invoice-select-icon" aria-hidden="true" />}
                        </div>
                      </div>
                    )}
                  </div>
                  {(serviceDef?.allowQuantity || (convertingBooking && item.serviceId)) && (
                    <label className="block w-24 text-sm font-semibold text-muted-strong">
                      Số lượng
                      <input type="number" min="1" value={item.quantity === 0 ? '' : item.quantity}
                        onChange={event => handleQuantityChange(index, event.target.value)} onBlur={() => handleQuantityBlur(index)}
                        className={inputBaseClasses} />
                    </label>
                  )}
                  <dl className="ml-auto min-w-0 pb-1 text-right">
                    <dt className="text-xs text-muted-strong">Thành tiền</dt>
                    <dd className="font-bold tabular-nums [overflow-wrap:anywhere]">{formatCurrency(item.price)}</dd>
                  </dl>
                  <button type="button" onClick={() => removeItem(index)} aria-label={`Xóa dịch vụ ${index + 1}`}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-muted-strong hover:bg-error-surface hover:text-error">
                    <TrashIcon className="h-5 w-5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
          <button type="button" onClick={addItem} className="invoice-add-service mt-2 min-h-11 w-full rounded-xl border border-control px-4 py-2 text-sm font-bold text-primary hover:bg-selected">
            <span aria-hidden="true" className="mr-1 text-lg">+</span> Thêm dịch vụ
          </button>
        </section>
        </div>
        <aside className="invoice-summary" aria-label="Tổng tiền và lưu">
          <section className="invoice-section invoice-payment rounded-2xl border border-border bg-surface px-4 py-4 sm:px-5 lg:rounded-none lg:border-0 lg:bg-transparent">
            <h3 className="text-lg font-bold">Thanh toán</h3>
            <label htmlFor="invoice-discount" className="mt-3 block text-sm font-semibold">Giảm giá</label>
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] rounded-lg field-edge bg-background">
              <input id="invoice-discount" type="number" inputMode="numeric" min="0" placeholder="0"
                value={discountValue === 0 ? '' : String(discountValue)}
                onChange={event => setDiscountValue(Math.max(0, parseFloat(event.target.value) || 0))}
                className="min-h-11 w-full bg-transparent px-3 text-base" />
              <select aria-label="Đơn vị giảm giá" value={discountType}
                onChange={event => setDiscountType(event.target.value as 'percent' | 'amount')}
                className="min-h-11 border-l border-control bg-transparent px-3 text-base">
                <option value="amount">VNĐ</option>
                <option value="percent">%</option>
              </select>
            </div>
            <dl className="mt-4 space-y-2 border-t border-divider pt-3 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-muted-strong">Tạm tính</dt><dd className="font-semibold tabular-nums">{formatCurrency(calculateSubtotal())}</dd>
              </div>
              {discountValue > 0 && (
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-strong">Giảm giá</dt><dd className="font-semibold tabular-nums text-error">− {formatCurrency(calculateDiscountAmount())}</dd>
                </div>
              )}
            </dl>
          </section>
          <div className="invoice-actions" aria-label="Thao tác lưu">
            <div className="invoice-action-content">
              <dl className="min-w-0">
                <dt className="text-xs font-semibold text-muted-strong">Tổng cộng</dt>
                <dd className="text-xl font-bold text-primary tabular-nums [overflow-wrap:anywhere] lg:text-2xl">{formatCurrency(calculateTotal())}</dd>
              </dl>
              <div className="invoice-action-buttons">
                <button type="button" onClick={onCancel} className="ui-button ui-button--secondary">Hủy</button>
                <button type="submit" disabled={saving} className="ui-button ui-button--primary">
                  {saving ? 'Đang lưu…' : isBooking ? 'Lưu lịch hẹn' : 'Lưu hóa đơn'}
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </form>
  );
};

export default BillEditor;
