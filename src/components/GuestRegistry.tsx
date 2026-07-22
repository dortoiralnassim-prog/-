import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Guest, UserRole, RoomStatusValue, HotelSettings } from '../types';
import PrintableReceipt, { ReceiptVoucherData } from './PrintableReceipt';
import { defaultHotelSettings, formatDateDMY, calculateNights, addDaysToDateString, getDaysDiff, getRequiredPaidNights, calculatePeriodCheckout, calculateGuestTotalCost, getFilledPeriods, getGuestActivePeriods, getStartingPeriod, getAdjustedCheckInDate, getLocalDateString } from '../utils';
import { Search, Printer, Edit, CheckCircle2, Shield, BookOpen, Users, UserCheck, Eye, EyeOff, Lock, FileText, X, Trash2, ShieldAlert, Sparkles, HelpCircle, Info, Bed, Move, Calendar, Receipt, Clock } from 'lucide-react';
import { STATUS_CONFIGS, getEffectiveRoomStatus, HOTEL_ROOMS, getHotelRooms } from './GuestForm';
import { useRef } from 'react';
import InlineCalendarDatePicker from './InlineCalendarDatePicker';

interface TableScrollContainerProps {
  children: React.ReactNode;
  className?: string;
}

function TableScrollContainer({ children, className = "" }: TableScrollContainerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollProgress, setScrollProgress] = useState(0); // 0 to 100
  const [hasScrollbar, setHasScrollbar] = useState(false);

  const checkScrollbar = () => {
    const el = containerRef.current;
    if (el) {
      const scrollWidth = el.scrollWidth;
      const clientWidth = el.clientWidth;
      const maxScroll = scrollWidth - clientWidth;
      setHasScrollbar(scrollWidth > clientWidth + 5);
      
      if (maxScroll > 1) {
        const absLeft = Math.abs(el.scrollLeft);
        const pct = Math.min(100, Math.max(0, (absLeft / maxScroll) * 100));
        setScrollProgress(pct);
      } else {
        setScrollProgress(0);
      }
    }
  };

  useEffect(() => {
    const el = containerRef.current;
    if (el) {
      el.addEventListener('scroll', checkScrollbar, { passive: true });
      window.addEventListener('resize', checkScrollbar);
      
      checkScrollbar();
      const timer = setTimeout(checkScrollbar, 250);
      
      let observer: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          checkScrollbar();
        });
        observer.observe(el);
        if (el.firstElementChild) {
          observer.observe(el.firstElementChild as Element);
        }
      }

      return () => {
        el.removeEventListener('scroll', checkScrollbar);
        window.removeEventListener('resize', checkScrollbar);
        clearTimeout(timer);
        if (observer) {
          observer.disconnect();
        }
      };
    }
  }, []);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const el = containerRef.current;
    if (el) {
      const pct = parseFloat(e.target.value);
      const maxScroll = el.scrollWidth - el.clientWidth;
      
      const targetNegative = -(pct / 100) * maxScroll;
      el.scrollLeft = targetNegative;
      
      if (Math.abs(el.scrollLeft) === 0 && pct > 0) {
        el.scrollLeft = (pct / 100) * maxScroll;
      }
      setScrollProgress(pct);
    }
  };

  return (
    <div className="w-full max-w-full overflow-hidden flex flex-col">
      <div 
        ref={containerRef} 
        className={`${className} overflow-x-auto always-scrollbar select-none`}
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {children}
      </div>

      {hasScrollbar && (
        <div className="md:hidden flex flex-col gap-2 mt-3.5 mb-2.5 p-3 sm:p-4 bg-amber-500/[0.06] border border-amber-500/20 rounded-2xl mx-1 select-none shadow-sm" dir="rtl">
          <div className="flex items-center justify-between text-[10px] font-black">
            <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
              <Move className="w-3.5 h-3.5 animate-pulse" />
              <span>شريط السحب الأفقي السريع للجدول</span>
            </span>
            <span className="font-mono text-xs text-amber-600 dark:text-amber-400 font-extrabold">{Math.round(scrollProgress)}%</span>
          </div>

          <div className="relative flex items-center w-full h-8 px-1">
            <input 
              type="range" 
              min="0" 
              max="100" 
              step="1"
              value={scrollProgress}
              onChange={handleSliderChange}
              className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-slate-200 dark:bg-slate-800 accent-[#cca43b] hover:accent-[#dfb145] focus:outline-none focus:ring-2 focus:ring-[#cca43b]/40"
              style={{
                direction: 'ltr',
              }}
            />
          </div>

          <div className="flex justify-between text-[9px] font-extrabold text-slate-400 dark:text-slate-500 font-sans">
            <span>اليمين (البداية)</span>
            <span className="text-amber-600 dark:text-amber-500 animate-pulse">مرر الجدول مباشرة أو اسحب المقبض للتصفح</span>
            <span>اليسار (النهاية)</span>
          </div>
        </div>
      )}
    </div>
  );
}

interface GuestRegistryProps {
  guests: Guest[];
  role: UserRole;
  roomStatuses?: Record<string, RoomStatusValue>;
  onUpdateRoomStatus?: (roomId: string, status: RoomStatusValue) => void;
  onNavigateToForm: () => void;
  onNavigateToRooms?: () => void;
  onPrintGuest: (guest: Guest) => void;
  onUpdateGuest: (uid: string, fields: Partial<Guest>) => void;
  onEditFullGuest: (guest: Guest) => void;
  onDeleteGuest: (uid: string) => void;
  hotelSettings?: HotelSettings;
  pageConfigs?: Record<string, any>;
  profiles?: any[];
  currentUsername?: string;
}

type FilterStatus = 'all' | 'current' | 'past';
type RegistryType = 'info_ledger' | 'police_ledger';

