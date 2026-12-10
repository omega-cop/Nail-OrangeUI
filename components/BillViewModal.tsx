import React, { useEffect, useRef, useState } from 'react';
import type { Bill } from '../types';
import { formatCurrency, formatSpecificDateTime } from '../utils/dateUtils';
import html2canvas from 'html2canvas';
import { ArrowDownTrayIcon, PrinterIcon } from './icons';

interface BillViewModalProps {
  bill: Bill;
  onClose: () => void;
  shopName: string;
  billTheme?: string;
}

async function getPrintStyles() {
  const sources = document.querySelectorAll<HTMLLinkElement | HTMLStyleElement>(
    'link[rel="stylesheet"], style[data-vite-dev-id]',
  );
  const readAsset = async (url: URL) => {
    if (url.origin !== location.origin) throw new Error('Tài nguyên in cần cùng origin.');
    const response = await fetch(url);
    if (!response.ok) throw new Error('Không tải được tài nguyên in.');
    return response;
  };
  const assets = new Map<string, Promise<string>>();
  const sheets = await Promise.all(Array.from(sources, async source => {
    const href = source instanceof HTMLLinkElement ? source.href : location.href;
    let css = source instanceof HTMLLinkElement
      ? await (await readAsset(new URL(href))).text() : source.textContent ?? '';
    const references = new Map(Array.from(css.matchAll(/url\(\s*(['"]?)([^()'"]+)\1\s*\)/g), match => [match[0], match[2].trim()]));
    const embedded = await Promise.all(Array.from(references, async ([reference, value]) => {
      if (value.startsWith('data:') || value.startsWith('#')) return [reference, reference];
      const url = new URL(value, href);
      let data = assets.get(url.href);
      if (!data) {
        data = readAsset(url).then(async response => {
          const blob = await response.blob();
          return new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result));
            reader.onerror = () => reject(reader.error);
            reader.readAsDataURL(blob);
          });
        });
        assets.set(url.href, data);
      }
      return [reference, `url("${await data}")`];
    }));
    for (const [reference, replacement] of embedded) css = css.replaceAll(reference, replacement);
    return css;
  }));
  return sheets.join('\n');
}

const BillViewModal: React.FC<BillViewModalProps> = ({ bill, onClose, shopName, billTheme = 'default' }) => {
  const printableContentRef = useRef<HTMLDivElement>(null);
  const pendingPrintRef = useRef<{ popup: Window; close: () => void } | null>(null);
  const captureRef = useRef<HTMLElement | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => () => {
    pendingPrintRef.current?.close();
    captureRef.current?.remove();
    captureRef.current = null;
  }, []);

  const subTotal = bill.items.reduce((sum, item) => sum + item.price, 0);
  const discountAmount = bill.total < subTotal ? subTotal - bill.total : 0;
  const hasDiscount = discountAmount > 0;

  // New Modern Theme Logic
  // Structure is constant (Receipt Card), colors change
  const getThemeStyles = (theme: string) => {
    switch (theme) {
      case 'orange':
        return {
          iconGradient: 'from-receipt-warm to-primary-dark',
          iconShadow: 'shadow-shade/10',
          titleColor: 'text-text-main',
          primaryColor: 'text-receipt-warm',
          accentBg: 'bg-receipt-warm-surface',
          topBar: 'bg-receipt-warm'
        };
      case 'blue':
        return {
          iconGradient: 'from-info/90 to-info',
          iconShadow: 'shadow-shade/10',
          titleColor: 'text-text-main',
          primaryColor: 'text-info',
          accentBg: 'bg-info-surface',
          topBar: 'bg-info'
        };
      case 'gold':
        return {
          iconGradient: 'from-receipt-gold/90 to-receipt-gold',
          iconShadow: 'shadow-shade/10',
          titleColor: 'text-text-main',
          primaryColor: 'text-receipt-gold',
          accentBg: 'bg-receipt-gold-surface',
          topBar: 'bg-receipt-gold'
        };
      case 'green':
        return {
            iconGradient: 'from-success/90 to-success',
            iconShadow: 'shadow-shade/10',
            titleColor: 'text-text-main',
            primaryColor: 'text-success',
            accentBg: 'bg-success-surface',
            topBar: 'bg-success'
        };
      default: // Pink (Default Spa Theme)
        return {
          iconGradient: 'from-primary to-primary-dark',
          iconShadow: 'shadow-shade/10',
          titleColor: 'text-text-main',
          primaryColor: 'text-primary',
          accentBg: 'bg-primary-light',
          topBar: 'bg-primary'
        };
    }
  };

  const themeStyles = getThemeStyles(billTheme);

  const handlePrint = () => {
    const content = printableContentRef.current;
    if (content && (!pendingPrintRef.current || pendingPrintRef.current.popup.closed)) {
      const printWindow = window.open('', '', 'height=600,width=800');
      if (printWindow) {
        const printDocument = printWindow.document;
        printDocument.open();
        printDocument.write(`
          <!doctype html>
          <html lang="vi">
          <head>
          <title>Hóa Đơn</title>
          <style>
            body { background: white; }
            @media print {
              body { -webkit-print-color-adjust: exact; print-color-adjust: exact; margin: 0; padding: 0; }
              .no-print { display: none; }
              .print-container { width: 100%; max-width: 400px; margin: 0 auto; padding: 20px; }
            }
          </style>
          </head>
          <body><div class="print-container">${content.innerHTML}</div></body>
          </html>
        `);
        const closePrint = () => {
          printDocument.removeEventListener('readystatechange', printWhenReady);
          printWindow.close();
          pendingPrintRef.current = null;
        };
        const printWhenReady = async () => {
          if (pendingPrintRef.current?.popup !== printWindow || printDocument.readyState !== 'complete') return;
          printDocument.removeEventListener('readystatechange', printWhenReady);
          await printDocument.fonts.ready;
          if (pendingPrintRef.current?.popup !== printWindow) return;
          try {
            if (!printWindow.closed) {
              printWindow.focus();
              printWindow.print();
            }
          } finally {
            closePrint();
          }
        };
        pendingPrintRef.current = { popup: printWindow, close: closePrint };
        // Load through the app so its service worker can supply offline CSS and fonts to the popup.
        void getPrintStyles().then(css => {
          if (pendingPrintRef.current?.popup !== printWindow || printWindow.closed) return;
          const style = printDocument.createElement('style');
          style.textContent = css;
          printDocument.head.prepend(style);
          printDocument.addEventListener('readystatechange', printWhenReady);
          printDocument.close();
          void printWhenReady();
        }).catch(() => {
          if (pendingPrintRef.current?.popup !== printWindow) return;
          closePrint();
          alert('Không tải được định dạng in. Vui lòng thử lại.');
        });
      }
    }
  };

  const handleDownloadImage = async () => {
    if (printableContentRef.current && !captureRef.current) {
        setIsDownloading(true);
        const clone = printableContentRef.current.cloneNode(true) as HTMLElement;
        captureRef.current = clone;
        try {
            clone.style.position = 'absolute';
            clone.style.top = '-10000px';
            clone.style.left = '-10000px';
            clone.style.width = '420px'; // Fixed width for optimal receipt image
            clone.style.height = 'auto';
            clone.style.padding = '2rem';
            clone.style.backgroundColor = 'white';
            clone.style.borderRadius = '16px';
            
            document.body.appendChild(clone);

            const canvas = await html2canvas(clone, {
                scale: 2.5, // Crisp high quality
                useCORS: true,
                backgroundColor: '#ffffff'
            });

            if (captureRef.current !== clone) return;
            const image = canvas.toDataURL("image/png");
            const link = document.createElement('a');
            link.href = image;
            const dateStr = new Date(bill.date).toISOString().split('T')[0];
            link.download = `HoaDon-${bill.customerName.replace(/\s+/g, '-')}-${dateStr}.png`;
            link.click();
        } catch (error) {
            if (captureRef.current === clone) {
                console.error("Lỗi khi tải ảnh:", error);
                alert("Đã xảy ra lỗi khi tạo ảnh hóa đơn.");
            }
        } finally {
            clone.remove();
            if (captureRef.current === clone) {
                captureRef.current = null;
                setIsDownloading(false);
            }
        }
    }
  };

  return (
    <div className="fixed inset-0 bg-overlay/60 backdrop-blur-sm flex justify-center items-center z-[60] p-4" onClick={onClose}>
      <div className="bg-surface rounded-3xl shadow-2xl w-full max-w-[420px] flex flex-col max-h-[90vh] overflow-hidden transition-all transform scale-100" onClick={(e) => e.stopPropagation()}>
        
        {/* Printable Receipt Area */}
        <div ref={printableContentRef} className="bg-surface p-6 sm:p-8 overflow-y-auto custom-scrollbar flex-grow relative">
           {/* Decorative top bar */}
           <div className={`absolute top-0 left-0 right-0 h-2 ${themeStyles.topBar}`} />

           {/* Header */}
           <div className="text-center mb-8 pt-6">
                <h1 className="text-2xl font-bold text-text-main tracking-tight">{shopName}</h1>
                <p className="text-icon text-sm mt-1 uppercase tracking-widest font-medium">Hóa Đơn Dịch Vụ</p>
           </div>

           {/* Info Box */}
           <div className={`${themeStyles.accentBg} rounded-2xl p-5 mb-6 text-sm`}>
                <div className="flex justify-between mb-2.5">
                    <span className="text-muted-strong">Khách hàng</span>
                    <span className="font-bold text-text-main">{bill.customerName}</span>
                </div>
                <div className="flex justify-between">
                    <span className="text-muted-strong">Thời gian</span>
                    <span className="font-semibold text-text-main">{formatSpecificDateTime(bill.date)}</span>
                </div>
           </div>

           {/* Items List */}
           <div className="mb-6">
                <div className="text-xs font-bold text-icon uppercase tracking-wider mb-3">Chi tiết dịch vụ</div>
                <div className="space-y-4">
                    {bill.items.map(item => (
                        <div key={item.id} className="flex justify-between text-sm group items-start">
                            <div className="pr-4">
                                <div className="font-semibold text-text-main">{item.name}</div>
                                {(item.variantName || item.quantity > 1) && (
                                    <div className="text-icon text-xs mt-0.5">
                                        {item.variantName} {item.quantity > 1 ? `x${item.quantity}` : ''}
                                    </div>
                                )}
                            </div>
                            <div className="font-bold text-text-main whitespace-nowrap">
                                {formatCurrency(item.price)}
                            </div>
                        </div>
                    ))}
                </div>
           </div>

           {/* Divider - Dashed Line */}
           <div className="border-t-2 border-dashed border-border mb-6"></div>

           {/* Totals */}
           <div className="space-y-3 text-sm mb-8">
                {hasDiscount && (
                    <>
                        <div className="flex justify-between text-muted-strong">
                            <span>Tạm tính</span>
                            <span>{formatCurrency(subTotal)}</span>
                        </div>
                        <div className="flex justify-between text-error">
                            <span>Giảm giá</span>
                            <span>-{formatCurrency(discountAmount)}</span>
                        </div>
                    </>
                )}
                <div className="flex justify-between items-end pt-2">
                    <span className="font-bold text-text-main text-base">Thành tiền</span>
                    <span className={`text-3xl font-bold ${themeStyles.primaryColor}`}>{formatCurrency(bill.total)}</span>
                </div>
           </div>

           {/* Footer */}
           <div className="text-center border-t border-border pt-6">
                <p className="text-icon text-xs italic mb-2">Cảm ơn quý khách và hẹn gặp lại!</p>
                <p className="text-[10px] text-icon mt-1 tracking-widest">{bill.id.toUpperCase().slice(-12)}</p>
           </div>
        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-background border-t border-border flex space-x-3 shrink-0">
            <button onClick={onClose} className="flex-1 py-3 bg-surface border border-border text-text-main rounded-2xl hover:bg-secondary-hover active:bg-secondary-pressed transition-colors font-bold shadow-sm">
                Đóng
            </button>
            <button onClick={handleDownloadImage} disabled={isDownloading} className="flex-1 py-3 bg-surface border border-border text-text-main rounded-2xl hover:bg-secondary-hover active:bg-secondary-pressed transition-colors font-bold shadow-sm flex items-center justify-center gap-2">
                <ArrowDownTrayIcon className="w-5 h-5" />
                <span>{isDownloading ? '...' : 'Lưu Ảnh'}</span>
            </button>
            <button onClick={handlePrint} className="flex-1 py-3 bg-primary text-on-primary rounded-2xl hover:bg-primary-hover active:bg-primary-pressed transition-colors font-bold shadow-lg shadow-primary/30 flex items-center justify-center gap-2">
                <PrinterIcon className="w-5 h-5" />
                <span>In</span>
            </button>
        </div>
      </div>
    </div>
  );
};

export default BillViewModal;
