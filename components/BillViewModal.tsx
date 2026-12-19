import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Bill } from '../types';
import { formatCurrency, formatSpecificDateTime } from '../utils/dateUtils';
import html2canvas from 'html2canvas';
import { ArrowDownTrayIcon, XMarkIcon } from './icons';
import receiptLogo from '../assets/branding/logo-master-1024.png';
import { createReceiptPaymentQr, receiptBank } from '../utils/receiptPayment';

interface BillViewModalProps {
  bill: Bill;
  onClose: () => void;
  billTheme?: string;
  notification?: React.ReactNode;
}

const receiptRules: Record<string, string> = {
  orange: 'border-receipt-warm',
  blue: 'border-info',
  gold: 'border-receipt-gold',
  green: 'border-success',
};

const BillViewModal: React.FC<BillViewModalProps> = ({ bill, onClose, billTheme = 'default', notification }) => {
  const titleId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const receiptRef = useRef<HTMLDivElement>(null);
  const [preparedFile, setPreparedFile] = useState<File | null>();
  const [captureAttempt, retryCapture] = useState(0);
  const [isSharing, setIsSharing] = useState(false);
  const isDownloading = preparedFile === undefined || isSharing;

  const subTotal = bill.items.reduce((sum, item) => sum + item.price, 0);
  const discountAmount = bill.total < subTotal ? subTotal - bill.total : 0;
  const hasDiscount = discountAmount > 0;
  const invoiceCode = bill.id.toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(-12);
  const paymentQr = useMemo(() => createReceiptPaymentQr(bill.total, invoiceCode), [bill.total, invoiceCode]);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const opener = document.activeElement;
    dialog.showModal();
    closeButtonRef.current?.focus({ preventScroll: true });
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!receiptRef.current) return;

    let active = true;
    setPreparedFile(undefined);
    const clone = receiptRef.current.cloneNode(true) as HTMLElement;
    const prepare = async () => {
      try {
        clone.style.position = 'absolute';
        clone.style.left = '-10000px';
        clone.style.top = '-10000px';
        clone.style.width = '420px';
        clone.setAttribute('aria-hidden', 'true');
        clone.querySelectorAll('[id]').forEach(element => element.removeAttribute('id'));
        document.body.appendChild(clone);
        await Promise.all([
          document.fonts.ready,
          ...Array.from(clone.querySelectorAll('img'), image => image.decode()),
        ]);
        if (!active) return;

        // Keep the entire receipt while limiting the canvas allocation on mobile.
        const { width, height } = clone.getBoundingClientRect();
        const scale = Math.min(3, Math.sqrt(4_000_000 / (width * height)));
        const canvas = await html2canvas(clone, { scale, backgroundColor: getComputedStyle(clone).backgroundColor });
        const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!active) return;
        if (!png) throw new Error('PNG export failed.');

        const date = new Date(bill.date).toISOString().split('T')[0];
        const filename = `HoaDon-${bill.customerName.replace(/\s+/g, '-')}-${date}.png`;
        setPreparedFile(new File([png], filename, { type: 'image/png' }));
      } catch (error) {
        if (active) {
          console.error('Receipt PNG preparation failed:', error);
          setPreparedFile(null);
          if (captureAttempt > 0) alert('Đã xảy ra lỗi khi tạo ảnh hóa đơn.');
        }
      } finally {
        clone.remove();
      }
    };
    void prepare();
    return () => {
      active = false;
      clone.remove();
    };
  }, [bill, billTheme, captureAttempt]);

  const handleDownloadImage = async () => {
    if (preparedFile === undefined || isSharing) return;
    if (preparedFile === null) {
      retryCapture(attempt => attempt + 1);
      return;
    }

    const files = [preparedFile];
    if (typeof navigator.share === 'function' && navigator.canShare?.({ files })) {
      setIsSharing(true);
      try {
        // Invoke share before any await so WebKit still has the tap's user activation.
        await navigator.share({ files });
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          console.error('Receipt file sharing failed:', error);
          alert('Không thể chia sẻ ảnh hóa đơn. Vui lòng thử lại.');
        }
      } finally {
        setIsSharing(false);
      }
      return;
    }

    const image = URL.createObjectURL(preparedFile);
    window.setTimeout(() => URL.revokeObjectURL(image), 60_000);
    const link = document.createElement('a');
    link.href = image;
    link.download = preparedFile.name;
    link.click();
  };

  return createPortal(
    <dialog ref={dialogRef} className="bill-view-dialog" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      {notification}
      <div className="bill-view-panel">
        <div className="bill-view-scroll" tabIndex={0} aria-label="Nội dung hóa đơn">
          <div ref={receiptRef} className="bill-receipt bg-surface text-text-main">
            <header className="bill-receipt-header">
              <img className="bill-receipt-logo" src={receiptLogo} width={120} height={120}
                alt="Thảo Lê Nail Beauty" />
              <h2 id={titleId}>HÓA ĐƠN DỊCH VỤ</h2>
              <p>Mã hóa đơn <span className="font-bold text-text-main">{invoiceCode}</span></p>
            </header>

            <div className="bill-receipt-body">
              <dl className="space-y-2 text-sm">
                <div className="bill-receipt-line">
                  <dt className="text-muted-strong">Khách hàng</dt>
                  <dd className="break-words text-right font-bold">{bill.customerName}</dd>
                </div>
                <div className="bill-receipt-line">
                  <dt className="text-muted-strong">Thời gian</dt>
                  <dd className="text-right font-semibold tabular-nums">{formatSpecificDateTime(bill.date)}</dd>
                </div>
              </dl>

              <section className={`mt-4 border-t pt-4 ${receiptRules[billTheme] ?? 'border-border'}`}>
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-strong">Chi tiết dịch vụ</h3>
                <ul className="mt-2 divide-y divide-border">
                  {bill.items.map(item => (
                    <li key={item.id} className="bill-receipt-line py-2.5 text-sm">
                      <div className="min-w-0 break-words">
                        <p className="font-semibold">{item.name}</p>
                        {(item.variantName || item.quantity > 1) && (
                          <p className="mt-0.5 text-xs text-muted-strong">
                            {item.variantName} {item.quantity > 1 ? `x${item.quantity}` : ''}
                          </p>
                        )}
                      </div>
                      <span className="whitespace-nowrap text-right font-semibold tabular-nums">{formatCurrency(item.price)}</span>
                    </li>
                  ))}
                </ul>
              </section>

              <dl className="mt-3 space-y-2 border-t border-border pt-3 text-sm">
                {hasDiscount && (
                  <>
                    <div className="bill-receipt-line text-muted-strong">
                      <dt>Tạm tính</dt>
                      <dd className="text-right tabular-nums">{formatCurrency(subTotal)}</dd>
                    </div>
                    <div className="bill-receipt-line text-muted-strong">
                      <dt>Giảm giá</dt>
                      <dd className="text-right tabular-nums">−{formatCurrency(discountAmount)}</dd>
                    </div>
                  </>
                )}
                <div className="bill-receipt-line bill-receipt-total items-center">
                  <dt className="font-bold">Tổng thanh toán</dt>
                  <dd className="bill-receipt-amount">{formatCurrency(bill.total)}</dd>
                </div>
              </dl>

              {paymentQr && (
                <section className="bill-receipt-payment" aria-labelledby={`${titleId}-payment`}>
                  <h3 id={`${titleId}-payment`}>Quét mã để thanh toán</h3>
                  <div className="bill-receipt-bank">
                    <img src={paymentQr} width={144} height={144} alt="Mã VietQR thanh toán hóa đơn" />
                    <div>
                      <p className="font-bold text-text-main">{receiptBank.name}</p>
                      <p className="mt-1 text-base font-bold tabular-nums text-primary">{receiptBank.account}</p>
                      <p className="mt-1 font-semibold">{receiptBank.holder}</p>
                      <p className="mt-0.5 text-muted-strong">{receiptBank.branch}</p>
                    </div>
                  </div>
                </section>
              )}

              <div className="bill-receipt-thanks">
                <p>Thank you!</p>
                <div>Cảm ơn bạn đã lựa chọn Thảo Lê Nail Beauty.<br />Hẹn gặp lại bạn!</div>
              </div>
            </div>
          </div>
        </div>

        <footer className="bill-view-actions border-t border-border bg-surface">
          <button ref={closeButtonRef} type="button" onClick={onClose} aria-label="Đóng"
            className="ui-button ui-button--icon">
            <XMarkIcon aria-hidden="true" />
          </button>
          <button type="button" onClick={handleDownloadImage} disabled={isDownloading}
            className="ui-button ui-button--primary flex-1">
            <ArrowDownTrayIcon aria-hidden="true" />
            <span>{isDownloading ? 'Đang lưu…' : 'Lưu ảnh hóa đơn'}</span>
          </button>
        </footer>
      </div>
    </dialog>,
    document.body,
  );
};

export default BillViewModal;