export default function GuestRegistry({ 
  guests, 
  role, 
  roomStatuses = {}, 
  onUpdateRoomStatus,
  onNavigateToForm, 
  onNavigateToRooms,
  onPrintGuest, 
  onUpdateGuest, 
  onEditFullGuest, 
  onDeleteGuest,
  hotelSettings = defaultHotelSettings,
  pageConfigs,
  profiles = [],
  currentUsername = 'receptionist'
}: GuestRegistryProps) {
  const isPageEnabled = (pageId: string): boolean => {
    const enabled = hotelSettings?.enabledPages || ['rooms', 'registry', 'form', 'notes', 'accounting', 'profiles', 'settings'];
    return enabled.includes(pageId);
  };

  const [registryTab, setRegistryTab] = useState<'ledger' | 'accounting'>('ledger');
  const [printingReceiptData, setPrintingReceiptData] = useState<ReceiptVoucherData | null>(null);

  const handleOpenGuestReceipt = (guest: Guest) => {
    const totalAmount = guest.paidAmount || calculateGuestTotalCost(guest) || 0;
    setPrintingReceiptData({
      title: "وصل استلام مالي رسمي (نزيل)",
      subtitle: "إثبات سداد تكلفة الإقامة والمرقد",
      date: guest.checkInDate || getLocalDateString(),
      time: guest.checkInTime || new Date().toLocaleTimeString('ar-DZ'),
      guestName: `${guest.firstNameAr || ''} ${guest.lastNameAr || ''}`.trim() || 'نزيل',
      roomNumber: guest.roomNumber ? `غرفة ${guest.roomNumber}` : undefined,
      paymentMethod: 'cash',
      category: "إقامة وإيجار مرقد",
      amount: totalAmount,
      notes: `تم سداد مبلغ قدره ${totalAmount} د.ج لتغطية فترة إقامة النزيل الغرفة ${guest.roomNumber}.`
    });
  };
  const [search, setSearch] = useState(() => {
    try {
      const stored = localStorage.getItem("hotel_palms_registry_search");
      return stored || "";
    } catch {
      return "";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("hotel_palms_registry_search", search);
    } catch (e) {
      // ignore
    }
  }, [search]);

  const [editingGuestId, setEditingGuestId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<FilterStatus>('all');
  const activeRegistry = 'info_ledger' as const;
  const [mobileViewType, setMobileViewType] = useState<'table' | 'cards'>('cards');
  const [privacyMode, setPrivacyMode] = useState<boolean>(false);
  const [selectedGuestForModal, setSelectedGuestForModal] = useState<Guest | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const cleanPhone = (hotelSettings.hotelPhone || "0555000000").replace(/\s+/g, "");
  const cleanWaPhone = cleanPhone.startsWith('0') ? '213' + cleanPhone.substring(1) : cleanPhone.startsWith('+') ? cleanPhone.substring(1) : cleanPhone;
  
  // Room Transfer Modal states
  const [transferringGuest, setTransferringGuest] = useState<Guest | null>(null);
  const [newRoomNumber, setNewRoomNumber] = useState("");
  const [newClassification, setNewClassification] = useState("");

  const HOTEL_ROOMS_DYNAMIC = useMemo(() => {
    return getHotelRooms(hotelSettings);
  }, [hotelSettings]);

  useEffect(() => {
    if (transferringGuest) {
      setNewRoomNumber(transferringGuest.roomNumber);
      setNewClassification(transferringGuest.roomClassification || 'النزيل الأول');
    }
  }, [transferringGuest]);

  useEffect(() => {
    if (transferringGuest && newRoomNumber.trim()) {
      const activeOccupants = guests.filter(g => 
        g.roomNumber === newRoomNumber.trim() && 
        !(g.checkOutDate && g.checkoutConfirmed) && 
        g.id !== transferringGuest.id
      );
      
      const count = activeOccupants.length;
      let calculatedClass = 'النزيل الأول';
      if (count === 1) calculatedClass = 'النزيل الثاني';
      else if (count === 2) calculatedClass = 'النزيل الثالث';
      else if (count === 3) calculatedClass = 'النزيل الرابع';
      else if (count === 4) calculatedClass = 'النزيل الخامس';
      else if (count === 5) calculatedClass = 'النزيل السادس';
      else if (count === 6) calculatedClass = 'النزيل السابع';
      else if (count === 7) calculatedClass = 'النزيل الثامن';
      
      setNewClassification(calculatedClass);
    }
  }, [newRoomNumber, transferringGuest, guests]);

  const handleConfirmTransfer = () => {
    if (!transferringGuest || !newRoomNumber.trim()) return;

    const oldRoom = transferringGuest.roomNumber;
    const destRoom = newRoomNumber.trim();
    const destClass = newClassification;

    // 1. Update guest document details
    onUpdateGuest(transferringGuest.id, {
      roomNumber: destRoom,
      roomClassification: destClass
    });

    // 2. Adjust room states
    if (onUpdateRoomStatus) {
      if (oldRoom !== destRoom) {
        onUpdateRoomStatus(oldRoom, 'dirty');
      }
      onUpdateRoomStatus(destRoom, 'occupied');
    }

    setTransferringGuest(null);
  };

  const getGuestStayStatus = useCallback((guest: Guest) => {
    let checkInStart = 0;
    if (guest.checkInDate && guest.checkInTime) {
      try {
        const dParts = guest.checkInDate.split('-');
        const tParts = guest.checkInTime.split(':');
        if (dParts.length === 3 && tParts.length >= 2) {
          const yr = parseInt(dParts[0], 10);
          const mo = parseInt(dParts[1], 10) - 1;
          const dy = parseInt(dParts[2], 10);
          const hr = parseInt(tParts[0], 10);
          const mn = parseInt(tParts[1], 10);
          checkInStart = new Date(yr, mo, dy, hr, mn, 0, 0).getTime();
        } else {
          checkInStart = new Date(`${guest.checkInDate}T${guest.checkInTime}`).getTime();
        }
      } catch {
        checkInStart = 0;
      }
    }
    if (!checkInStart || isNaN(checkInStart)) {
      const ts = guest.timestamp;
      if (ts) {
        if (typeof ts === 'number') {
          checkInStart = ts;
        } else if (typeof (ts as any).toDate === 'function') {
          checkInStart = (ts as any).toDate().getTime();
        } else if (typeof (ts as any).seconds === 'number') {
          checkInStart = (ts as any).seconds * 1000;
        } else {
          const parsed = new Date(ts as any).getTime();
          checkInStart = isNaN(parsed) ? Date.now() : parsed;
        }
      } else {
        checkInStart = Date.now();
      }
    }

    const hourlyRate = guest.baseRate || hotelSettings?.hourlyRate || 500;
    const paidAmount = typeof guest.paidAmount === 'number' ? guest.paidAmount : 0;
    const pricingMode = hotelSettings?.globalPricingMode || guest.pricingMode || 'daily';

    let expectedCheckOutMillis = checkInStart;
    let totalHoursOrDaysStr = '';
    let calculatedCheckOutDate = guest.checkOutDate || guest.checkInDate;

    const selectedPeriods = guest.selectedPeriods || {};
    const hasPeriodsSelected = Object.values(selectedPeriods).some((count: any) => count > 0);

    const activePeriods = getGuestActivePeriods(guest, hotelSettings);

    if (hasPeriodsSelected) {
      const checkInDate = guest.checkInDate || getLocalDateString();
      const checkInTime = guest.checkInTime || '08:00';
      const filledPeriods = getFilledPeriods(checkInTime, selectedPeriods, hotelSettings?.rentalPeriods);
      const periodCheckout = calculatePeriodCheckout(checkInDate, checkInTime, filledPeriods, hotelSettings?.rentalPeriods);
      expectedCheckOutMillis = periodCheckout.expectedMillis;
      calculatedCheckOutDate = periodCheckout.checkOutDate;
      const totalPeriodsCount = Object.values(filledPeriods).reduce((sum, count) => sum + count, 0);
      totalHoursOrDaysStr = `${totalPeriodsCount} فترات زمنية`;
    } else if (pricingMode === 'hourly') {
      const totalHours = hourlyRate > 0 ? Math.max(1, Math.floor(paidAmount / hourlyRate)) : ((guest.stayDurationHours || 3) + (guest.extraPaidHours || 0));
      expectedCheckOutMillis = checkInStart + (totalHours * 60 * 60 * 1000);
      totalHoursOrDaysStr = `${totalHours} ساعة`;
      
      const outD = new Date(expectedCheckOutMillis);
      const outY = outD.getFullYear();
      const outM = String(outD.getMonth() + 1).padStart(2, '0');
      const outDay = String(outD.getDate()).padStart(2, '0');
      calculatedCheckOutDate = `${outY}-${outM}-${outDay}`;
    } else {
      // Daily mode
      const baseRate = guest.baseRate || hotelSettings?.defaultRatePerNight || 0;
      const checkInDate = guest.checkInDate || getLocalDateString();
      const checkOutDate = guest.checkOutDate || checkInDate;
      const adjustedCheckInDate = getAdjustedCheckInDate(checkInDate, guest.checkInTime);
      const bookedNights = calculateNights(checkInDate, checkOutDate, guest.isLateCheckout, hotelSettings, guest.checkInTime);
      const totalPaidNights = typeof guest.paidDays === 'number' ? guest.paidDays : bookedNights;
      
      const finalCheckOutDate = addDaysToDateString(adjustedCheckInDate, Math.max(0, totalPaidNights));
      calculatedCheckOutDate = finalCheckOutDate;
      
      const [endH, endM] = (hotelSettings?.defaultCheckOutTime || "12:00").split(':').map(Number);
      try {
        const parts = finalCheckOutDate.split('-');
        let outDate: Date;
        if (parts.length === 3) {
          outDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
        } else {
          outDate = new Date(finalCheckOutDate);
        }
        outDate.setHours(endH, endM, 0, 0);
        expectedCheckOutMillis = outDate.getTime();
      } catch {
        const inDate = new Date(checkInStart);
        const outDate = new Date(inDate);
        outDate.setDate(inDate.getDate() + Math.max(0, totalPaidNights));
        outDate.setHours(endH, endM, 0, 0);
        expectedCheckOutMillis = outDate.getTime();
      }
      totalHoursOrDaysStr = `${totalPaidNights} ليلة (مدفوعة)`;
    }

    const isCheckedOut = !!guest.checkoutConfirmed;
    const now = Date.now();
    
    let isOverdue = false;
    
    if (isCheckedOut) {
      isOverdue = false;
    } else {
      if (hasPeriodsSelected) {
        isOverdue = now >= expectedCheckOutMillis;
      } else if (pricingMode === 'hourly') {
        isOverdue = now >= expectedCheckOutMillis;
      } else {
        const checkInDate = guest.checkInDate || getLocalDateString();
        const checkOutDate = guest.checkOutDate || checkInDate;
        const bookedNights = calculateNights(checkInDate, checkOutDate, guest.isLateCheckout, hotelSettings, guest.checkInTime);
        const totalPaidNights = typeof guest.paidDays === 'number' ? guest.paidDays : bookedNights;
        const requiredPaidNights = getRequiredPaidNights(checkInDate, hotelSettings, guest.checkInTime);
        isOverdue = totalPaidNights < requiredPaidNights || now >= expectedCheckOutMillis;
      }
    }

    const outD = new Date(expectedCheckOutMillis);
    const outY = outD.getFullYear();
    const outM = String(outD.getMonth() + 1).padStart(2, '0');
    const outDay = String(outD.getDate()).padStart(2, '0');
    const expectedCheckOutDateStr = `${outY}-${outM}-${outDay}`;

    return {
      classificationName: Object.values(activePeriods).some(count => count > 0)
        ? 'إيجار فترات مرنة'
        : pricingMode === 'hourly' ? 'إيجار ساعي' : 'إيجار يومي',
      classificationPrice: guest.baseRate || (pricingMode === 'hourly' ? (hotelSettings?.hourlyRate || 500) : (hotelSettings?.defaultRatePerNight || 0)),
      expectedCheckOutMillis,
      expectedCheckOutStr: new Date(expectedCheckOutMillis).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' }),
      expectedCheckOutDateStr,
      isOverdue,
      paidAmount,
      totalHoursOrDaysStr
    };
  }, [hotelSettings, hotelSettings?.hourlyRate, hotelSettings?.defaultRatePerNight, hotelSettings?.defaultCheckOutTime]);

  const overdueGuestsCount = useMemo(() => {
    return guests.filter(g => !g.checkoutConfirmed && getGuestStayStatus(g).isOverdue).length;
  }, [guests, getGuestStayStatus]);
  
  // Combined filters of search and stay status with sorting config support
  const filteredGuests = useMemo(() => {
    const isSortAsc = pageConfigs?.registry?.sortOrder === 'asc';
    return guests.filter(g => {
      const nameString = `${g.firstNameAr} ${g.lastNameAr} ${g.firstNameEn} ${g.lastNameEn}`.toLowerCase();
      const matchesSearch = nameString.includes(search.toLowerCase()) || 
        g.roomNumber.includes(search) || 
        g.idNumber.includes(search);
        
      const hasCheckout = Boolean(g.checkOutDate) && Boolean(g.checkoutConfirmed);
      const matchesStatus = 
        statusFilter === 'all' ? true :
        statusFilter === 'current' ? !hasCheckout :
        statusFilter === 'past' ? hasCheckout : true;

      return matchesSearch && matchesStatus;
    }).sort((a, b) => {
      return isSortAsc ? a.timestamp - b.timestamp : b.timestamp - a.timestamp;
    });
  }, [guests, search, statusFilter, pageConfigs?.registry?.sortOrder]);

  // Apply page size limitation dynamically according to pageConfigs
  const paginatedGuests = useMemo(() => {
    const sizeString = pageConfigs?.registry?.pageSize || '20';
    if (sizeString === 'all') return filteredGuests;
    const limit = parseInt(sizeString, 10);
    return isNaN(limit) ? filteredGuests : filteredGuests.slice(0, limit);
  }, [filteredGuests, pageConfigs?.registry?.pageSize]);

  const activeGuestsCountByRoom = useMemo(() => {
    const map: Record<string, number> = {};
    guests.forEach(g => {
      if (g.roomNumber && !(g.checkOutDate && g.checkoutConfirmed)) {
        map[g.roomNumber] = (map[g.roomNumber] || 0) + 1;
      }
    });
    return map;
  }, [guests]);

  const currentPoliceGuests: Guest[] = [];
  const pastPoliceGuests: Guest[] = [];

  const submitCheckoutUpdate = (guestId: string, newDate: string) => {
    let isLate = false;
    if (newDate) {
      try {
        const today = new Date();
        const checkOut = new Date(newDate);
        if (!isNaN(checkOut.getTime())) {
          const isToday = today.getFullYear() === checkOut.getFullYear() &&
                          today.getMonth() === checkOut.getMonth() &&
                          today.getDate() === checkOut.getDate();
          if (isToday) {
            const currentHour = today.getHours();
            const currentMin = today.getMinutes();
            if (currentHour > 12 || (currentHour === 12 && currentMin >= 30)) {
              isLate = true;
            }
          }
        }
      } catch (e) {
        console.error('Error calculating late checkout on inline edit:', e);
      }
    }
    onUpdateGuest(guestId, { checkOutDate: newDate, isLateCheckout: isLate });
    setEditingGuestId(null);
  };

  const maskString = (str: string) => {
    if (!str || str.length <= 4) return "****";
    return str.slice(0, 3) + "••••" + str.slice(-2);
  };



  return (
    <div className="w-full max-w-7xl mx-auto px-3 sm:px-6 md:px-0 pb-32 md:pb-6 space-y-6 relative z-10 animate-in fade-in duration-500 overflow-hidden" dir="rtl">
      
      {/* Top Controls: Search and Navigation Switches */}
      <div className="glass-panel p-4 sm:p-6 flex flex-col lg:flex-row items-center justify-between gap-4">
        
        {/* Search Input field */}
        <div className="relative w-full lg:w-[320px]">
          <Search className="w-4 h-4 absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-4 pr-10 py-2.5 glass-input font-bold text-xs placeholder:text-slate-400 text-right"
            placeholder="البحث بالاسم، الغرفة أو رقم الهوية..."
          />
        </div>

        {/* Shield and Status filters */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-center sm:justify-end">
          {/* Record Count Badge */}
          <div className="text-[10px] sm:text-xs bg-slate-100 dark:bg-slate-900 text-[#cca43b] dark:text-amber-400 font-sans font-black px-3 py-2 rounded-xl border border-slate-200/50 dark:border-slate-800 shadow-sm select-none">
            {paginatedGuests.length === filteredGuests.length 
              ? `${filteredGuests.length} سطر مسجل` 
              : `معروض ${paginatedGuests.length} من أصل ${filteredGuests.length}`}
          </div>

          {activeRegistry === 'info_ledger' && role === 'receptionist' && (
            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value as FilterStatus)}
              className="px-3 py-2 sm:px-4 sm:py-2.5 glass-input outline-none text-[11px] sm:text-xs font-bold cursor-pointer"
            >
              <option value="all">كل النزلاء</option>
              <option value="current">المقيمون حالياً</option>
              <option value="past">المغادرون سابقاً</option>
            </select>
          )}

          {/* Privacy Toggle button for Receptionist */}
          {role === 'receptionist' && activeRegistry === 'info_ledger' && (
            <button
              onClick={() => setPrivacyMode(prev => !prev)}
              className={`p-2 sm:p-2.5 rounded-xl border transition-all cursor-pointer ${
                privacyMode 
                  ? 'bg-slate-900 border-slate-800 text-white shadow-inner' 
                  : 'bg-white/20 hover:bg-white/30 text-slate-600 dark:text-slate-200 border-white/20'
              }`}
              title="درع الحماية لإخفاء الهوية عند وقوف الزوار أمام الشاشة"
            >
              {privacyMode ? <EyeOff className="w-4 h-4 text-white" /> : <Eye className="w-4 h-4 text-inherit" />}
            </button>
          )}
        </div>
      </div>

      {/* Main Registry Display Frame */}
      <div className="glass-panel overflow-hidden">
        
        {/* Title Banner */}
        <div className="zellige-panel-header text-white p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-right">
          <div className="flex flex-col sm:flex-row items-center gap-3">
            <div className="bg-slate-950/40 p-2 sm:p-2.5 rounded-xl border border-[#cca43b]/40 shadow-sm">
              <BookOpen className="w-4 h-4 text-amber-400" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-black text-slate-100">
                {activeRegistry === 'info_ledger' ? 'دفتر معلومات النزيل (الكامل)' : 'دفتر النزلاء للشرطة والمفتشين (المبسط)'}
              </h2>
            </div>
          </div>
          
          <div className="text-[9px] sm:text-[10px] bg-slate-950/40 text-amber-400 font-mono font-black px-3 py-1.5 rounded-lg border border-white/10 shadow-sm whitespace-nowrap">
            {paginatedGuests.length === filteredGuests.length 
              ? `${filteredGuests.length} سطر` 
              : `معروض ${paginatedGuests.length} من أصل ${filteredGuests.length}`}
          </div>
        </div>

        {/* Mobile View Toggle */}
        <div className="flex md:hidden items-center justify-between p-3.5 bg-slate-50 dark:bg-slate-950/60 border-b border-slate-150 dark:border-slate-850 gap-2">
          <span className="text-[10px] font-black text-slate-500">طريقة العرض للهاتف:</span>
          <div className="flex bg-slate-200/60 dark:bg-slate-900 p-1 rounded-xl border border-slate-300/40 dark:border-slate-850">
            <button
              type="button"
              onClick={() => setMobileViewType('table')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                mobileViewType === 'table'
                  ? 'bg-[#cca43b] text-slate-950 shadow-sm font-black'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              جدول مسطح
            </button>
            <button
              type="button"
              onClick={() => setMobileViewType('cards')}
              className={`px-3 py-1.5 rounded-lg text-[10px] font-black transition-all cursor-pointer ${
                mobileViewType === 'cards'
                  ? 'bg-[#cca43b] text-slate-950 shadow-sm font-black'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              بطاقات الهوية
            </button>
          </div>
        </div>

        {/* TABLES AREA */}
        
        {/* View 1: Guest Information Ledger - مفصل لكامل البيانات التاريخية */}
        {activeRegistry === 'info_ledger' ? (
          <>
          {/* Scroll instruction for mobile */}
          {mobileViewType === 'table' && (
            <div className="block md:hidden text-center py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-amber-600 dark:text-amber-400 text-[9px] font-black animate-pulse select-none">
              اسحب لليمين أو اليسار لعرض كامل بيانات الجدول
            </div>
          )}
          <TableScrollContainer className={`${mobileViewType === 'table' ? 'block' : 'hidden md:block'} pb-1`}>
            <table className="w-full text-right border-collapse text-xs min-w-[1000px] md:min-w-0">
              <thead className="bg-slate-100 border-b border-slate-250 text-slate-900 font-black">
                <tr>
                  <th className="py-4 px-4 w-12 text-center text-slate-850">#</th>
                  <th className="py-4 px-3 w-16 text-center text-slate-850">الغرفة</th>
                  <th className="py-4 px-4 text-slate-850">الاسم واللقب / الاسم اللاتيني</th>
                  <th className="py-4 px-4 text-slate-850">وثيقة الهوية</th>
                  <th className="py-4 px-4 text-slate-850">تاريخ ومكان الميلاد والبلد</th>
                  <th className="py-4 px-4 text-slate-850">الجنسية</th>
                  <th className="py-4 px-4 text-slate-850">معلومات الوالدين</th>
                  <th className="py-4 px-4 text-slate-850">تواريخ الإقامة والاقتران</th>
                  <th className="py-4 px-4 text-slate-850">الملاحظات</th>
                  <th className="py-4 px-4 text-center w-28 text-slate-850">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-150">
                {paginatedGuests.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="py-16 text-center text-slate-400 font-bold">
                      لا توجد نزلاء مسجلين يطابقون شروط البحث الحالية.
                    </td>
                  </tr>
                ) : (
                  paginatedGuests.map((guest, index) => {
                    const isEditing = editingGuestId === guest.id;
                    return (
                      <tr key={`${guest.id || index}-${index}`} className="hover:bg-indigo-50/15 transition-colors odd:bg-white even:bg-slate-50/10">
                        <td className="py-4 px-4 text-center font-bold text-slate-400">{index + 1}</td>
                        <td className="py-4 px-3 text-center">
                          <div className="flex flex-col items-center justify-center gap-1">
                            <div className="flex items-center gap-1.5 justify-center">
                              {(() => {
                                const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                                if (count > 1) {
                                  return (
                                    <span 
                                      className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-blue-400 inline-block shadow-sm animate-pulse shrink-0" 
                                      title="إقامة مشتركة (يوجد أكثر من نزيل في الغرفة)"
                                    />
                                  );
                                } else {
                                  return (
                                    <span 
                                      className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-400 inline-block shadow-sm shrink-0" 
                                      title="غرفة فردية أو متاحة لباقي الأسرة"
                                    />
                                  );
                                }
                              })()}
                              <span className="inline-block bg-slate-900 text-white font-mono font-black px-2.5 py-1 rounded-xl text-center text-xs min-w-10 shadow-sm leading-none">
                                {guest.roomNumber}
                              </span>
                            </div>
                            {(() => {
                              const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                              const statusValue = getEffectiveRoomStatus(guest.roomNumber, count, roomStatuses);
                              const conf = STATUS_CONFIGS[statusValue];
                              const Icon = conf.icon;
                              return (
                                <span 
                                  title={`حالة الغرفة اليدوية: ${conf.label}`}
                                  className={`inline-flex items-center gap-1 text-[8.5px] font-bold px-1.5 py-0.5 rounded-md border ${conf.bg} ${conf.text} ${conf.border}`}
                                >
                                  <Icon className="w-2.5 h-2.5 shrink-0" />
                                  <span>{conf.label}</span>
                                </span>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="font-extrabold text-slate-900 text-[13px]">
                            {guest.firstNameAr} {guest.lastNameAr}
                          </div>
                          <div className="text-[9.5px] text-slate-500 font-bold uppercase tracking-wider font-sans mt-0.5">
                            {guest.firstNameEn} {guest.lastNameEn}
                          </div>
                          <div className="mt-1">
                            {(() => {
                              const stayStatus = getGuestStayStatus(guest);
                              return (
                                <div className="flex flex-wrap gap-1 items-center">
                                  <span className="text-[9px] bg-amber-500/10 text-amber-800 dark:text-[#cca43b] font-extrabold px-1.5 py-0.5 rounded border border-amber-200/40">
                                    {guest.roomClassification || 'النزيل الأول'}
                                  </span>
                                  <>
                                    <span className="text-[9px] bg-indigo-500/10 text-indigo-850 dark:text-indigo-300 font-mono font-black px-1.5 py-0.5 rounded border border-indigo-200/30">
                                      {stayStatus.classificationName} ({stayStatus.totalHoursOrDaysStr})
                                    </span>
                                    {stayStatus.isOverdue ? (
                                      <span className="text-[9px] bg-rose-500/15 text-rose-700 dark:text-rose-400 font-extrabold px-1.5 py-0.5 rounded border border-rose-300 dark:border-rose-800/60 flex items-center gap-0.5" title="يجب تحديث البيانات وتحصيل المستحقات.">
                                        يجب الدفع ({stayStatus.expectedCheckOutStr})
                                      </span>
                                    ) : !guest.checkoutConfirmed && (
                                      <>
                                        <span className="text-[9px] bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-bold px-1.5 py-0.5 rounded border border-emerald-200/30">
                                          مغادرة متوقعة: {stayStatus.expectedCheckOutStr}
                                        </span>
                                        {guest.isPaid ? (
                                          <span className="text-[9px] bg-emerald-600 text-white font-extrabold px-1.5 py-0.5 rounded flex items-center gap-0.5" title="تم سداد مستحقات الإقامة بالكامل">
                                            تم الدفع
                                          </span>
                                        ) : (
                                          <span className="text-[9px] bg-rose-600 text-white font-extrabold px-1.5 py-0.5 rounded flex items-center gap-0.5 animate-pulse" title="غير خالص ومستحق السداد">
                                            يجب الدفع
                                          </span>
                                        )}
                                      </>
                                    )}
                                  </>
                                </div>
                              );
                            })()}
                          </div>
                        </td>
                        <td className="py-4 px-4">
                          <span className="font-bold text-slate-700 block">{guest.idType}</span>
                          <span className="font-mono text-[10.5px] text-indigo-700 font-bold mt-0.5 block">
                            {privacyMode ? maskString(guest.idNumber) : guest.idNumber}
                          </span>
                        </td>
                        <td className="py-4 px-4">
                          <span className="font-mono font-bold text-slate-800 block">{formatDateDMY(guest.dob)}</span>
                          <span className="text-slate-500 font-semibold text-[10px] mt-0.5 block">{guest.pob}</span>
                        </td>
                        <td className="py-4 px-4">
                          <span className="font-extrabold text-indigo-900 bg-indigo-50 px-2 py-0.5 rounded-lg border border-indigo-100">{guest.nationality || 'جزائرية'}</span>
                        </td>
                        <td className="py-4 px-4">
                          <div className="text-slate-700 font-medium font-bold block">الأب: <span className="font-black text-slate-950">{guest.fatherName || 'لم يسجل'}</span></div>
                          <div className="text-slate-500 text-[10px] mt-0.5 font-bold block">الأم: <span className="font-black text-slate-950">{guest.motherFullName || 'لم يسجل'}</span></div>
                        </td>
                        <td className="py-4 px-4">
                          <div className="text-slate-850">دخول: <span className="font-bold font-mono text-[11px] text-slate-950">{formatDateDMY(guest.checkInDate)}</span></div>
                          <div className="text-slate-550 text-[10px] mt-1.5 flex flex-col gap-1 items-start">
                            <div className="flex items-center gap-1.5">
                              <span>خروج:</span>
                              {isEditing ? (
                                <InlineCalendarDatePicker 
                                  value={guest.checkOutDate || ''} 
                                  onChange={(newVal) => submitCheckoutUpdate(guest.id, newVal)} 
                                  onCancel={() => setEditingGuestId(null)} 
                                />
                              ) : (
                                <div className="flex items-center gap-1">
                                  {guest.checkOutDate ? (
                                    <span className="font-bold font-mono text-slate-950 dark:text-white">{formatDateDMY(guest.checkOutDate)}</span>
                                  ) : (
                                    <span className="text-slate-400 font-bold text-[9.5px] bg-slate-100 px-1.5 py-0.5 rounded">[قيد الإقامة]</span>
                                  )}
                                  {role === 'receptionist' && (
                                    <button 
                                      onClick={() => setEditingGuestId(guest.id)}
                                      className="text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-[#cca43b] p-0.5 rounded hover:bg-indigo-50 dark:hover:bg-indigo-950/45 transition-colors cursor-pointer"
                                      title="تعديل تاريخ الخروج"
                                    >
                                      <Edit className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                            {!isEditing && guest.checkOutDate && (
                              <div className="mt-1">
                                {role === 'receptionist' && !hotelSettings?.hideCheckoutBtn ? (
                                  guest.checkoutConfirmed ? (
                                    <button
                                      onClick={() => onUpdateGuest(guest.id, { checkoutConfirmed: false })}
                                      className="text-emerald-700 hover:text-rose-600 bg-emerald-55 hover:bg-rose-50 dark:bg-emerald-950/20 dark:hover:bg-rose-955/20 px-1.5 py-0.5 rounded border border-emerald-202/50 hover:border-rose-200 transition-colors flex items-center gap-0.5 cursor-pointer font-black text-[9px]"
                                      title="إلغاء تأكيد الخروج اليدوي وإعادة النزيل كمقيم حالي"
                                    >
                                      <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                      <span>خروج مؤكّد (إلغاء)</span>
                                    </button>
                                  ) : (
                                    <button
                                      onClick={() => onUpdateGuest(guest.id, { checkoutConfirmed: true })}
                                      className="bg-amber-600 hover:bg-amber-700 text-white font-black px-1.5 py-0.5 rounded text-[9px] transition-colors cursor-pointer flex items-center gap-0.5"
                                      title="تأكيد خروج النزيل يدوياً"
                                    >
                                      <CheckCircle2 className="w-2.5 h-2.5" />
                                      <span>تأكيد الخروج اليدوي</span>
                                    </button>
                                  )
                                ) : (
                                  guest.checkoutConfirmed ? (
                                    <span className="text-emerald-700 bg-emerald-58 dark:bg-emerald-950/30 px-1.5 py-0.5 rounded border border-emerald-202/50 font-black text-[9px] inline-flex items-center gap-0.5" title="تم إنهاء وتأكيد الخروج للنزيل">
                                      <CheckCircle2 className="w-2.5 h-2.5 text-emerald-600" />
                                      <span>خروج مؤكّد</span>
                                    </span>
                                  ) : (
                                    <span className="text-slate-550 bg-slate-100 dark:bg-slate-900 px-1.5 py-0.5 rounded border border-slate-202/50 font-black text-[9px] inline-flex items-center gap-0.5" title="النزيل مقيم حالياً">
                                      <CheckCircle2 className="w-2.5 h-2.5 text-slate-400" />
                                      <span>قيد الإقامة</span>
                                    </span>
                                  )
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="py-4 px-4 text-slate-600 dark:text-slate-400 max-w-[140px] overflow-hidden text-ellipsis" title={guest.notes}>
                          {guest.notes || <span className="text-slate-300 italic">لا يوجد</span>}
                        </td>
                        <td className="py-4 px-4 text-center whitespace-nowrap space-x-1.5 space-x-reverse">
                          {!hotelSettings?.hidePrintFormDirectly && (
                            <button 
                              onClick={() => onPrintGuest(guest)}
                              className="p-2 text-indigo-600 dark:text-indigo-400 hover:text-white hover:bg-indigo-600 border border-indigo-100 hover:border-indigo-600 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                              title="طباعة الاستمارة الفردية"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                          )}
                          
                          {/* Transfer Guest Button (receptionist only) */}
                          {role === 'receptionist' && !guest.checkoutConfirmed && !hotelSettings?.hideTransferBtn && (
                            <button 
                              onClick={() => setTransferringGuest(guest)}
                              className="p-2 text-amber-600 hover:text-white hover:bg-[#cca43b] border border-amber-200 hover:border-[#cca43b] rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                              title="نقل النزيل لغرفة وتصنيف آخر"
                            >
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                                <path d="m16 3 4 4-4 4M20 7H9M8 21l-4-4 4-4M4 17h11"/>
                              </svg>
                            </button>
                          )}

                          {/* Edit Full Guest Button */}
                          {role === 'receptionist' && isPageEnabled('form') && !hotelSettings?.hideEditGuestBtn && (
                            <button 
                              onClick={() => onEditFullGuest(guest)}
                              className="p-2 text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-800 hover:text-emerald-700 dark:hover:text-amber-400 hover:bg-emerald-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 hover:border-emerald-300 dark:hover:border-amber-500/50 rounded-xl inline-flex transition-all cursor-pointer shadow-xs align-middle"
                              title="تعديل تفصيلي للبيانات"
                            >
                              <Edit className="w-3.5 h-3.5" />
                            </button>
                          )}
                          
                          {/* Delete Action (receptionist only) */}
                          {role === 'receptionist' && !hotelSettings?.hideDeleteGuestBtn && (
                            confirmDeleteId === guest.id ? (
                              <span className="inline-flex gap-1 animate-in zoom-in-95 duration-200 relative z-30 align-middle">
                                <button 
                                  onClick={() => { onDeleteGuest(guest.id); setConfirmDeleteId(null); }}
                                  className="px-2 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-black border border-rose-500 shadow-sm leading-none"
                                  title="تأكيد الحذف النهائي"
                                >
                                  تأكيد
                                </button>
                                <button 
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-lg text-[10px] font-black border border-slate-300 dark:border-slate-600 hover:bg-slate-300 shadow-sm leading-none"
                                  title="إلغاء الحذف"
                                >
                                  إلغاء
                                </button>
                              </span>
                            ) : (
                              <button 
                                onClick={() => setConfirmDeleteId(guest.id)}
                                className="p-2 text-rose-600 dark:text-rose-450 hover:text-white hover:bg-rose-600 border border-indigo-100 hover:border-rose-600 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                                title="حذف النزيل نهائياً في حالة وجود خطأ"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </TableScrollContainer>

          {/* Comfortable visual security cards for Mobile Devices */}
          <div className={`${mobileViewType === 'cards' ? 'block md:hidden' : 'hidden'} p-3 sm:p-4 space-y-4`}>
            {paginatedGuests.length === 0 ? (
              <div className="py-12 text-center text-slate-400 font-bold bg-slate-50 dark:bg-slate-900/40 p-6 rounded-2xl border border-dashed border-slate-200 dark:border-slate-850">
                <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto mb-2 opacity-55 animate-bounce" />
                <span>لا يوجد نزلاء مسجلين ومطابقين لتصفية البحث الحالية.</span>
              </div>
            ) : (
              <AnimatePresence mode="popLayout">
                {paginatedGuests.map((guest, index) => {
                  const isEditing = editingGuestId === guest.id;
                  const currentRoomActiveCount = activeGuestsCountByRoom[guest.roomNumber] || 0;
                  const currentRoomStatus = getEffectiveRoomStatus(guest.roomNumber, currentRoomActiveCount, roomStatuses);
                  const statusConf = STATUS_CONFIGS[currentRoomStatus] || { bg: 'bg-slate-200', text: 'text-slate-800', border: 'border-slate-300', label: 'غير معروف', icon: Info };
                  const StatusIcon = statusConf.icon;

                  const isCheckedOut = !!guest.checkoutConfirmed;

                  return (
                    <motion.div
                      key={`${guest.id || index}-mob-passport-badge`}
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.25 }}
                      className="bg-white dark:bg-[#111827] border border-slate-200/90 dark:border-slate-800/80 rounded-3xl p-4 sm:p-5 shadow-lg relative overflow-hidden select-none active:border-[#cca43b]/40 transition-all space-y-4 text-right"
                    >
                      {/* Left glowing border accent representing state */}
                      <div className={`absolute top-0 bottom-0 left-0 w-2.5 ${isCheckedOut ? 'bg-slate-400 dark:bg-slate-600' : 'bg-emerald-500'}`} />

                      {/* Header row: Index & Status Ring & Room Pill */}
                      <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-950 p-2.5 rounded-2xl border border-slate-100 dark:border-slate-900 pl-4">
                        <span className="text-xs font-black text-slate-400 font-mono">#{index + 1}</span>
                        
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {/* Room identifier */}
                          <span className="inline-flex items-center gap-1 bg-[#cca43b] text-slate-950 font-mono font-black px-2.5 py-1 rounded-xl text-[11px] leading-tight shadow-sm">
                            {(() => {
                              const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                              if (count > 1) {
                                return (
                                  <span 
                                    className="w-2 h-2 rounded-full bg-blue-600 border border-blue-400 inline-block shrink-0 animate-pulse" 
                                    title="إقامة مشتركة"
                                  />
                                );
                              } else {
                                return (
                                  <span 
                                    className="w-2 h-2 rounded-full bg-emerald-600 border border-emerald-400 inline-block shrink-0" 
                                    title="إقامة فردية / غرفة متاحة"
                                  />
                                );
                              }
                            })()}
                            <span>غرفة {guest.roomNumber}</span>
                          </span>

                          {/* Room Clean Status */}
                          <span className={`inline-flex items-center gap-1 text-[9px] font-black px-2 py-0.5 rounded-lg border ${statusConf.bg} ${statusConf.text} ${statusConf.border}`}>
                            <StatusIcon className="w-3 h-3 shrink-0" />
                            <span>{statusConf.label}</span>
                          </span>

                          {/* Checkout Status Pill */}
                          {isCheckedOut ? (
                            <span className="text-[9px] font-black bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400 px-2.5 py-0.5 rounded-lg border border-slate-300 dark:border-slate-700">
                              غادر
                            </span>
                          ) : (
                            <span className="text-[9px] font-black bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-400 px-2.5 py-0.5 rounded-lg border border-emerald-200/30 animate-pulse">
                              نزيل مقيم
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Guest Name & Classification row */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="space-y-0.5">
                          <h4 className="text-sm font-black text-slate-900 dark:text-white leading-snug">
                            {guest.firstNameAr} {guest.lastNameAr}
                          </h4>
                          <p className="text-[11px] text-slate-400 font-extrabold uppercase tracking-wider font-mono">
                            {guest.firstNameEn} {guest.lastNameEn}
                          </p>
                          <div className="flex items-center gap-1.5 mt-1.5 text-[10px] bg-amber-500/10 text-amber-800 dark:text-[#cca43b] font-black px-2 py-0.5 rounded border border-amber-200/40 w-fit">
                            <Bed className="w-3.5 h-3.5 text-[#cca43b]" />
                            <span>{guest.roomClassification || 'النزيل الأول'}</span>
                          </div>
                        </div>

                        {/* Traditional Moroccan star icon decoration */}
                        <div className="bg-slate-50 dark:bg-slate-950/40 border border-[#cca43b]/20 p-2.5 rounded-xl text-slate-305">
                          <Sparkles className="w-4 h-4 text-[#cca43b]/40" />
                        </div>
                      </div>

                      {/* Metadata Bento Details Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50/70 dark:bg-slate-950/40 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-900/60 font-sans shadow-inner">
                        
                        {/* ID Document info */}
                        <div className="space-y-1">
                          <span className="text-slate-400 flex items-center gap-1 text-[9px] font-extrabold leading-none">
                            <FileText className="w-3.5 h-3.5 text-[#cca43b]" />
                            <span>وثيقة الهوية الرسمية:</span>
                          </span>
                          <div className="font-black text-slate-800 dark:text-slate-200">{guest.idType}</div>
                          <div className="font-mono text-[10px] text-indigo-700 dark:text-indigo-400 font-bold tracking-wider leading-none">
                            {privacyMode ? maskString(guest.idNumber) : guest.idNumber}
                          </div>
                        </div>

                        {/* Birth & Residence Details */}
                        <div className="space-y-1 border-t sm:border-t-0 sm:border-r border-slate-200/40 dark:border-slate-800/60 pt-2 sm:pt-0 sm:pr-3">
                          <span className="text-slate-400 flex items-center gap-1 text-[9px] font-extrabold leading-none">
                            <Info className="w-3.5 h-3.5 text-[#cca43b]" />
                            <span>تاريخ ومكان الولادة:</span>
                          </span>
                          <div className="font-mono font-bold text-slate-800 dark:text-slate-205">{formatDateDMY(guest.dob)}</div>
                          <div className="text-slate-500 dark:text-slate-400 text-[10px] font-medium leading-none mt-0.5">{guest.pob || 'بلدية الولادة غير مسجلة'}</div>
                        </div>

                        {/* Nationality and Parents */}
                        <div className="col-span-1 sm:col-span-2 border-t border-slate-200/40 dark:border-slate-800/60 pt-2.5 grid grid-cols-2 gap-2">
                          <div className="space-y-0.5">
                            <span className="text-slate-400 block text-[9px] font-extrabold leading-none">الجنسية والدولة:</span>
                            <span className="font-black text-indigo-950 dark:text-indigo-300 text-[11px] bg-indigo-50 dark:bg-indigo-950/20 px-1.5 py-0.5 rounded border border-indigo-100 dark:border-indigo-900 mt-0.5 inline-block">
                              {guest.nationality || 'جزائرية'}
                            </span>
                          </div>

                          <div className="space-y-0.5 border-r border-slate-200/50 dark:border-slate-800/50 pr-2">
                            <span className="text-slate-400 block text-[9px] font-extrabold leading-none">بيان الولاية والوالدين بالأكمل:</span>
                            <span className="block font-black text-slate-700 dark:text-slate-300 text-[10.5px]">الأب: {guest.fatherName || 'لم يسجل'}</span>
                            <span className="block text-slate-500 dark:text-slate-400 text-[10px] font-bold">الأم: {guest.motherFullName || 'لم تسجل'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Checkin and checkout manager tool (mobile-friendly) */}
                      <div className="text-xs bg-slate-50 dark:bg-slate-950 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-900 space-y-2.5">
                        <div className="flex justify-between items-center text-[11px]">
                          <span className="text-slate-500 font-bold flex items-center gap-1">
                            تاريخ الدخول والحلول:
                          </span>
                          <span className="font-extrabold font-mono text-slate-900 dark:text-slate-200 bg-gray-200/40 dark:bg-gray-800 px-2 py-0.5 rounded">
                            {formatDateDMY(guest.checkInDate)}
                            {(guest.checkInTime || guest.timestamp) && ` - ${guest.checkInTime || new Date(Number(guest.timestamp)).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })}`}
                          </span>
                        </div>

                        <div className="flex flex-col gap-1.5 pt-2 border-t border-slate-200/40 dark:border-slate-900/40">
                          <div className="flex justify-between items-center">
                            <span className="text-slate-500 font-bold text-[11px] flex items-center gap-1">
                              تاريخ المغادرة الأقصى:
                            </span>
                            
                            {isEditing ? (
                              <InlineCalendarDatePicker 
                                value={guest.checkOutDate || ''} 
                                onChange={(newVal) => submitCheckoutUpdate(guest.id, newVal)} 
                                onCancel={() => setEditingGuestId(null)} 
                              />
                            ) : (
                              <div className="flex items-center gap-1.5">
                                {guest.checkOutDate ? (
                                  <span className="font-bold font-mono text-slate-950 dark:text-white bg-gray-200/40 dark:bg-gray-700 px-2 py-0.5 rounded">{formatDateDMY(guest.checkOutDate)}</span>
                                ) : (
                                  <span className="text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20 text-[9.5px] font-bold">[قيد الإقامة بالمرقد]</span>
                                )}
                                <motion.button 
                                  whileTap={{ scale: 0.9 }}
                                  onClick={() => setEditingGuestId(guest.id)}
                                  className="text-indigo-600 dark:text-indigo-400 p-1.5 rounded-lg hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/20 cursor-pointer border border-indigo-100 dark:border-indigo-900/30 font-black text-[10px]"
                                  title="تعديل تاريخ المغادرة"
                                >
                                  <Edit className="w-3 h-3" />
                                  <span>تعديل</span>
                                </motion.button>
                              </div>
                            )}
                          </div>

                          {!isEditing && guest.checkOutDate && (
                            <div className="pt-1">
                              {guest.checkoutConfirmed ? (
                                <button
                                  onClick={() => onUpdateGuest(guest.id, { checkoutConfirmed: false })}
                                  className="w-full text-emerald-700 bg-emerald-50 hover:bg-rose-50 dark:bg-emerald-950/20 px-3 py-2 rounded-xl border border-emerald-250 transition-colors flex items-center justify-center gap-1 cursor-pointer font-black text-[11px]"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                  <span>الخروج مؤكّد (إلغاء الخروج)</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => onUpdateGuest(guest.id, { checkoutConfirmed: true })}
                                  className="w-full bg-amber-600 hover:bg-amber-700 text-white font-black px-3 py-2 rounded-xl transition-colors cursor-pointer flex items-center justify-center gap-1.5 text-[11.5px] shadow-sm hover:scale-[1.01] active:scale-95"
                                >
                                  <CheckCircle2 className="w-4 h-4 text-white" />
                                  <span>تأكيد الخروج اليدوي للنزيل</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Notes item */}
                      {guest.notes && (
                        <div className="text-[10px] text-slate-800 dark:text-[#cca43b] bg-amber-500/5 p-2 rounded-xl border border-amber-300/30 dark:border-amber-400/20 italic font-medium">
                          ملاحظات: {guest.notes}
                        </div>
                      )}

                      {/* HUGE COMFORTABLE PADDED BUTTONS FOR PHONES */}
                      <div className={`grid ${role === 'receptionist' ? 'grid-cols-5' : 'grid-cols-3'} gap-2 pt-2 border-t border-slate-100 dark:border-slate-900`}>
                        
                        {/* Print Form */}
                        {!hotelSettings?.hidePrintFormDirectly && (
                          <motion.button 
                            whileTap={{ scale: 0.94 }}
                            onClick={() => onPrintGuest(guest)}
                            className="py-3 px-2 text-indigo-700 bg-indigo-50 hover:bg-indigo-600 hover:text-white rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border border-indigo-150 cursor-pointer active:scale-95"
                            title="طباعة استمارة النزيل"
                          >
                            <Printer className="w-4 h-4 shrink-0" />
                            <span className="text-[10px] font-black">الاستمارة</span>
                          </motion.button>
                        )}

                        {/* Print Receipt */}
                        <motion.button 
                          whileTap={{ scale: 0.94 }}
                          onClick={() => handleOpenGuestReceipt(guest)}
                          className="py-3 px-2 text-amber-800 bg-amber-50 hover:bg-amber-600 hover:text-white rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border border-amber-200 cursor-pointer active:scale-95"
                          title="طباعة وصل استلام مالي للنزيل"
                        >
                          <Receipt className="w-4 h-4 shrink-0" />
                          <span className="text-[10px] font-black">وصل استلام</span>
                        </motion.button>

                        {role !== 'receptionist' ? (
                          /* View Details button for non-receptionists */
                          <motion.button 
                            whileTap={{ scale: 0.94 }}
                            onClick={() => setSelectedGuestForModal(guest)}
                            className="py-3 px-2 text-emerald-700 bg-emerald-50 hover:bg-emerald-600 hover:text-white rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border border-emerald-150 cursor-pointer active:scale-95"
                          >
                            <Eye className="w-4 h-4 shrink-0" />
                            <span className="text-[10px] font-black">عرض التفاصيل</span>
                          </motion.button>
                        ) : (
                          <>
                            {/* Transfer Room */}
                            {!guest.checkoutConfirmed && !hotelSettings?.hideTransferBtn && (
                              <motion.button 
                                whileTap={{ scale: 0.94 }}
                                onClick={() => setTransferringGuest(guest)}
                                className="py-3 px-2 text-amber-700 bg-amber-50 hover:bg-[#cca43b] hover:text-white rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border border-amber-150 cursor-pointer active:scale-95"
                              >
                                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                                  <path d="m16 3 4 4-4 4M20 7H9M8 21l-4-4 4-4M4 17h11"/>
                                </svg>
                                <span className="text-[10px] font-black">تحويل الغرفة</span>
                              </motion.button>
                            )}

                            {/* Edit */}
                            {isPageEnabled('form') && !hotelSettings?.hideEditGuestBtn && (
                              <motion.button 
                                whileTap={{ scale: 0.94 }}
                                onClick={() => onEditFullGuest(guest)}
                                className="py-3 px-2 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-700 dark:hover:bg-slate-700 hover:text-white rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border border-slate-200 dark:border-slate-800 cursor-pointer active:scale-95"
                              >
                                <Edit className="w-4 h-4 shrink-0" />
                                <span className="text-[10px] font-black">تعديل</span>
                              </motion.button>
                            )}

                            {/* Delete with inline confirmation */}
                            {!hotelSettings?.hideDeleteGuestBtn && (
                              confirmDeleteId === guest.id ? (
                                <motion.button 
                                  whileTap={{ scale: 0.94 }}
                                  onClick={() => { onDeleteGuest(guest.id); setConfirmDeleteId(null); }}
                                  className="py-3 px-1.5 bg-rose-600 text-white rounded-2xl flex flex-col items-center justify-center gap-0.5 font-bold border border-rose-700 cursor-pointer text-[9px] tracking-wide animate-pulse"
                                >
                                  تأكيد الحذف
                                </motion.button>
                              ) : (
                                <motion.button 
                                  whileTap={{ scale: 0.94 }}
                                  onClick={() => setConfirmDeleteId(guest.id)}
                                  className="py-3 px-2 text-rose-600 bg-rose-50 hover:bg-rose-600 hover:text-white rounded-2xl flex flex-col items-center justify-center gap-1 transition-all border border-rose-100 cursor-pointer active:scale-95"
                                >
                                  <Trash2 className="w-4 h-4 shrink-0" />
                                  <span className="text-[10px] font-black">حذف</span>
                                </motion.button>
                              )
                            )}
                          </>
                        )}

                      </div>

                    </motion.div>
                  );
                })}
              </AnimatePresence>
            )}
          </div>
          </>
        ) : (
          
          /* View 2: Simplified Police Ledger - جدول مرقم بسيط ومفصل يفصل بين النزلاء الحاليين والسابقين بطريقة احترافية */
          <div className="p-4 sm:p-6 space-y-8">
            
            {/* Professional Contact Card for Police urgent inquiries */}
            <div className="bg-gradient-to-r from-slate-950 via-[#0a101f] to-slate-950 border-2 border-[#cca43b]/80 p-5 rounded-2xl shadow-xl relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-5 select-none animate-in fade-in zoom-in-95 duration-500">
              
              {/* Background elegant decoration */}
              <div className="absolute inset-0 bg-[#cca43b]/[0.02] bg-[radial-gradient(#cca43b_1px,transparent_1px)] [background-size:16px_16px] pointer-events-none" />
              <div className="absolute top-[-30px] right-[-30px] w-40 h-40 bg-[#cca43b]/10 rounded-full blur-3xl pointer-events-none" />
              
              <div className="flex flex-col sm:flex-row items-center gap-4 relative z-10 text-center sm:text-right">
                {/* Brass Crest Badge */}
                <div className="w-14 h-14 rounded-full bg-[#cca43b]/10 border-2 border-[#cca43b] flex items-center justify-center text-[#cca43b] shadow-lg shrink-0">
                  <Shield className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <span className="text-[10px] bg-[#cca43b]/20 text-[#cca43b] border border-[#cca43b]/30 px-2.5 py-0.5 rounded-full font-black uppercase tracking-wider">بطاقة التواصل السريع للأجهزة الأمنية</span>
                  <h3 className="text-sm font-black text-white mt-1">مكتب الاستقبال وإدارة {hotelSettings.hotelNameAr}</h3>
                </div>
              </div>

              {/* Contact numbers and buttons */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 relative z-10 w-full md:w-auto shrink-0 min-w-[#280px]">
                
                {/* Phone Call Button */}
                <a 
                  href={`tel:${cleanPhone}`}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0b3c5d] hover:bg-[#0e486e] border border-blue-500/30 font-black text-xs text-white transition-all shadow-md active:scale-95 cursor-pointer hover:shadow-indigo-500/10 hover:-translate-y-0.5"
                >
                  <span className="w-5 h-5 rounded-full bg-blue-950/50 flex items-center justify-center">
                    <span className="bg-emerald-500 w-2 h-2 rounded-full animate-ping"></span>
                  </span>
                  <span>اتصال هاتفي مباشر</span>
                </a>

                {/* WhatsApp Button */}
                <a 
                  href={`https://wa.me/${cleanWaPhone}`} 
                  target="_blank" 
                  rel="noreferrer"
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-600 border border-emerald-500/30 font-black text-xs text-white transition-all shadow-md active:scale-95 cursor-pointer hover:shadow-emerald-500/10 hover:-translate-y-0.5"
                >
                  <svg className="w-4 h-4 fill-current text-white shrink-0" viewBox="0 0 24 24">
                    <path d="M12.004 2c-5.51 0-9.99 4.49-9.99 9.99 0 1.77.47 3.49 1.35 5.02L2 22l5.17-1.35c1.47.8 3.12 1.22 4.82 1.22 5.51 0 9.99-4.49 9.99-9.99s-4.48-9.99-9.99-9.99zm6.6 14.12c-.27.76-1.33 1.39-1.85 1.45-.46.06-.93.07-1.57-.13-2.58-.8-4.25-3.41-4.38-3.58-.13-.17-1.07-1.43-1.07-2.73 0-1.3.68-1.94.92-2.19.24-.25.54-.31.72-.31.18 0 .36.01.52.02.17.01.4.05.61.54.21.52.73 1.79.8 1.93.07.15.11.32.01.52-.1.2-.21.32-.32.45-.11.13-.23.27-.33.39-.11.12-.23.25-.1.47.13.22.58.95 1.24 1.54.85.76 1.56 1 1.78 1.1s.42.08.57-.08c.15-.17.65-.76.82-1.01.17-.25.35-.2.58-.11.23.09 1.47.69 1.72.82.25.13.41.19.47.3.06.11.06.63-.21 1.39z"/>
                  </svg>
                  <span>مراسلة واتساب</span>
                </a>

                {/* Direct Number Panel */}
                <div className="flex-1 sm:flex-none flex flex-col items-center justify-center px-4 py-2 bg-slate-900 border border-slate-800 rounded-xl font-mono text-center shrink-0 shadow-inner">
                  <span className="text-[8px] text-[#cca43b] font-black uppercase">الخط الساخن</span>
                  <span className="text-sm font-black text-slate-100 tracking-wider">{hotelSettings.hotelPhone}</span>
                </div>
              </div>

            </div>
            
            {/* Quick Advanced Security Indicators Bar */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-in fade-in slide-in-from-top-4 duration-500 delay-100 font-sans">
              
              {/* Card 1: Active Guests */}
              <div className="p-4 bg-emerald-500/5 dark:bg-emerald-500/10 border border-emerald-500/20 rounded-2xl flex items-center gap-3.5 shadow-sm hover:shadow-emerald-500/5 transition-all">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/10 dark:bg-emerald-500/20 flex items-center justify-center text-emerald-700 dark:text-emerald-400">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-extrabold">النزلاء المقيمون حالياً</span>
                  <span className="text-lg font-black text-emerald-800 dark:text-emerald-250 font-mono tracking-xs">
                    {currentPoliceGuests.length}
                  </span>
                </div>
              </div>

              {/* Card 2: Represented Nationalities */}
              <div className="p-4 bg-[#cca43b]/5 dark:bg-[#cca43b]/10 border border-[#cca43b]/20 rounded-2xl flex items-center gap-3.5 shadow-sm hover:shadow-[#cca43b]/5 transition-all">
                <div className="w-10 h-10 rounded-xl bg-[#cca43b]/10 dark:bg-[#cca43b]/20 flex items-center justify-center text-[#cca43b]">
                  <Users className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-extrabold">الجنسيات الـمسجلة</span>
                  <span className="text-lg font-black text-amber-805 dark:text-amber-400 font-mono">
                    {Array.from(new Set(guests.map(g => g.nationality || 'جزائرية'))).length}
                  </span>
                </div>
              </div>

              {/* Card 3: Total Historic Database Archive */}
              <div className="p-4 bg-slate-500/5 dark:bg-slate-500/10 border border-slate-500/20 rounded-2xl flex items-center gap-3.5 shadow-sm hover:shadow-slate-500/5 transition-all">
                <div className="w-10 h-10 rounded-xl bg-slate-500/10 dark:bg-slate-500/20 flex items-center justify-center text-slate-600 dark:text-slate-350">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <span className="block text-[10px] text-slate-500 dark:text-slate-400 font-extrabold">إجمالي السـجلات الأرشيفية</span>
                  <span className="text-lg font-black text-slate-800 dark:text-slate-200 font-mono">
                    {guests.length}
                  </span>
                </div>
              </div>

            </div>
              
              {mobileViewType === 'table' && (
                <div className="block md:hidden text-center py-1.5 bg-indigo-500/10 border border-indigo-500/20 text-indigo-600 dark:text-indigo-400 text-[9px] font-black rounded-lg mb-2 animate-pulse select-none">
                  اسحب لليمين أو اليسار لعرض كامل بيانات كشف المقيمين
                </div>
              )}
              <TableScrollContainer className={`${mobileViewType === 'table' ? 'block' : 'hidden md:block'} rounded-xl border border-slate-350 dark:border-slate-800 bg-white dark:bg-[#111827]/50 shadow-md pb-1`}>
                <table className="w-full text-right border-collapse text-xs min-w-[800px] md:min-w-0">
                  <thead className="bg-[#0b132b] text-white border-b-2 border-amber-500/35 font-bold">
                    <tr>
                      <th className="py-3.5 px-4 w-12 text-center text-amber-400 font-extrabold text-[11px] tracking-wide">#</th>
                      <th className="py-3.5 px-4 text-slate-100 font-extrabold text-[11px] tracking-wide">الاسم الأول</th>
                      <th className="py-3.5 px-4 text-slate-100 font-extrabold text-[11px] tracking-wide">اللقب العائلي</th>
                      <th className="py-3.5 px-4 text-indigo-300 font-extrabold text-[11px] tracking-wide">وثيقة الهوية</th>
                      <th className="py-3.5 px-4 text-[#cca43b] font-extrabold text-[11px] tracking-wide">رقم وثيقة الهوية</th>
                      <th className="py-3.5 px-4 text-emerald-400 font-extrabold text-[11px] tracking-wide">تاريخ الدخول والوقت</th>
                      <th className="py-3.5 px-4 w-28 text-center text-amber-400 font-extrabold text-[11px] tracking-wide">رقم الغرفة</th>
                      <th className="py-3.5 px-4 text-slate-200 font-extrabold text-[11px] text-center w-36 tracking-wide">خيارات التدقيق</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 dark:divide-slate-800">
                    {currentPoliceGuests.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-slate-400 dark:text-slate-550 font-bold">
                          لا يوجد نزلاء مقيمون حالياً في المرقد.
                        </td>
                      </tr>
                    ) : (
                      currentPoliceGuests.map((guest, index) => (
                        <tr key={`${guest.id || index}-${index}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/10 transition-colors odd:bg-white dark:odd:bg-[#111827]/10 even:bg-slate-50/10 dark:even:bg-[#111827]/5">
                          <td className="py-4 px-4 text-center font-bold text-slate-500 border-b border-slate-100 dark:border-slate-800/40">{index + 1}</td>
                          <td className="py-4 px-4 font-black text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800/40 text-[13px]">{guest.firstNameAr}</td>
                          <td className="py-4 px-4 font-black text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800/40 text-[13px]">{guest.lastNameAr}</td>
                          <td className="py-4 px-4 font-bold text-slate-900 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800/40">{guest.idType}</td>
                          <td className="py-4 px-4 font-mono text-indigo-700 dark:text-indigo-300 font-black tracking-wide border-b border-slate-100 dark:border-slate-800/40 text-[11px]">{guest.idNumber}</td>
                          <td className="py-4 px-4 font-mono font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800/40">
                            <div>{formatDateDMY(guest.checkInDate)}</div>
                            {(guest.checkInTime || guest.timestamp) && (
                              <div className="text-[10px] text-slate-400 font-extrabold mt-0.5 flex items-center justify-start gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>{guest.checkInTime || new Date(Number(guest.timestamp)).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-4 text-center border-b border-slate-100 dark:border-slate-800/40">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <div className="flex items-center gap-1.5 justify-center">
                                {(() => {
                                  const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                                  if (count > 1) {
                                    return (
                                      <span 
                                        className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-blue-400 inline-block shadow-sm animate-pulse shrink-0" 
                                        title="إقامة مشتركة (يوجد أكثر من نزيل في الغرفة)"
                                      />
                                    );
                                  } else {
                                    return (
                                      <span 
                                        className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-400 inline-block shadow-sm shrink-0" 
                                        title="غرفة فردية أو متاحة لباقي الأسرة"
                                      />
                                    );
                                  }
                                })()}
                                <span className="inline-block bg-[#024d38] text-white font-mono font-black px-2.5 py-0.5 rounded text-xs min-w-8 shadow-sm">
                                  {guest.roomNumber}
                                </span>
                              </div>
                              {(() => {
                                const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                                const statusValue = getEffectiveRoomStatus(guest.roomNumber, count, roomStatuses);
                                const conf = STATUS_CONFIGS[statusValue];
                                const Icon = conf.icon;
                                return (
                                  <span 
                                    title={`حالة الغرفة اليدوية: ${conf.label}`}
                                    className={`inline-flex items-center gap-1 text-[8px] font-bold px-1 py-0.5 rounded border ${conf.bg} ${conf.text} ${conf.border}`}
                                  >
                                    <Icon className="w-2.5 h-2.5 shrink-0" />
                                    <span>{conf.label}</span>
                                  </span>
                                );
                              })()}
                              <span className="block text-[9px] text-amber-600 dark:text-amber-400 font-extrabold">
                                {guest.roomClassification || 'النزيل الأول'}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-center border-b border-slate-100 dark:border-slate-800/40 whitespace-nowrap space-x-1.5 space-x-reverse">
                            {!hotelSettings?.hidePrintFormDirectly && (
                              <button
                                onClick={() => {
                                  onPrintGuest(guest);
                                }}
                                className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:text-white hover:bg-[#0B3C5D] border border-slate-200 dark:border-slate-800 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                                title="طباعة استمارة النزيل"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => setSelectedGuestForModal(guest)}
                              className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:text-white hover:bg-[#10b981] border border-slate-200 dark:border-slate-800 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                              title="عرض كافة التفاصيل للنزيلة"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {role === 'receptionist' && (
                              confirmDeleteId === guest.id ? (
                                <span className="inline-flex gap-1 animate-in zoom-in-95 duration-200 relative z-30 align-middle">
                                  <button 
                                    onClick={() => { onDeleteGuest(guest.id); setConfirmDeleteId(null); }}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[9px] font-black leading-none"
                                    title="تأكيد الحذف الأبدي لهفوة"
                                  >
                                    تأكيد
                                  </button>
                                  <button 
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 bg-slate-350 text-slate-800 rounded text-[9px] font-black leading-none"
                                    title="إلغاء الإجراء"
                                  >
                                    إلغاء
                                  </button>
                                </span>
                              ) : (
                                <button 
                                  onClick={() => setConfirmDeleteId(guest.id)}
                                  className="p-1.5 text-rose-600 dark:text-rose-400 hover:text-white hover:bg-rose-600 border border-slate-200 dark:border-slate-800 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                                  title="حذف النزيل نهائياً في حالة وجود خطأ"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </TableScrollContainer>

              {/* Table 1 Police: Current Residents (Vertical Mobile Cards with Huge Comfortable buttons) */}
              <div className={`${mobileViewType === 'cards' ? 'block md:hidden' : 'hidden'} space-y-4`}>
                {currentPoliceGuests.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 font-bold bg-white/30 dark:bg-[#111827]/30 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 select-none">
                    لا يوجد نزلاء مقيمون حالياً في المرقد لكشف الشرطة.
                  </div>
                ) : (
                  currentPoliceGuests.map((guest, index) => (
                    <div key={`${guest.id || index}-mob-police-curr`} className="bg-white dark:bg-[#111827] border border-slate-205 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3 relative overflow-hidden select-none">
                      <div className="flex justify-between items-center text-xs font-mono">
                        <span className="font-bold text-slate-400">#{index + 1}</span>
                        
                        <div className="flex items-center gap-1.5">
                          <span className="inline-block bg-[#024d38] text-white font-mono font-black px-2.5 py-0.5 rounded text-xs select-none">
                            غرفة {guest.roomNumber}
                          </span>
                          {(() => {
                            const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                            const statusValue = getEffectiveRoomStatus(guest.roomNumber, count, roomStatuses);
                            const conf = STATUS_CONFIGS[statusValue];
                            return (
                              <span className="inline-flex items-center text-[8px] font-bold px-1.5 py-0.5 rounded border border-emerald-500/20 bg-emerald-500/10 text-emerald-400 select-none">
                                {conf.label}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                      
                      <div>
                        <h4 className="text-sm font-black text-slate-905 dark:text-white">{guest.firstNameAr} {guest.lastNameAr}</h4>
                        <span className="block text-[10px] text-indigo-700 dark:text-indigo-300 font-bold font-mono mt-1 select-all">
                          {guest.idType}: {guest.idNumber}
                        </span>
                        <p className="text-[10px] text-slate-500 font-bold mt-1">تاريخ الدخول: {formatDateDMY(guest.checkInDate)}</p>
                      </div>

                      {/* Unified responsive HUGE comfy action buttons for police view */}
                      <div className="flex gap-2 pt-2 border-t border-slate-150 dark:border-slate-800">
                        {/* Print */}
                        {!hotelSettings?.hidePrintFormDirectly && (
                          <button 
                            onClick={() => onPrintGuest(guest)}
                            className="flex-1 py-3 px-2 text-xs bg-indigo-50 hover:bg-indigo-600 hover:text-white border border-indigo-150 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-900 rounded-xl font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-95 animate-none"
                          >
                            <Printer className="w-4 h-4 shrink-0" />
                            <span className="text-[9px] font-black leading-none mt-1">طباعة</span>
                          </button>
                        )}
                        
                        {/* Eye details */}
                        <button 
                          onClick={() => setSelectedGuestForModal(guest)}
                          className="flex-1 py-3 px-2 text-xs bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-emerald-150 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900 rounded-xl font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-95 animate-none"
                        >
                          <Eye className="w-4 h-4 shrink-0" />
                          <span className="text-[9px] font-black leading-none mt-1">عرض</span>
                        </button>

                        {/* Delete receptionist override */}
                        {role === 'receptionist' && (
                          confirmDeleteId === guest.id ? (
                            <button 
                              onClick={() => { onDeleteGuest(guest.id); setConfirmDeleteId(null); }}
                              className="col-span-1 py-3 px-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl flex flex-col items-center justify-center font-black border border-rose-700 cursor-pointer text-[9px] animate-pulse"
                            >
                              تأكيد حذف
                            </button>
                          ) : (
                            <button 
                              onClick={() => setConfirmDeleteId(guest.id)}
                              className="py-3 px-3 text-rose-600 bg-rose-50 hover:bg-rose-600 hover:text-white border border-rose-100 rounded-xl flex items-center justify-center cursor-pointer transition-colors active:scale-95 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>

            {/* Section 2: النزلاء السابقون المغادرون */}
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-slate-500/5 dark:bg-slate-950/20 border border-slate-300 dark:border-slate-800 p-4 rounded-2xl gap-3 shadow-sm">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-slate-500/10 dark:bg-slate-500/20 flex items-center justify-center border border-slate-300 dark:border-slate-850">
                    <Users className="w-4 h-4 text-slate-700 dark:text-slate-400" />
                  </div>
                  <div>
                    <h3 className="text-[13px] sm:text-[14px] font-black text-slate-900 dark:text-slate-200 tracking-wide font-sans">
                      أرشيف النزلاء السابقين (المغادرين)
                    </h3>
                  </div>
                </div>
                <span className="text-[10px] bg-slate-100 dark:bg-slate-900 text-slate-850 dark:text-slate-400 border border-slate-300 dark:border-slate-800 font-black px-3 py-1.5 rounded-xl shadow-xs">
                  {pastPoliceGuests.length} نزيل مغادر
                </span>
              </div>
              
              {mobileViewType === 'table' && (
                <div className="block md:hidden text-center py-1.5 bg-slate-500/10 border border-slate-500/25 text-slate-600 dark:text-slate-400 text-[9px] font-black rounded-lg mb-2 animate-pulse select-none">
                  اسحب لليمين أو اليسار لعرض كامل بيانات كشف المغادرين
                </div>
              )}
              <TableScrollContainer className={`${mobileViewType === 'table' ? 'block' : 'hidden md:block'} rounded-xl border border-slate-350 dark:border-slate-800 bg-white dark:bg-[#111827]/50 shadow-md pb-1`}>
                <table className="w-full text-right border-collapse text-xs min-w-[800px] md:min-w-0">
                  <thead className="bg-[#0f172a] text-white border-b-2 border-amber-500/35 font-bold">
                    <tr>
                      <th className="py-3.5 px-4 w-12 text-center text-amber-400 font-extrabold text-[11px] tracking-wide">#</th>
                      <th className="py-3.5 px-4 text-slate-100 font-extrabold text-[11px] tracking-wide">الاسم الأول</th>
                      <th className="py-3.5 px-4 text-slate-100 font-extrabold text-[11px] tracking-wide">اللقب العائلي</th>
                      <th className="py-3.5 px-4 text-indigo-300 font-extrabold text-[11px] tracking-wide">وثيقة الهوية</th>
                      <th className="py-3.5 px-4 text-[#cca43b] font-extrabold text-[11px] tracking-wide">رقم وثيقة الهوية</th>
                      <th className="py-3.5 px-4 text-emerald-400 font-extrabold text-[11px] tracking-wide">تاريخ الدخول والوقت</th>
                      <th className="py-3.5 px-4 text-rose-400 font-extrabold text-[11px] tracking-wide">تاريخ المغادرة والوقت</th>
                      <th className="py-3.5 px-4 w-28 text-center text-amber-400 font-extrabold text-[11px] tracking-wide">رقم الغرفة</th>
                      <th className="py-3.5 px-4 text-slate-200 font-extrabold text-[11px] text-center w-36 tracking-wide">خيارات التدقيق</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-150 dark:divide-slate-800">
                    {pastPoliceGuests.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-8 text-center text-slate-400 dark:text-slate-550 font-bold">
                          لا يوجد نزلاء غادروا المرقد مسبقاً بعد.
                        </td>
                      </tr>
                    ) : (
                      pastPoliceGuests.map((guest, index) => (
                        <tr key={`${guest.id || index}-${index}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/10 transition-colors odd:bg-white dark:odd:bg-[#111827]/10 even:bg-slate-50/10 dark:even:bg-[#111827]/5">
                          <td className="py-4 px-4 text-center font-bold text-slate-500 border-b border-slate-100 dark:border-slate-800/40">{index + 1}</td>
                          <td className="py-4 px-4 font-black text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800/40 text-[13px]">{guest.firstNameAr}</td>
                          <td className="py-4 px-4 font-black text-slate-900 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800/40 text-[13px]">{guest.lastNameAr}</td>
                          <td className="py-4 px-4 font-bold text-slate-900 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800/40">{guest.idType}</td>
                          <td className="py-4 px-4 font-mono text-indigo-700 dark:text-indigo-300 font-black tracking-wide border-b border-slate-100 dark:border-slate-800/40 text-[11px]">{guest.idNumber}</td>
                          <td className="py-4 px-4 font-mono font-bold text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800/40">
                            <div>{formatDateDMY(guest.checkInDate)}</div>
                            {(guest.checkInTime || guest.timestamp) && (
                              <div className="text-[10px] text-slate-400 font-extrabold mt-0.5 flex items-center justify-start gap-1">
                                <Clock className="w-3.5 h-3.5 text-slate-400" />
                                <span>{guest.checkInTime || new Date(Number(guest.timestamp)).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })}</span>
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-4 font-mono font-bold text-[#cca43b] text-[11px] border-b border-slate-100 dark:border-slate-800/40">{formatDateDMY(guest.checkOutDate)}</td>
                          <td className="py-4 px-4 text-center border-b border-slate-100 dark:border-slate-800/40">
                            <div className="flex flex-col items-center justify-center gap-1">
                              <div className="flex items-center gap-1.5 justify-center">
                                {(() => {
                                  const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                                  if (count > 1) {
                                    return (
                                      <span 
                                        className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-blue-400 inline-block shadow-sm animate-pulse shrink-0" 
                                        title="إقامة مشتركة (يوجد أكثر من نزيل في الغرفة)"
                                      />
                                    );
                                  } else {
                                    return (
                                      <span 
                                        className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-400 inline-block shadow-sm shrink-0" 
                                        title="غرفة فردية أو متاحة لباقي الأسرة"
                                      />
                                    );
                                  }
                                })()}
                                <span className="inline-block bg-[#0B3C5D] text-white font-mono font-black px-2.5 py-0.5 rounded text-xs min-w-8 shadow-sm">
                                  {guest.roomNumber}
                                </span>
                              </div>
                              {(() => {
                                const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                                const statusValue = getEffectiveRoomStatus(guest.roomNumber, count, roomStatuses);
                                const conf = STATUS_CONFIGS[statusValue];
                                const Icon = conf.icon;
                                return (
                                  <span 
                                    title={`حالة الغرفة اليدوية: ${conf.label}`}
                                    className={`inline-flex items-center gap-1 text-[8px] font-bold px-1 py-0.5 rounded border ${conf.bg} ${conf.text} ${conf.border}`}
                                  >
                                    <Icon className="w-2.5 h-2.5 shrink-0" />
                                    <span>{conf.label}</span>
                                  </span>
                                );
                              })()}
                              <span className="block text-[9px] text-slate-500 font-extrabold">
                                {guest.roomClassification || 'النزيل الأول'}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-4 text-center border-b border-slate-100 dark:border-slate-800/40 whitespace-nowrap space-x-1.5 space-x-reverse">
                            {!hotelSettings?.hidePrintFormDirectly && (
                              <button
                                onClick={() => {
                                  onPrintGuest(guest);
                                }}
                                className="p-1.5 text-indigo-600 dark:text-indigo-400 hover:text-white hover:bg-[#0B3C5D] border border-slate-200 dark:border-slate-800 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                                title="طباعة استمارة النزيل"
                              >
                                <Printer className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => setSelectedGuestForModal(guest)}
                              className="p-1.5 text-emerald-600 dark:text-emerald-400 hover:text-white hover:bg-[#10b981] border border-slate-200 dark:border-slate-800 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                              title="عرض كافة التفاصيل للنزيلة"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            {role === 'receptionist' && (
                              confirmDeleteId === guest.id ? (
                                <span className="inline-flex gap-1 animate-in zoom-in-95 duration-200 relative z-30 align-middle">
                                  <button 
                                    onClick={() => { onDeleteGuest(guest.id); setConfirmDeleteId(null); }}
                                    className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded text-[9px] font-black leading-none"
                                    title="تأكيد الحذف النهائي"
                                  >
                                    تأكيد
                                  </button>
                                  <button 
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 bg-slate-350 text-slate-800 rounded text-[9px] font-black leading-none"
                                    title="إلغاء الحذف"
                                  >
                                    إلغاء
                                  </button>
                                </span>
                              ) : (
                                <button 
                                  onClick={() => setConfirmDeleteId(guest.id)}
                                  className="p-1.5 text-rose-600 dark:text-rose-450 hover:text-white hover:bg-rose-600 border border-slate-200 dark:border-slate-800 rounded-xl inline-flex transition-colors cursor-pointer align-middle"
                                  title="حذف النزيل نهائياً في حالة وجود خطأ"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </TableScrollContainer>

              {/* Table 2 Police: Past Residents (Vertical Mobile Cards with Huge Comfortable buttons) */}
              <div className={`${mobileViewType === 'cards' ? 'block md:hidden' : 'hidden'} space-y-4`}>
                {pastPoliceGuests.length === 0 ? (
                  <div className="py-8 text-center text-slate-400 font-bold bg-white/30 dark:bg-slate-950/20 rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 select-none">
                    لا يوجد نزلاء مسجلين غادروا المرقد مسبقاً.
                  </div>
                ) : (
                  pastPoliceGuests.map((guest, index) => (
                    <div key={`${guest.id || index}-mob-police-past`} className="bg-white dark:bg-[#111827] border border-slate-205 dark:border-slate-800 rounded-2xl p-4 shadow-sm space-y-3 relative overflow-hidden select-none">
                      <div className="flex justify-between items-center text-xs font-mono">
                        <span className="font-bold text-slate-400">#{index + 1}</span>
                        
                        <div className="flex items-center gap-1.5">
                          <span className="inline-block bg-[#0B3C5D] text-white font-mono font-black px-2.5 py-0.5 rounded text-xs select-none">
                            غرفة {guest.roomNumber}
                          </span>
                          {(() => {
                            const count = activeGuestsCountByRoom[guest.roomNumber] || 0;
                            const statusValue = getEffectiveRoomStatus(guest.roomNumber, count, roomStatuses);
                            const conf = STATUS_CONFIGS[statusValue];
                            return (
                              <span className="inline-flex items-center text-[8px] font-bold px-1.5 py-0.5 rounded border border-slate-500/20 bg-slate-500/10 text-slate-400 select-none">
                                {conf.label}
                              </span>
                            );
                          })()}
                        </div>
                      </div>
                      
                      <div>
                        <h4 className="text-sm font-black text-slate-905 dark:text-white">{guest.firstNameAr} {guest.lastNameAr}</h4>
                        <span className="block text-[10px] text-indigo-700 dark:text-indigo-300 font-bold font-mono mt-1 select-all">
                          {guest.idType}: {guest.idNumber}
                        </span>
                        <p className="text-[10px] text-slate-500 font-bold mt-1.5">الحظر الزمنية: {formatDateDMY(guest.checkInDate)} ← <span className="text-[#cca43b] font-bold">{formatDateDMY(guest.checkOutDate)}</span></p>
                      </div>

                      {/* Actions */}
                      <div className="flex gap-2 pt-2 border-t border-slate-150 dark:border-slate-800">
                        {/* Print */}
                        {!hotelSettings?.hidePrintFormDirectly && (
                          <button 
                            onClick={() => onPrintGuest(guest)}
                            className="flex-1 py-3 px-2 text-xs bg-indigo-50 hover:bg-indigo-600 hover:text-white border border-indigo-150 dark:bg-indigo-950/20 dark:text-indigo-400 dark:border-indigo-900 rounded-xl font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-95 animate-none"
                          >
                            <Printer className="w-4 h-4 shrink-0" />
                            <span className="text-[9px] font-black leading-none mt-1">طباعة</span>
                          </button>
                        )}
                        
                        {/* Eye details */}
                        <button 
                          onClick={() => setSelectedGuestForModal(guest)}
                          className="flex-1 py-3 px-2 text-xs bg-emerald-50 hover:bg-emerald-600 hover:text-white border border-[#4be0a3] dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-900 rounded-xl font-bold flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors active:scale-95 animate-none"
                        >
                          <Eye className="w-4 h-4 shrink-0" />
                          <span className="text-[9px] font-black leading-none mt-1">عرض</span>
                        </button>

                        {/* Delete receptionist override */}
                        {role === 'receptionist' && (
                          confirmDeleteId === guest.id ? (
                            <button 
                              onClick={() => { onDeleteGuest(guest.id); setConfirmDeleteId(null); }}
                              className="col-span-1 py-3 px-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl flex flex-col items-center justify-center font-black border border-rose-700 cursor-pointer text-[9px] animate-pulse"
                            >
                              تأكيد حذف
                            </button>
                          ) : (
                            <button 
                              onClick={() => setConfirmDeleteId(guest.id)}
                              className="py-3 px-3 text-rose-600 bg-rose-50 hover:bg-rose-600 hover:text-white border border-rose-100 rounded-xl flex items-center justify-center cursor-pointer transition-colors active:scale-95 shrink-0"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

          </div>
        )}

      </div>

      {/* Detail Showcase Modal for Receptionist */}
      {selectedGuestForModal && (
        <div className="fixed inset-0 bg-slate-950/85 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-lg border border-slate-200 dark:border-slate-800 w-full max-w-2xl rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between" dir="rtl">
            
            {/* Modal Header */}
            <div className="zellige-panel-header text-white p-5 flex justify-between items-center">
              <div className="flex items-center gap-2.5">
                <div className="bg-slate-950/40 p-2.5 rounded-xl border border-[#cca43b]/40 shadow-sm">
                  <BookOpen className="w-5 h-5 text-amber-400 animate-pulse" />
                </div>
                <div>
                  <h3 className="text-sm font-black">الاطلاع التفصيلي على بطاقة النزيل</h3>
                </div>
              </div>
              <button 
                onClick={() => setSelectedGuestForModal(null)}
                className="p-2 text-slate-200 hover:text-white hover:bg-slate-800 rounded-xl transition-colors border border-white/10 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                title="إغلاق التقرير"
              >
                <X className="w-3.5 h-3.5" />
                <span>إغلاق</span>
              </button>
            </div>
 
            {/* Modal Body */}
            <div className="p-6 md:p-8 space-y-6 max-h-[70vh] overflow-y-auto bg-transparent">
              
               {/* Badge for Current/Past Stay */}
              <div className={`p-4 rounded-2xl text-xs font-bold flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                (selectedGuestForModal.checkOutDate && selectedGuestForModal.checkoutConfirmed) 
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700' 
                  : 'bg-emerald-50 dark:bg-emerald-950/45 text-emerald-950 dark:text-emerald-100 border border-emerald-250 dark:border-emerald-900'
              }`}>
                <span className="flex items-center gap-2">
                  <CheckCircle2 className={`w-4 h-4 ${(selectedGuestForModal.checkOutDate && selectedGuestForModal.checkoutConfirmed) ? 'text-slate-500' : 'text-emerald-600 dark:text-emerald-400'}`} />
                  <span>{(selectedGuestForModal.checkOutDate && selectedGuestForModal.checkoutConfirmed) ? `النزيل غادر المرقد بتاريخ: ${formatDateDMY(selectedGuestForModal.checkOutDate)}` : 'النزيل مقيم حالياً بالمرقد ولم يتم تسجيل خروجه بعد.'}</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="bg-[#cca43b] text-slate-950 border border-[#cca43b] font-black px-3 py-1.5 rounded-xl text-center text-xs">
                    {selectedGuestForModal.roomClassification || 'النزيل الأول'}
                  </span>
                  <span className="bg-[#0B3C5D] hover:bg-[#0a2540] border border-[#cca43b]/45 text-white font-mono font-black px-3 py-1.5 rounded-xl text-center text-xs min-w-10">
                    غرفة رقم {selectedGuestForModal.roomNumber}
                  </span>
                </div>
              </div>

              {/* Data Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* 1. Name Arabic */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">الاسم واللقب باللغة العربية</span>
                  <span className="text-sm font-black text-slate-950 dark:text-white">{selectedGuestForModal.firstNameAr} {selectedGuestForModal.lastNameAr}</span>
                </div>

                {/* 2. Name Latin */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">الاسم واللقب باللغة اللاتينية</span>
                  <span className="text-sm font-extrabold text-slate-950 dark:text-white font-sans uppercase tracking-wide">{selectedGuestForModal.firstNameEn} {selectedGuestForModal.lastNameEn}</span>
                </div>

                {/* 3. ID Document */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">وثيقة الهوية المقدمة</span>
                  <span className="text-xs font-black text-indigo-950 dark:text-indigo-300 block">{selectedGuestForModal.idType}</span>
                  <span className="text-xs font-mono font-black text-indigo-700 dark:text-indigo-400 block mt-1">{selectedGuestForModal.idNumber}</span>
                </div>

                {/* 4. DOB and POB */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">تاريخ ومكان الميلاد</span>
                  <span className="text-xs font-bold text-slate-950 dark:text-white block">ولد في: <span className="font-mono">{selectedGuestForModal.dob}</span></span>
                  <span className="text-[11px] text-slate-400 dark:text-slate-300 font-bold block mt-1">المكان: {selectedGuestForModal.pob}</span>
                </div>

                {/* 5. Parental info */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 md:col-span-2">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">معلومات ونسب الوالدين</span>
                  <div className="grid grid-cols-2 gap-2 mt-1">
                    <div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">اسم الأب:</span>
                      <span className="text-xs font-black block text-slate-950 dark:text-white">{selectedGuestForModal.fatherName || 'لم يسجل'}</span>
                    </div>
                    <div>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold">الاسم الكامل للأم:</span>
                      <span className="text-xs font-black block text-slate-950 dark:text-white">{selectedGuestForModal.motherFullName || 'لم يسجل'}</span>
                    </div>
                  </div>
                </div>

                {/* 6. Stay detail and Nationality */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">الجنسية</span>
                  <span className="inline-block text-xs font-black text-indigo-950 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 rounded-lg border border-indigo-150 dark:border-indigo-900 font-bold">{selectedGuestForModal.nationality || 'جزائرية'}</span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">تاريخ الدخول الفعلي</span>
                  <span className="text-xs font-mono font-black text-slate-900 dark:text-white">{formatDateDMY(selectedGuestForModal.checkInDate)}</span>
                </div>

                {/* 7. Notes */}
                <div className="bg-slate-50 dark:bg-slate-900/40 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-800 md:col-span-2">
                  <span className="text-[10px] text-slate-400 dark:text-slate-300 font-black block mb-1">ملاحظات إضافية مسجلة</span>
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-200 mt-1 leading-relaxed whitespace-pre-line">
                    {selectedGuestForModal.notes || 'لا توجد ملاحظات استثنائية مسجلة لهذا النزيل.'}
                  </p>
                </div>

              </div>

            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 dark:bg-[#1a2236] p-5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                {!hotelSettings?.hidePrintFormDirectly && (
                  <button
                    type="button"
                    onClick={() => {
                      onPrintGuest(selectedGuestForModal);
                      setSelectedGuestForModal(null);
                    }}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-black px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>طباعة استمارة النزيل</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleOpenGuestReceipt(selectedGuestForModal);
                    setSelectedGuestForModal(null);
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-black px-4 py-2.5 rounded-xl text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
                >
                  <Receipt className="w-3.5 h-3.5" />
                  <span>طباعة وصل استلام النزيل</span>
                </button>
              </div>
              
              <button
                type="button"
                onClick={() => setSelectedGuestForModal(null)}
                className="bg-slate-250 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-755 text-slate-800 dark:text-white font-extrabold px-5 py-2.5 rounded-xl text-xs transition-style cursor-pointer"
              >
                إغلاق النافذة
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 8. ROOM TRANSFER MODAL (نقل النزيل لغرفة أخرى مع تحديد تصنيفه الجديد) */}
      {transferringGuest && (
        <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-md z-[100] flex items-center justify-center p-4 animate-in fade-in duration-300" dir="rtl">
          <div className="bg-white/80 dark:bg-[#0c101a]/85 backdrop-blur-lg border-2 border-[#cca43b]/40 rounded-[2.5rem] w-full max-w-lg shadow-4xl overflow-hidden animate-in zoom-in-95 duration-200 relative">
            
            {/* Header: Moroccan Arch style gradient */}
            <div className="bg-gradient-to-r from-[#0b3c5d] via-[#024d38] to-[#0b3c5d] p-6 border-b-4 border-[#cca43b] text-white relative col-span-2">
              <div className="absolute right-0 top-0 w-32 h-32 bg-white/5 rounded-full blur-xl"></div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="bg-white/10 p-2.5 rounded-xl border border-white/20">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="m16 3 4 4-4 4M20 7H9M8 21l-4-4 4-4M4 17h11"/>
                    </svg>
                  </div>
                  <div>
                    <h3 className="text-sm md:text-base font-black text-white text-prominent-shadow">تحديث وتحويل غرفة النزيل</h3>
                  </div>
                </div>
                <button
                  onClick={() => setTransferringGuest(null)}
                  className="bg-white/10 hover:bg-white/20 text-white p-2 rounded-full transition-all duration-200 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Core Form Data */}
            <div className="p-6 md:p-8 space-y-6">
              
              {/* Info Block */}
              <div className="bg-amber-500/5 dark:bg-amber-500/10 border border-amber-500/20 p-4 rounded-2xl flex items-start gap-3">
                <Info className="w-5 h-5 text-[#cca43b] shrink-0 mt-0.5" />
                <div className="text-xs font-bold leading-relaxed">
                  <div className="text-[#cca43b] font-black mb-1">البيانات الحالية للنزيل:</div>
                  <div className="text-slate-800 dark:text-slate-200">
                    الاسم: <span className="font-black">{transferringGuest.firstNameAr} {transferringGuest.lastNameAr}</span>
                  </div>
                  <div className="text-slate-500 dark:text-slate-400 mt-1 font-mono">
                    الغرفة الحالية: {transferringGuest.roomNumber} ({transferringGuest.roomClassification || 'فردية'})
                  </div>
                </div>
              </div>

              {/* Input: Room Number */}
              <div className="space-y-1.5">
                <label className="text-slate-800 dark:text-slate-200 font-black text-xs px-1 flex items-center gap-1.5">
                  <Bed className="w-4 h-4 text-[#cca43b]" />
                  <span>رقم الغرفة الجديدة المطلوبة *</span>
                </label>
                <select 
                  value={newRoomNumber}
                  onChange={(e) => setNewRoomNumber(e.target.value)}
                  className="w-full px-4 py-3 border border-slate-250 dark:border-slate-800 rounded-xl font-black text-xs bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  required
                >
                  <option value="" disabled className="text-slate-400">اختر الغرفة...</option>
                  {HOTEL_ROOMS_DYNAMIC.map((room) => {
                    const roomOccupants = guests.filter(g => 
                      g.roomNumber === room.id && 
                      !(g.checkOutDate && g.checkoutConfirmed) &&
                      (!transferringGuest || g.id !== transferringGuest.id)
                    );
                    const count = roomOccupants.length;
                    const status = roomStatuses[room.id] || (count > 0 ? 'occupied' : 'available');

                    let prefix = '';
                    let desc = 'جاهزة وشاغرة';
                    if (status === 'out_of_order') {
                      prefix = '';
                      desc = 'معطلة / صيانة';
                    } else if (status === 'dirty') {
                      prefix = '';
                      desc = 'غير نظيفة / تحتاج تنظيف';
                    } else if (status === 'reserved') {
                      prefix = '';
                      desc = 'محجوزة مسبقاً';
                    } else if (count > 1) {
                      prefix = '';
                      desc = `إقامة مشتركة (${count} نزلاء)`;
                    } else if (count === 1) {
                      prefix = '';
                      desc = 'إقامة فردية (نزيل واحد)';
                    }

                    return (
                      <option key={room.id} value={room.id} className="text-slate-900 dark:text-white">
                        غرفة {room.id} ({room.type}) - {desc}
                      </option>
                    );
                  })}
                </select>
                
                {/* Visual fast choices */}
                <div className="flex flex-wrap gap-1.5 mt-1.5 max-h-36 overflow-y-auto p-2 border border-slate-200 dark:border-slate-800 rounded-xl bg-slate-50/50 dark:bg-slate-900/20">
                  {HOTEL_ROOMS_DYNAMIC.map((room) => {
                    const roomOccupants = guests.filter(g => 
                      g.roomNumber === room.id && 
                      !(g.checkOutDate && g.checkoutConfirmed) &&
                      (!transferringGuest || g.id !== transferringGuest.id)
                    );
                    const count = roomOccupants.length;
                    const status = roomStatuses[room.id] || (count > 0 ? 'occupied' : 'available');

                    let prefix = '';
                    if (status === 'out_of_order') {
                      prefix = '';
                    } else if (status === 'dirty') {
                      prefix = '';
                    } else if (status === 'reserved') {
                      prefix = '';
                    } else if (count > 1) {
                      prefix = '';
                    } else if (count === 1) {
                      prefix = '';
                    }
                    
                    let countColor = 'border-slate-200 text-slate-600 dark:border-slate-850 dark:text-slate-300';
                    if (count === 0) {
                      countColor = 'border-emerald-200/50 bg-emerald-500/5 text-emerald-700 dark:border-emerald-500/10 dark:text-emerald-400 dark:bg-emerald-500/5 hover:bg-emerald-500/10';
                    } else if (count >= 4) {
                      countColor = 'border-rose-200/50 bg-rose-500/5 text-rose-700 dark:border-rose-500/10 dark:text-rose-400 dark:bg-rose-500/5 opacity-55 cursor-not-allowed';
                    } else {
                      countColor = 'border-indigo-200/50 bg-indigo-500/5 text-indigo-700 dark:border-indigo-500/10 dark:text-indigo-400 dark:bg-indigo-500/5 hover:bg-indigo-500/10';
                    }

                    if (newRoomNumber === room.id) {
                      countColor = 'bg-[#0b3c5d] text-white border-[#0b3c5d] dark:bg-[#cca43b] dark:text-slate-950 dark:border-[#cca43b] font-black scale-[1.03] shadow-md';
                    }

                    return (
                      <button
                        key={room.id}
                        type="button"
                        onClick={() => setNewRoomNumber(room.id)}
                        disabled={count >= 4}
                        title={count >= 4 ? "الغرفة ممتلئة بالكامل ولا يمكن نقل المزيد إليها" : `الغرفة بها ${count} نزلاء حالياً`}
                        className={`px-3 py-1.5 rounded-xl text-[10px] font-black transition-all border flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed ${countColor}`}
                      >
                        <span>{prefix} غرفة {room.id}</span>
                        <span className={`text-[9px] px-1.5 py-0.2 rounded-md font-bold shrink-0 ${
                          newRoomNumber === room.id
                            ? 'bg-white/30 text-white' 
                            : 'bg-slate-200/60 dark:bg-slate-850 text-slate-650 dark:text-slate-400'
                        }`}>
                          {count}/4
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selector: New Room Classification */}
              <div className="space-y-1.5">
                <label className="text-slate-850 dark:text-slate-250 font-black text-xs px-1 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#cca43b]" />
                  <span>تصنيف النزيل وفقاً للسرير المشغول في الغرفة *</span>
                </label>
                <div className="relative">
                  <select
                    value={newClassification}
                    onChange={(e) => setNewClassification(e.target.value)}
                    className="w-full px-4 py-3 border border-slate-250 dark:border-slate-800 rounded-xl font-bold text-xs"
                  >
                    <option value="النزيل الأول">النزيل الأول</option>
                    <option value="النزيل الثاني">النزيل الثاني</option>
                    <option value="النزيل الثالث">النزيل الثالث</option>
                    <option value="النزيل الرابع">النزيل الرابع</option>
                    <option value="النزيل الخامس">النزيل الخامس</option>
                    <option value="النزيل السادس">النزيل السادس</option>
                    <option value="النزيل السابع">النزيل السابع</option>
                    <option value="النزيل الثامن">النزيل الثامن</option>
                  </select>
                </div>

              </div>

            </div>

            {/* Modal Footer actions */}
            <div className="bg-slate-50 dark:bg-[#1a2236] p-6 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setTransferringGuest(null)}
                className="px-5 py-2.5 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-white rounded-xl text-xs font-extrabold transition-all cursor-pointer"
              >
                إلغاء الأمر
              </button>
              <button
                type="button"
                onClick={handleConfirmTransfer}
                disabled={!newRoomNumber.trim()}
                className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-green-600 hover:from-emerald-700 hover:to-green-700 text-white rounded-xl text-xs font-black shadow-md border border-emerald-500/30 flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                <span>تأكيد عملية كرت التحويل ✓</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* RECEIPT PRINTING MODAL */}
      {printingReceiptData && (
        <PrintableReceipt
          hotelSettings={hotelSettings}
          onClose={() => setPrintingReceiptData(null)}
          receiptData={printingReceiptData}
        />
      )}
    </div>
  );
}
