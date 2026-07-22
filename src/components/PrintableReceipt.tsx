import React, { useEffect, useState } from 'react';
import { HotelSettings } from '../types';
import { Printer, Download, Loader2, FileText, Hash, Copy, ExternalLink, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { formatDateDMY, loadHotelSettings, loadNextReceiptNumber, saveNextReceiptNumber, convertAmountToWordsAr } from '../utils';

export interface ReceiptItem {
  name: string;
  quantity?: number;
  unitPrice?: number;
  totalPrice: number;
  notes?: string;
}

export interface ReceiptVoucherData {
  receiptNumber?: number | string;
  title?: string;
  subtitle?: string;
  date: string;
  time?: string;
  guestName: string;
  guestId?: string;
  roomNumber?: string;
  paymentMethod?: string;
  category?: string;
  amount: number;
  amountInWords?: string;
  items?: ReceiptItem[];
  notes?: string;
  receivedBy?: string;
}

interface PrintableReceiptProps {
  receiptData: ReceiptVoucherData;
  onClose: () => void;
  hotelSettings?: HotelSettings;
  onSaveReceiptNumber?: (newNum: number) => void;
}

export default function PrintableReceipt({
  receiptData,
  onClose,
  hotelSettings: propHotelSettings,
  onSaveReceiptNumber
}: PrintableReceiptProps) {
  const hotelSettings = propHotelSettings || loadHotelSettings();

  // Receipt Number State (Auto-incrementing or staff customized)
  const initialNum = typeof receiptData.receiptNumber === 'number'
    ? receiptData.receiptNumber
    : (typeof receiptData.receiptNumber === 'string' && !isNaN(parseInt(receiptData.receiptNumber, 10))
      ? parseInt(receiptData.receiptNumber, 10)
      : loadNextReceiptNumber());

  const [receiptNum, setReceiptNum] = useState<number>(initialNum || 1);
  const [isGenerating, setIsGenerating] = useState(false);
  const [printSize, setPrintSize] = useState<'compact' | 'a5' | 'a4_full_frame' | 'thermal_80mm'>('compact');
  const [showDuplicate, setShowDuplicate] = useState(false);
  const [isIframe, setIsIframe] = useState(false);

  // Body print class insulation
  useEffect(() => {
    document.body.classList.add('is-printing-receipt');
    if (typeof window !== 'undefined') {
      setIsIframe(window.self !== window.top);
    }
    return () => {
      document.body.classList.remove('is-printing-receipt');
    };
  }, []);

  // Sync back new receipt number if updated
  const handleReceiptNumChange = (newVal: number) => {
    const valid = Math.max(1, newVal);
    setReceiptNum(valid);
    saveNextReceiptNumber(valid + 1);
    if (onSaveReceiptNumber) {
      onSaveReceiptNumber(valid);
    }
  };

  const formattedReceiptNo = String(receiptNum).padStart(4, '0');

  const handleDownloadPDF = async () => {
    const printElement = document.getElementById('receipt-print-area');
    if (!printElement) return;

    setIsGenerating(true);
    try {
      const canvas = await html2canvas(printElement, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#ffffff'
      });

      const imgData = canvas.toDataURL('image/png');
      
      let pdf: jsPDF;
      if (printSize === 'thermal_80mm') {
        const mmWidth = 80;
        const mmHeight = (canvas.height * mmWidth) / canvas.width;
        pdf = new jsPDF('p', 'mm', [mmWidth, mmHeight]);
        pdf.addImage(imgData, 'PNG', 0, 0, mmWidth, mmHeight);
      } else if (printSize === 'compact') {
        pdf = new jsPDF('p', 'mm', 'a6');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, Math.min(pdfHeight, pdf.internal.pageSize.getHeight()));
      } else if (printSize === 'a5') {
        pdf = new jsPDF('p', 'mm', 'a5');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, Math.min(pdfHeight, pdf.internal.pageSize.getHeight()));
      } else {
        pdf = new jsPDF('p', 'mm', 'a4');
        const pdfWidth = pdf.internal.pageSize.getWidth();
        const pdfHeight = (canvas.height * pdfWidth) / canvas.width;
        pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, Math.min(pdfHeight, pdf.internal.pageSize.getHeight()));
      }

      pdf.save(`Receipt_No_${formattedReceiptNo}_${receiptData.guestName.replace(/\s+/g, '_')}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  const amountWords = receiptData.amountInWords || convertAmountToWordsAr(receiptData.amount);

  const renderSingleReceiptContent = (copyLabel?: string) => {
    const isThermal = printSize === 'thermal_80mm';

    return (
      <div
        className={`w-full bg-white text-black ${
          isThermal
            ? 'p-2 font-mono text-[11px] leading-tight max-w-[76mm] mx-auto border-0'
            : 'p-4 md:p-6 rounded-none border border-black font-sans'
        }`}
      >
        {/* Header */}
        <div className={`border-b-2 border-black pb-2.5 mb-2.5 text-center relative ${isThermal ? 'border-dashed' : ''}`}>
          {copyLabel && (
            <div className="absolute top-0 left-0 border border-black px-1.5 py-0.5 text-[8.5px] font-black uppercase tracking-wider bg-white">
              {copyLabel}
            </div>
          )}
          
          <div className="flex justify-center mb-1">
            <BrandLogo variant="full" className={`grayscale ${isThermal ? 'scale-75' : 'scale-90'}`} />
          </div>

          <h1 className={`${isThermal ? 'text-sm font-bold' : 'text-base md:text-lg font-black'} text-black tracking-tight mt-0.5`}>
            {receiptData.title || 'وصل استلام مالي'}
          </h1>
          
          <p className="text-[10px] text-black font-bold">
            {receiptData.subtitle || hotelSettings.hotelSubtitle || 'سند قبض وإثبات سداد رسمي'}
          </p>

          {/* Ink-friendly Receipt No box */}
          <div className="mt-2 inline-flex items-center gap-2 border-2 border-black bg-white px-2.5 py-0.5 font-mono text-xs font-black text-black">
            <span>رقم الوصل:</span>
            <span className="tracking-widest">#{formattedReceiptNo}</span>
          </div>
        </div>

        {/* Date & Hotel info */}
        <div className={`flex justify-between items-center text-[11px] font-bold border-b border-black pb-2 mb-2.5 text-black ${isThermal ? 'flex-col items-start gap-1 text-[10px] border-dashed' : ''}`}>
          <div>
            <span>التاريخ: </span>
            <span className="font-mono font-black">{formatDateDMY(receiptData.date)}</span>
            {receiptData.time && <span className="font-mono text-[9.5px] mr-1">({receiptData.time})</span>}
          </div>
          <div>
            <span>الجهة: </span>
            <span className="font-black">{hotelSettings.hotelNameAr || 'المرقد الأصيل'}</span>
          </div>
        </div>

        {/* Main Details Grid */}
        <div className="space-y-2 text-xs text-black">
          {/* Guest Name */}
          <div className="flex justify-between items-center border border-black p-1.5 rounded-none bg-white">
            <span className="font-bold text-black text-[11px]">اسم المستفيد / النزيل:</span>
            <span className="font-black text-xs md:text-sm text-black">{receiptData.guestName}</span>
          </div>

          {/* Room & Payment method */}
          <div className={`grid ${isThermal ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5`}>
            {receiptData.roomNumber && (
              <div className="border border-black p-1.5 rounded-none flex justify-between items-center bg-white">
                <span className="font-bold text-[11px]">الغرفة / الغرف:</span>
                <span className="font-black font-mono">{receiptData.roomNumber}</span>
              </div>
            )}

            <div className="border border-black p-1.5 rounded-none flex justify-between items-center bg-white">
              <span className="font-bold text-[11px]">طريقة الدفع:</span>
              <span className="font-black">
                {receiptData.paymentMethod === 'room_tab'
                  ? 'حساب الغرفة'
                  : receiptData.paymentMethod === 'card'
                  ? 'بطاقة بنكية'
                  : 'نقداً (كاش)'}
              </span>
            </div>
          </div>

          {/* Category if available */}
          {receiptData.category && (
            <div className="border border-black p-1.5 rounded-none flex justify-between items-center bg-white">
              <span className="font-bold text-[11px]">نوع المعاملة:</span>
              <span className="font-black">{receiptData.category}</span>
            </div>
          )}

          {/* Items table if exists */}
          {receiptData.items && receiptData.items.length > 0 && (
            <div className="border border-black rounded-none overflow-hidden mt-2">
              <table className="w-full text-right text-[11px]">
                <thead>
                  <tr className="border-b-2 border-black bg-white">
                    <th className="p-1.5 border-l border-black font-black">البيان</th>
                    <th className="p-1.5 text-center border-l border-black font-black">الكمية</th>
                    <th className="p-1.5 text-center border-l border-black font-black">السعر</th>
                    <th className="p-1.5 text-left font-black">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black">
                  {receiptData.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="p-1.5 font-bold border-l border-black">{it.name}</td>
                      <td className="p-1.5 text-center font-mono border-l border-black">×{it.quantity || 1}</td>
                      <td className="p-1.5 text-center font-mono border-l border-black">
                        {it.unitPrice ? `${it.unitPrice} د.ج` : '-'}
                      </td>
                      <td className="p-1.5 text-left font-mono font-black">{it.totalPrice} د.ج</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* Total Amount Box - Ink-Saver High Visibility Outline */}
          <div className="border-2 border-black p-2.5 rounded-none bg-white space-y-1 my-2">
            <div className="flex justify-between items-center border-b border-black pb-1">
              <span className="font-bold text-[11px]">المبلغ الإجمالي المحصل:</span>
              <span className="text-base md:text-xl font-black font-mono text-black">
                {receiptData.amount.toLocaleString('ar-DZ')} د.ج
              </span>
            </div>
            <div className="text-[10px] font-bold text-black pt-0.5">
              المبلغ بالحروف: <span className="font-black underline">{amountWords}</span>
            </div>
          </div>

          {/* Notes */}
          {receiptData.notes && (
            <div className="border border-black p-1.5 rounded-none bg-white text-[10px]">
              <span className="font-black block">ملاحظات:</span>
              <p className="font-medium text-black">{receiptData.notes}</p>
            </div>
          )}
        </div>

        {/* Signatures */}
        {!isThermal && (
          <div className="mt-5 pt-2 border-t-2 border-dashed border-black grid grid-cols-2 gap-4 text-center text-[11px] font-bold text-black">
            <div className="space-y-5">
              <span>توقيع وأمانة المستلم</span>
              <div className="border-b border-black w-24 mx-auto" />
            </div>
            <div className="space-y-5">
              <span>توقيع وختم الإدارة</span>
              <div className="border-b border-black w-24 mx-auto" />
            </div>
          </div>
        )}

        {/* Footer */}
        <div className={`mt-4 pt-1.5 border-t border-black flex justify-between items-center text-[8.5px] font-mono text-black ${isThermal ? 'border-dashed text-[8px] flex-col gap-0.5 text-center' : ''}`}>
          <span>VOUCHER #{formattedReceiptNo} • INK SAVER PRINT</span>
          <span>وصل رسمي - {hotelSettings.hotelNameAr || 'الفندق الأصيل'}</span>
        </div>
      </div>
    );
  };

  // Dimensions math matching exact physical paper sizes requested
  const widthMm = printSize === 'thermal_80mm' ? 72 : (printSize === 'compact' ? 95 : (printSize === 'a5' ? 190 : 190));
  const heightMm = printSize === 'thermal_80mm' ? 'auto' : (printSize === 'compact' ? '140mm' : (printSize === 'a5' ? '140mm' : '264mm'));
  const paddingCss = printSize === 'thermal_80mm' ? '1mm 2mm' : (printSize === 'compact' ? '3mm 4mm' : (printSize === 'a5' ? '4mm 6mm' : '6mm 8mm'));
  const pageSizeRule = printSize === 'thermal_80mm'
    ? 'size: 80mm auto !important; margin: 0mm !important;'
    : 'size: A4 portrait !important; margin: 5mm !important;';

  const exactHeightStyle = !showDuplicate && printSize !== 'thermal_80mm'
    ? `height: ${heightMm} !important;`
    : '';

  return (
    <div
      id="receipt-print-outer-wrapper"
      onClick={(e) => {
        if ((e.target as HTMLElement).id === 'receipt-print-outer-wrapper') {
          onClose();
        }
      }}
      className="fixed inset-0 z-[250] flex flex-col md:flex-row bg-slate-950/85 backdrop-blur-md h-screen w-screen overflow-hidden font-sans select-none print:bg-white print:inset-auto print:static print:h-auto print:w-full print:overflow-visible"
      dir="rtl"
    >
      {/* PRINT MEDIA DYNAMIC INJECTION */}
      <style>{`
        @media print {
          @page {
            ${pageSizeRule}
          }

          html, body {
            background-color: #ffffff !important;
            background-image: none !important;
            color: #000000 !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          body.is-printing-receipt * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /* Ensure root container allows natural document flow during receipt printing */
          body.is-printing-receipt #root {
            visibility: hidden !important;
            position: static !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          body.is-printing-receipt #root > div,
          body.is-printing-receipt #receipt-print-outer-wrapper,
          body.is-printing-receipt #receipt-print-outer-wrapper > div,
          body.is-printing-receipt #receipt-print-outer-wrapper > div > div {
            position: static !important;
            display: block !important;
            visibility: visible !important;
            width: 100% !important;
            min-width: 100% !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: visible !important;
            margin: 0 !important;
            margin-top: 0 !important;
            padding: 0 !important;
            background: transparent !important;
            background-color: transparent !important;
            background-image: none !important;
            box-shadow: none !important;
            border: none !important;
            border-radius: 0px !important;
            align-items: flex-start !important;
            justify-content: flex-start !important;
          }

          /* Completely hide all app headers, tables, forms, navbars */
          body.is-printing-receipt #root header,
          body.is-printing-receipt #root nav,
          body.is-printing-receipt #root aside,
          body.is-printing-receipt #root main,
          body.is-printing-receipt #root footer,
          body.is-printing-receipt #root table,
          body.is-printing-receipt #root form,
          body.is-printing-receipt #root .on-screen-header,
          body.is-printing-receipt #root .on-screen-toolbar,
          .print\\:hidden,
          .on-screen-toolbar,
          button, header, nav, aside, footer, [class*="print:hidden"] {
            display: none !important;
            visibility: hidden !important;
            height: 0 !important;
            width: 0 !important;
            max-height: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
            overflow: hidden !important;
          }

          body.is-printing-receipt #receipt-print-area,
          body.is-printing-receipt #receipt-print-area * {
            visibility: visible !important;
          }

          #receipt-print-area {
            position: relative !important;
            top: 0 !important;
            margin-top: 0 !important;
            margin-left: auto !important;
            margin-right: auto !important;
            margin-bottom: auto !important;
            width: ${widthMm}mm !important;
            max-width: ${widthMm}mm !important;
            min-height: ${heightMm} !important;
            ${exactHeightStyle}
            padding: ${paddingCss} !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: none !important;
            box-shadow: none !important;
            page-break-inside: avoid !important;
            page-break-after: avoid !important;
            float: none !important;
            clear: both !important;
          }
        }
      `}</style>

      {/* SIDEBAR TOOLBAR */}
      <div className="on-screen-toolbar w-full md:w-80 lg:w-96 bg-slate-900/95 border-b md:border-b-0 md:border-l border-white/10 p-4 md:p-6 flex flex-col justify-between overflow-y-auto shrink-0 text-white z-20 print:hidden shadow-2xl">
        <div className="space-y-5">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-emerald-400">
                <FileText className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-extrabold text-emerald-400 text-sm md:text-base leading-tight">
                  طباعة وصل اقتصادي للحبر
                </h2>
                <span className="text-[10px] text-slate-400 font-bold block">
                  تصميم ناصع وموفر للحبر
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white cursor-pointer"
              title="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* EDITABLE RECEIPT NUMBER BOX */}
          <div className="bg-amber-500/10 border border-amber-500/30 p-3.5 rounded-2xl space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-amber-400 flex items-center gap-1.5">
                <Hash className="w-4 h-4 text-amber-400" />
                <span>رقم الوصل المتسلسل:</span>
              </label>
              <span className="text-[10px] text-slate-400 font-bold">قابل للتعديل</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleReceiptNumChange(receiptNum - 1)}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-lg flex items-center justify-center border border-white/10 cursor-pointer active:scale-95"
                title="إنقاص رقم الوصل"
              >
                -
              </button>
              <input
                type="number"
                min="1"
                value={receiptNum}
                onChange={(e) => handleReceiptNumChange(Number(e.target.value) || 1)}
                className="flex-1 text-center bg-slate-950 border border-amber-500/50 rounded-xl py-1.5 text-base font-black text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
              />
              <button
                type="button"
                onClick={() => handleReceiptNumChange(receiptNum + 1)}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-black text-lg flex items-center justify-center border border-white/10 cursor-pointer active:scale-95"
                title="زيادة رقم الوصل"
              >
                +
              </button>
            </div>
          </div>

          {/* Quick Receipt Meta Card */}
          <div className="bg-slate-950/60 p-3 rounded-xl border border-white/10 text-xs space-y-1.5">
            <div className="text-[10px] text-slate-400 font-bold">بيانات المستفيد:</div>
            <div className="font-black text-white text-sm">{receiptData.guestName}</div>
            <div className="flex justify-between text-slate-300 font-bold text-[11px]">
              <span>المبلغ: <strong className="text-emerald-400 font-black">{receiptData.amount.toLocaleString('ar-DZ')} د.ج</strong></span>
              {receiptData.roomNumber && <span>الغرفة: <strong className="text-amber-400 font-black">{receiptData.roomNumber}</strong></span>}
            </div>
          </div>

          {/* Duplicate Voucher Option */}
          <div className="bg-slate-800/80 p-3 rounded-xl border border-white/10 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Copy className="w-4 h-4 text-emerald-400" />
              <div>
                <span className="text-xs font-black text-white block">طباعة نسختين في الورقة</span>
                <span className="text-[9px] text-slate-400 block">(نسخة النزيل + نسخة الإدارة)</span>
              </div>
            </div>
            <input
              type="checkbox"
              checked={showDuplicate}
              onChange={(e) => setShowDuplicate(e.target.checked)}
              className="w-5 h-5 accent-emerald-500 cursor-pointer rounded"
            />
          </div>

          {/* Urgent Printing Actions */}
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full bg-emerald-500 hover:bg-emerald-600 text-slate-950 py-3.5 px-4 rounded-xl font-black transition-all shadow-md cursor-pointer text-xs md:text-sm flex items-center justify-center gap-2 active:scale-95"
            >
              <Printer className="w-4 h-4 text-slate-950" />
              <span>طباعة الوصل الفورية</span>
            </button>

            {isIframe && (
              <button
                type="button"
                onClick={() => window.open(window.location.href, '_blank')}
                className="w-full bg-slate-800 hover:bg-slate-700/80 text-white py-2.5 px-4 rounded-xl font-bold transition-all border border-slate-700/50 cursor-pointer text-xs flex items-center justify-center gap-1.5 active:scale-95"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>فتح بكامل الشاشة للطباعة</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={isGenerating}
              className="w-full bg-slate-800 hover:bg-slate-700 disabled:bg-slate-900 text-white py-2.5 px-4 rounded-xl font-bold transition-all border border-white/10 cursor-pointer text-xs flex items-center justify-center gap-2 active:scale-95"
            >
              {isGenerating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              <span>تصدير ملف PDF</span>
            </button>
          </div>

          {/* Print Size Selection */}
          <div className="border-t border-white/10 pt-3">
            <h3 className="text-emerald-400 text-[10.5px] font-black uppercase tracking-wider mb-2">
              حجم ورقة الطباعة:
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPrintSize('compact')}
                className={`py-2 px-2 rounded-xl border text-center transition-all cursor-pointer text-[10.5px] font-bold ${
                  printSize === 'compact'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                    : 'bg-slate-950/40 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                A6 مدمج (95×140mm)
              </button>
              <button
                type="button"
                onClick={() => setPrintSize('a5')}
                className={`py-2 px-2 rounded-xl border text-center transition-all cursor-pointer text-[10.5px] font-bold ${
                  printSize === 'a5'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                    : 'bg-slate-950/40 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                A5 عريض (190×140mm)
              </button>
              <button
                type="button"
                onClick={() => setPrintSize('a4_full_frame')}
                className={`py-2 px-2 rounded-xl border text-center transition-all cursor-pointer text-[10.5px] font-bold ${
                  printSize === 'a4_full_frame'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                    : 'bg-slate-950/40 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                A4 كامل (190×264mm)
              </button>
              <button
                type="button"
                onClick={() => setPrintSize('thermal_80mm')}
                className={`py-2 px-2 rounded-xl border text-center transition-all cursor-pointer text-[10.5px] font-bold ${
                  printSize === 'thermal_80mm'
                    ? 'bg-emerald-500/20 border-emerald-500 text-emerald-400'
                    : 'bg-slate-950/40 border-white/10 text-slate-300 hover:text-white'
                }`}
              >
                حراري (80mm)
              </button>
            </div>
          </div>
        </div>

        {/* Sidebar Footer */}
        <div className="pt-4 border-t border-white/10 mt-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full bg-white/10 hover:bg-white/15 text-white py-2.5 px-4 rounded-xl font-bold transition-all text-xs cursor-pointer text-center"
          >
            إغلاق المعاينة ←
          </button>
        </div>
      </div>

      {/* PREVIEW CONTAINER */}
      <div className="flex-1 flex flex-col bg-slate-950/70 p-4 md:p-8 overflow-y-auto h-full w-full z-10 print:block print:p-0 print:m-0 print:bg-white print:overflow-visible print:h-auto print:w-full">
        <div className="max-w-4xl mx-auto w-full my-auto flex justify-center items-center print:block print:w-full print:m-0 print:p-0 print:mt-0 print:mb-0">
          
          <div
            id="receipt-print-area"
            dir="rtl"
            className={`bg-white text-black p-4 md:p-6 w-full relative transition-all ${
              printSize === 'thermal_80mm'
                ? 'max-w-[80mm]'
                : printSize === 'compact'
                ? 'max-w-[120mm]'
                : printSize === 'a5'
                ? 'max-w-[200mm]'
                : 'max-w-[210mm]'
            } print:shadow-none print:border-none print:p-0 print:max-w-full print:mx-auto print:mt-0 print:top-0`}
          >
            {showDuplicate ? (
              <div className="space-y-4">
                {renderSingleReceiptContent('نسخة النزيل')}
                <div className="border-b-2 border-dashed border-black my-3 text-center">
                  <span className="bg-white px-3 font-mono text-[10px] text-black">قص من هنا ✂</span>
                </div>
                {renderSingleReceiptContent('نسخة الإدارة')}
              </div>
            ) : (
              renderSingleReceiptContent()
            )}
          </div>

        </div>
      </div>
    </div>
  );
}
