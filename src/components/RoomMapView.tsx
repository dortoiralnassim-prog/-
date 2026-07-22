import React, { useState, useMemo, useEffect } from 'react';
import { Guest, RoomStatusValue, ShowerUnit, ShowerStatusValue, FinanceTransaction } from '../types';
import PrintableReceipt, { ReceiptVoucherData } from './PrintableReceipt';
import { calculateNights, calculateGuestTotalCost, addDaysToDateString, getDaysDiff, getRequiredPaidNights, calculatePeriodCheckout, getFilledPeriods, getGuestActivePeriods, getStartingPeriod, getSequentialLength, getNextSequentialNForIncrement, getNextSequentialNForDecrement, getCountsForSequentialLength, getAdjustedCheckInDate, getLocalDateString, loadShowerUnits, saveShowerUnits } from '../utils';
import { 
  Sparkles, 
  Edit, 
  LayoutTemplate, 
  UserPlus, 
  MessageSquareText, 
  Users, 
  Bed, 
  CheckCircle2, 
  AlertCircle,
  HelpCircle,
  TrendingUp,
  FileCheck2,
  CalendarCheck2,
  Clock,
  X,
  Check,
  Eye,
  EyeOff,
  Bath,
  Droplets,
  ShowerHead,
  Timer,
  Play,
  Wrench,
  CheckSquare,
  Plus,
  Trash2,
  DollarSign,
  User as UserIcon,
  Filter,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { STATUS_CONFIGS, getEffectiveRoomStatus, HOTEL_ROOMS, getHotelRooms } from './GuestForm';
import ParliamentRoomsView from './ParliamentRoomsView';
import { saveToIndexedDB } from '../localDb';
import InlineCalendarDatePicker from './InlineCalendarDatePicker';

interface RoomMapViewProps {
  guests: Guest[];
  roomStatuses: Record<string, RoomStatusValue>;
  onUpdateRoomStatus: (roomId: string, status: RoomStatusValue) => void;
  onNavigateToForm: () => void;
  onSelectRoomGlobal: (roomId: string | null) => void;
  role: 'receptionist' | 'police';
  hotelSettings?: any;
  onUpdateGuest?: (guestId: string, fieldsToUpdate: Partial<Guest>) => Promise<void>;
  pageConfigs?: any;
  viewMode?: 'grid' | 'circular';
  setViewMode?: (mode: 'grid' | 'circular') => void;
  showerUnits?: ShowerUnit[];
  onUpdateShowerUnits?: (units: ShowerUnit[]) => void;
  onRecordFinanceIncome?: (transaction: FinanceTransaction) => void;
  currentUsername?: string;
}

export default function RoomMapView({
  guests,
  roomStatuses,
  onUpdateRoomStatus,
  onNavigateToForm,
  onSelectRoomGlobal,
  role,
  hotelSettings,
  onUpdateGuest,
  pageConfigs,
  viewMode: externalViewMode,
  setViewMode: externalSetViewMode,
  showerUnits: showerUnitsProp,
  onUpdateShowerUnits,
  onRecordFinanceIncome,
  currentUsername
}: RoomMapViewProps) {
  const [internalViewMode, setInternalViewMode] = useState<'grid' | 'circular'>('grid');
  const viewMode = externalViewMode !== undefined ? externalViewMode : internalViewMode;
  const setViewMode = externalSetViewMode !== undefined ? externalSetViewMode : setInternalViewMode;
  
  // No Excel and synchronization states needed

  // Excel and synchronization operations removed

  const roomsPerRow = hotelSettings?.roomsPerRowDesktop || 5;

  let xlCardPadding = "xl:p-3";
  let xlCardHeight = "xl:h-[135px]";
  let xlRoomNumberText = "xl:text-2xl";
  let xlRoomTypeText = "xl:text-[9.5px]";
  let xlBedIconSize = "xl:w-[13px] xl:h-[13px]";
  let xlBedSvgSize = "xl:w-2.5 xl:h-2.5";
  let xlGroupTextSize = "xl:text-[8px]";

  if (roomsPerRow >= 6) {
    xlCardPadding = "xl:p-2.5";
    xlRoomNumberText = "xl:text-xl";
    xlRoomTypeText = "xl:text-[8.5px]";
    xlBedIconSize = "xl:w-[11px] xl:h-[11px]";
    xlBedSvgSize = "xl:w-2 xl:h-2";
    xlGroupTextSize = "xl:text-[7.5px]";
  }
  if (roomsPerRow >= 7) {
    xlCardPadding = "xl:p-2";
    xlCardHeight = "xl:h-[128px]";
    xlRoomNumberText = "xl:text-lg";
    xlRoomTypeText = "xl:text-[8px]";
    xlBedIconSize = "xl:w-[10px] xl:h-[10px]";
    xlBedSvgSize = "xl:w-1.5 xl:h-1.5";
    xlGroupTextSize = "xl:text-[7px]";
  }

  const getGridColsClass = (count: number) => {
    switch (count) {
      case 2:
        return 'lg:grid-cols-2 xl:grid-cols-2';
      case 3:
        return 'lg:grid-cols-3 xl:grid-cols-3';
      case 4:
        return 'lg:grid-cols-4 xl:grid-cols-4';
      case 5:
        return 'lg:grid-cols-5 xl:grid-cols-5';
      case 6:
        return 'lg:grid-cols-6 xl:grid-cols-6';
      case 7:
        return 'lg:grid-cols-7 xl:grid-cols-7';
      case 8:
        return 'lg:grid-cols-8 xl:grid-cols-8';
      default:
        return 'lg:grid-cols-5 xl:grid-cols-5';
    }
  };

  const [capacityFilter, setCapacityFilter] = useState<'all' | 'ready' | 'occupied' | 'full' | 'reserved' | 'dirty' | 'out_of_order'>('all');
  
  // Shower facility state management
  const [internalShowerUnits, setInternalShowerUnits] = useState<ShowerUnit[]>(() => loadShowerUnits(hotelSettings));
  const showers = showerUnitsProp || internalShowerUnits;

  const handleUpdateShowerUnits = (updated: ShowerUnit[]) => {
    setInternalShowerUnits(updated);
    saveShowerUnits(updated);
    if (onUpdateShowerUnits) {
      onUpdateShowerUnits(updated);
    }
  };

  // Timer tick for live shower countdown updates
  const [nowTs, setNowTs] = useState<number>(Date.now());
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTs(Date.now());
    }, 10000);
    return () => clearInterval(timer);
  }, []);

  // Facility View Tab Filter ('all' | 'rooms' | 'showers')
  const [facilityTypeFilter] = useState<'all' | 'rooms' | 'showers'>('all');

  // Collapsible Sections States - Showers is VISIBLE by DEFAULT (merged with rooms)
  const [isShowersCollapsed, setIsShowersCollapsed] = useState<boolean>(false);

  // Rent Shower Modal States
  const [rentModalShower, setRentModalShower] = useState<ShowerUnit | null>(null);
  const [printingShowerReceipt, setPrintingShowerReceipt] = useState<ReceiptVoucherData | null>(null);
  const [showerGuestMode, setShowerGuestMode] = useState<'hotel_guest' | 'walk_in'>('hotel_guest');
  const [selectedHotelGuestId, setSelectedHotelGuestId] = useState<string>('');
  const [showerWalkInName, setShowerWalkInName] = useState<string>('');
  const [showerRentalPrice, setShowerRentalPrice] = useState<number>(200);
  const [showerDurationMinutes, setShowerDurationMinutes] = useState<number>(30);
  const [showerPaymentMethod, setShowerPaymentMethod] = useState<'cash' | 'room_tab'>('cash');

  const openShowerRentModal = (shower: ShowerUnit) => {
    setRentModalShower(shower);
    setShowerRentalPrice(shower.rentalPrice || 200);
    setShowerDurationMinutes(shower.durationMinutes || 30);
    setShowerGuestMode('hotel_guest');
    setSelectedHotelGuestId('');
    setShowerWalkInName('');
    setShowerPaymentMethod('cash');
  };

  const handleConfirmShowerRent = () => {
    if (!rentModalShower) return;
    let guestName = '';
    let roomNumber = '';
    let guestId = '';

    if (showerGuestMode === 'hotel_guest') {
      const g = guests.find(item => item.id === selectedHotelGuestId);
      if (!g) {
        alert('يرجى اختيار النزيل الخاص بالمرقد');
        return;
      }
      guestName = `${g.firstNameAr || ''} ${g.lastNameAr || ''}`.trim() || 'نزيل';
      roomNumber = `غرفة ${g.roomNumber}`;
      guestId = g.id;
    } else {
      if (!showerWalkInName.trim()) {
        alert('يرجى كتابة اسم الزائر المباشر');
        return;
      }
      guestName = showerWalkInName.trim();
      roomNumber = 'زائر خارجي مباشر';
    }

    const startTime = Date.now();
    const expectedEndTime = startTime + (showerDurationMinutes * 60 * 1000);

    const updatedShowers = showers.map(s => {
      if (s.id === rentModalShower.id) {
        return {
          ...s,
          status: 'occupied' as ShowerStatusValue,
          currentGuestId: guestId || undefined,
          currentGuestName: guestName,
          currentRoomNumber: roomNumber,
          startTime,
          expectedEndTime,
          rentalPrice: showerRentalPrice,
          durationMinutes: showerDurationMinutes,
          paymentMethod: showerPaymentMethod,
          amountPaid: showerRentalPrice
        };
      }
      return s;
    });

    handleUpdateShowerUnits(updatedShowers);

    // Finance recording
    if (showerPaymentMethod === 'cash') {
      const tx: FinanceTransaction = {
        id: `shower-tx-${Date.now()}`,
        type: 'income',
        category: 'خدمات ومرافق (دوش)',
        amount: showerRentalPrice,
        date: getLocalDateString(),
        description: `تأجير ${rentModalShower.name} لـ ${guestName} (${roomNumber})`,
        paymentMethod: 'نقدي',
        recordedBy: currentUsername || 'استقبال',
        timestamp: Date.now()
      };
      if (onRecordFinanceIncome) {
        onRecordFinanceIncome(tx);
      }
    } else if (showerPaymentMethod === 'room_tab' && guestId && onUpdateGuest) {
      const g = guests.find(item => item.id === guestId);
      if (g) {
        const existingCharges = g.customServiceCharges || [];
        const newCharge = {
          id: `charge-shower-${Date.now()}`,
          name: `رسوم ${rentModalShower.name} (${showerDurationMinutes} دقيقة)`,
          amount: showerRentalPrice,
          quantity: 1,
          date: getLocalDateString(),
          category: 'دوش ومرافق'
        };
        onUpdateGuest(g.id, {
          customServiceCharges: [...existingCharges, newCharge]
        });
      }
    }

    setPrintingShowerReceipt({
      title: "وصل تأجير مرافق الدوش",
      subtitle: "سند استلام وتأكيد تأجير دوش ومرافق غسيل",
      date: getLocalDateString(),
      time: new Date().toLocaleTimeString('ar-DZ'),
      guestName,
      roomNumber,
      paymentMethod: showerPaymentMethod === 'room_tab' ? 'room_tab' : 'cash',
      category: "خدمات دوش ومرافق",
      amount: showerRentalPrice,
      items: [
        {
          name: `جلسة استخدام ${rentModalShower.name}`,
          quantity: 1,
          unitPrice: showerRentalPrice,
          totalPrice: showerRentalPrice,
          notes: `مدة الجلسة: ${showerDurationMinutes} دقيقة`
        }
      ],
      notes: `تم تأجير ${rentModalShower.name} بنجاح لمدة ${showerDurationMinutes} دقيقة.`
    });

    setRentModalShower(null);
  };

  const handleUpdateSingleShowerStatus = (showerId: string, newStatus: ShowerStatusValue, notes?: string) => {
    let matched = false;
    const updatedShowers = showers.map(s => {
      if (s.id === showerId || s.name === showerId || (showerId.length <= 5 && s.name.endsWith(showerId))) {
        matched = true;
        const isClearing = newStatus === 'available' || newStatus === 'dirty' || newStatus === 'out_of_order';
        return {
          ...s,
          status: newStatus,
          notes: notes !== undefined ? notes : s.notes,
          currentGuestId: isClearing && newStatus === 'available' ? undefined : s.currentGuestId,
          currentGuestName: isClearing && newStatus === 'available' ? undefined : s.currentGuestName,
          currentRoomNumber: isClearing && newStatus === 'available' ? undefined : s.currentRoomNumber,
          startTime: isClearing && newStatus === 'available' ? undefined : s.startTime,
          expectedEndTime: isClearing && newStatus === 'available' ? undefined : s.expectedEndTime
        };
      }
      return s;
    });

    if (!matched) {
      const isClearing = newStatus === 'available' || newStatus === 'dirty' || newStatus === 'out_of_order';
      updatedShowers.push({
        id: showerId,
        name: showerId.includes('دوش') ? showerId : `دوش ${showerId}`,
        floor: '1',
        rentalPrice: 200,
        durationMinutes: 30,
        status: newStatus,
        notes: notes,
        currentGuestId: isClearing && newStatus === 'available' ? undefined : undefined,
        currentGuestName: isClearing && newStatus === 'available' ? undefined : undefined
      });
    }

    handleUpdateShowerUnits(updatedShowers);
  };
  const [statusEditingRoomId, setStatusEditingRoomId] = useState<string | null>(null);
  const [statusEditingShowerId, setStatusEditingShowerId] = useState<string | null>(null);
  const [newPaymentAmounts, setNewPaymentAmounts] = useState<Record<string, string>>({});
  const [newPaymentMethods, setNewPaymentMethods] = useState<Record<string, string>>({});
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
  const [editTxAmount, setEditTxAmount] = useState<number>(0);
  const [editTxMethod, setEditTxMethod] = useState<string>('نقدي');
  const [deleteConfirmTxId, setDeleteConfirmTxId] = useState<string | null>(null);
  const [rateSuccessMessage, setRateSuccessMessage] = useState<string | null>(null);
  const [roomRateInputs, setRoomRateInputs] = useState<Record<string, string>>({});
  
  // States for flexible price adjustment with dates & reasons
  const [rateUpdateDate, setRateUpdateDate] = useState<string>(getLocalDateString());
  const [rateUpdateReason, setRateUpdateReason] = useState<string>("زيادة عدد النزلاء");
  const [rateUpdateCustomReason, setRateUpdateCustomReason] = useState<string>("");
  const [rateUpdateMode, setRateUpdateMode] = useState<'split' | 'all'>('split');
  const [selectedOccupantIds, setSelectedOccupantIds] = useState<string[]>([]);

  // New Dynamic Floor Navigation & Grouping States
  const [selectedFloorTab, setSelectedFloorTab] = useState<string>('all');
  const [isGroupedByFloor, setIsGroupedByFloor] = useState<boolean>(true);

  // State to hide/show the "Sort and classify rooms by shrine rooms and floors" panel
  const [showFloorFilter, setShowFloorFilter] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('hide_floor_filter_panel');
      return stored !== 'true'; // default to true (visible) if not hidden before
    }
    return true;
  });

  const toggleFloorFilter = () => {
    setShowFloorFilter(prev => {
      const nextValue = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem('hide_floor_filter_panel', nextValue ? 'false' : 'true');
      }
      return nextValue;
    });
  };

  const HOTEL_ROOMS_DYNAMIC = useMemo(() => {
    return getHotelRooms(hotelSettings);
  }, [hotelSettings]);

  // Dynamically compile a list of all floors available in settings
  const floorsList = useMemo(() => {
    const floorsMap: Record<string, { id: string; name: string }> = {};
    HOTEL_ROOMS_DYNAMIC.forEach(r => {
      const fId = r.floor || '1';
      const fName = r.floorName || `الطابق ${fId}`;
      if (!floorsMap[fId]) {
        floorsMap[fId] = { id: fId, name: fName };
      }
    });
    return Object.values(floorsMap).sort((a, b) => {
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.id.localeCompare(b.id);
    });
  }, [HOTEL_ROOMS_DYNAMIC]);

  const isPageEnabled = (pageId: string): boolean => {
    const enabled = hotelSettings?.enabledPages || ['rooms', 'registry', 'form', 'accounting', 'settings'];
    return enabled.includes(pageId);
  };

  // Sync viewMode from page settings with fallback/constraint checks
  React.useEffect(() => {
    if (hotelSettings?.hideParliamentLayout) {
      setViewMode('grid');
    } else if (pageConfigs?.rooms?.viewMode) {
      setViewMode(pageConfigs.rooms.viewMode);
    }
  }, [pageConfigs?.rooms?.viewMode, hotelSettings?.hideParliamentLayout]);

  const activeGuestsByRoom = useMemo(() => {
    const map: Record<string, Guest[]> = {};
    HOTEL_ROOMS_DYNAMIC.forEach(r => {
      map[r.id] = [];
    });
    guests.forEach(g => {
      if (g.roomNumber && !(g.checkOutDate && g.checkoutConfirmed)) {
        if (!map[g.roomNumber]) {
          map[g.roomNumber] = [];
        }
        map[g.roomNumber].push(g);
      }
    });
    return map;
  }, [HOTEL_ROOMS_DYNAMIC, guests]);

  const getGuestStayStatus = React.useCallback((guest: Guest) => {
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
      totalHours: pricingMode === 'hourly' ? Math.max(1, hourlyRate > 0 ? Math.floor(paidAmount / hourlyRate) : guest.stayDurationHours || 3) : 0,
      numPeriodsCovered: Object.values(activePeriods).some(count => count > 0)
        ? Object.values(activePeriods).reduce((sum, count) => sum + count, 0)
        : pricingMode === 'hourly' ? Math.floor(paidAmount / hourlyRate) : Math.floor(paidAmount / (guest.baseRate || hotelSettings?.defaultRatePerNight || 1)),
      extraHoursFromRemainder: 0,
      remainderAmount: 0,
      totalHoursOrDaysStr
    };
  }, [hotelSettings?.hourlyRate, hotelSettings?.defaultRatePerNight, hotelSettings?.defaultCheckOutTime, hotelSettings?.globalPricingMode]);

  const filteredRooms = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => {
      // Apply Dynamic Floor Tab Selection filter
      if (selectedFloorTab !== 'all' && (r.floor || '1') !== selectedFloorTab) return false;

      // Apply Page Floor Level Filter Config legacy fallback
      const floorConf = pageConfigs?.rooms?.defaultFloor || 'all';
      if (floorConf !== 'all') {
        if (floorConf === 'ground' && r.floor !== 'ground') return false;
        if (floorConf === '1' && r.floor !== '1') return false;
        if (floorConf === '2' && r.floor !== '2') return false;
        if (floorConf === '3' && r.floor !== '3') return false;
      }

      const count = activeGuestsByRoom[r.id]?.length || 0;
      const status = getEffectiveRoomStatus(r.id, count, roomStatuses);

      if (capacityFilter === 'ready' && status !== 'available') return false;
      if (capacityFilter === 'occupied' && status !== 'occupied') return false;
      if (capacityFilter === 'full' && count !== 6) return false;
      if (capacityFilter === 'reserved' && status !== 'reserved') return false;
      if (capacityFilter === 'dirty' && status !== 'dirty') return false;
      if (capacityFilter === 'out_of_order' && status !== 'out_of_order') return false;
      return true;
    });
  }, [HOTEL_ROOMS_DYNAMIC, capacityFilter, activeGuestsByRoom, roomStatuses, pageConfigs?.rooms?.defaultFloor, selectedFloorTab]);

  // Classify filtered rooms into categories
  const roomsByFloorGroups = useMemo(() => {
    const groups: Record<string, typeof HOTEL_ROOMS_DYNAMIC> = {};
    filteredRooms.forEach(r => {
      const fId = r.floor || '1';
      if (!groups[fId]) {
        groups[fId] = [];
      }
      groups[fId].push(r);
    });
    return groups;
  }, [filteredRooms]);

  const readyRoomsCount = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => {
      const count = activeGuestsByRoom[r.id]?.length || 0;
      const status = getEffectiveRoomStatus(r.id, count, roomStatuses);
      return status === 'available';
    }).length;
  }, [HOTEL_ROOMS_DYNAMIC, activeGuestsByRoom, roomStatuses]);

  const occupiedRoomsCount = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => {
      const count = activeGuestsByRoom[r.id]?.length || 0;
      const status = getEffectiveRoomStatus(r.id, count, roomStatuses);
      return status === 'occupied';
    }).length;
  }, [HOTEL_ROOMS_DYNAMIC, activeGuestsByRoom, roomStatuses]);

  const fullRoomsCount = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => (activeGuestsByRoom[r.id]?.length || 0) === 6).length;
  }, [HOTEL_ROOMS_DYNAMIC, activeGuestsByRoom]);

  const reservedRoomsCount = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => {
      const count = activeGuestsByRoom[r.id]?.length || 0;
      const status = getEffectiveRoomStatus(r.id, count, roomStatuses);
      return status === 'reserved';
    }).length;
  }, [HOTEL_ROOMS_DYNAMIC, activeGuestsByRoom, roomStatuses]);

  const dirtyRoomsCount = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => {
      const count = activeGuestsByRoom[r.id]?.length || 0;
      const status = getEffectiveRoomStatus(r.id, count, roomStatuses);
      return status === 'dirty';
    }).length;
  }, [HOTEL_ROOMS_DYNAMIC, activeGuestsByRoom, roomStatuses]);

  const outOfOrderRoomsCount = useMemo(() => {
    return HOTEL_ROOMS_DYNAMIC.filter(r => {
      const count = activeGuestsByRoom[r.id]?.length || 0;
      const status = getEffectiveRoomStatus(r.id, count, roomStatuses);
      return status === 'out_of_order';
    }).length;
  }, [HOTEL_ROOMS_DYNAMIC, activeGuestsByRoom, roomStatuses]);

  const totalGuestsInHouse = useMemo(() => {
    return Object.values(activeGuestsByRoom).reduce((sum: number, list) => sum + (list as any[]).length, 0);
  }, [activeGuestsByRoom]);

  const occupancyRatio = useMemo(() => {
    const maxCapacity = HOTEL_ROOMS_DYNAMIC.length * 6; // Dynamic beds
    return maxCapacity > 0 ? Math.round((totalGuestsInHouse / maxCapacity) * 100) : 0;
  }, [HOTEL_ROOMS_DYNAMIC, totalGuestsInHouse]);

  // Selected room operation action states for premium fluidity
  const [activeActionsRoomId, setActiveActionsRoomId] = useState<string | null>(null);
  const [transferringGuest, setTransferringGuest] = useState<Guest | null>(null);
  const [targetTransferRoomId, setTargetTransferRoomId] = useState<string>('');
  const [customCheckoutDates, setCustomCheckoutDates] = useState<Record<string, string>>({});

  // Initialize custom checkout dates when room modal is opened
  useEffect(() => {
    if (activeActionsRoomId) {
      const guestsInRoom = activeGuestsByRoom[activeActionsRoomId] || [];
      const newDates: Record<string, string> = {};
      guestsInRoom.forEach(g => {
        newDates[g.id] = g.checkOutDate || getLocalDateString();
      });
      setCustomCheckoutDates(prev => ({ ...prev, ...newDates }));
      setSelectedOccupantIds(guestsInRoom.map(g => g.id));
    }
  }, [activeActionsRoomId, activeGuestsByRoom]);

  const handleExecuteTransfer = async (guest: Guest, targetRoom: string) => {
    if (!onUpdateGuest) return;
    try {
      await onUpdateGuest(guest.id, { roomNumber: targetRoom });
      setTransferringGuest(null);
      setTargetTransferRoomId('');
      setActiveActionsRoomId(null);
      alert(`تم بنجاح نقل النزيل ${guest.firstNameAr} ${guest.lastNameAr} إلى الغرفة رقم ${targetRoom}`);
    } catch (e) {
      alert("عذراً، فشلت عملية نقل النزيل.");
    }
  };

  // Quick select a room to register instantly
  const handleQuickRegisterRoom = (roomId: string) => {
    if (role !== 'receptionist') return;
    onSelectRoomGlobal(roomId);
    onNavigateToForm();
  };

  const renderRoomCard = (room: typeof HOTEL_ROOMS_DYNAMIC[0]) => {
    const checkedInGuests = activeGuestsByRoom[room.id] || [];
    const count = checkedInGuests.length;
    
    const currentStatus = getEffectiveRoomStatus(room.id, count, roomStatuses);
    const conf = STATUS_CONFIGS[currentStatus];
    
    let cardColor = conf.cardColor;
    let badgeStyle = conf.badgeStyle;
    const showCount = pageConfigs?.rooms?.showOccupantsCount !== false;
    let statusLabel = showCount ? `${conf.label} (${count}/6)` : conf.label;

    const isAvailable = count < 6;

    // Highly tangible 3D physical borders and shadows reflecting real hotel room status
    const enable3D = pageConfigs?.rooms?.enable3DShadows !== false;
    let border3DClass = "";
    let accentColorClass = "";
    switch (currentStatus) {
      case 'available':
        border3DClass = enable3D
          ? "border-b-[6px] border-b-emerald-600 dark:border-b-emerald-500 shadow-[0_12px_24px_rgba(16,185,129,0.08)] hover:shadow-[0_18px_32px_rgba(16,185,129,0.18)]"
          : "border border-slate-200 dark:border-slate-800 shadow-sm";
        accentColorClass = "group-hover:text-emerald-500 text-emerald-600 dark:text-emerald-400";
        break;
      case 'occupied':
        border3DClass = enable3D
          ? "border-b-[6px] border-b-indigo-700 dark:border-b-indigo-500 shadow-[0_12px_24px_rgba(99,102,241,0.08)] hover:shadow-[0_18px_32px_rgba(99,102,241,0.18)]"
          : "border border-slate-200 dark:border-slate-800 shadow-sm";
        accentColorClass = "group-hover:text-indigo-500 text-indigo-600 dark:text-indigo-400";
        break;
      case 'reserved':
        border3DClass = enable3D
          ? "border-b-[6px] border-b-[#cca43b] shadow-[0_12px_24px_rgba(204,164,59,0.08)] hover:shadow-[0_18px_32px_rgba(204,164,59,0.18)]"
          : "border border-slate-200 dark:border-slate-800 shadow-sm";
        accentColorClass = "group-hover:text-amber-500 text-amber-600 dark:text-amber-400";
        break;
      case 'out_of_order':
        border3DClass = enable3D
          ? "border-b-[6px] border-b-rose-700 dark:border-b-rose-500 shadow-[0_12px_24px_rgba(239,68,68,0.05)] hover:shadow-[0_18px_32px_rgba(239,68,68,0.12)]"
          : "border border-slate-200 dark:border-slate-800 shadow-sm";
        accentColorClass = "group-hover:text-rose-500 text-rose-600 dark:text-rose-400";
        break;
      case 'dirty':
        border3DClass = enable3D
          ? "border-b-[6px] border-b-orange-600 dark:border-b-orange-500 shadow-[0_12px_24px_rgba(249,115,22,0.08)] hover:shadow-[0_18px_32px_rgba(249,115,22,0.18)]"
          : "border border-slate-200 dark:border-slate-800 shadow-sm";
        accentColorClass = "group-hover:text-orange-500 text-orange-600 dark:text-orange-400";
        break;
    }

    const guestsWithOverdueStatus = checkedInGuests.map(g => {
      const status = getGuestStayStatus(g);
      return {
        guest: g,
        isOverdue: status.isOverdue,
        expectedCheckOutDateStr: status.expectedCheckOutDateStr
      };
    });
    const hasOverdueGuest = guestsWithOverdueStatus.some(gStatus => gStatus.isOverdue);
    const hasUnpaidOrPartialGuest = checkedInGuests.some(g => {
      const selectedPeriods = g.selectedPeriods || {};
      const hasPeriodsSelected = Object.values(selectedPeriods).some((count: any) => count > 0);
      const status = getGuestStayStatus(g);

      if (hasPeriodsSelected) {
        if (!status.isOverdue && !!g.isPaid) {
          return false;
        }
        return true;
      }
      
      if (!g.isPaid) return true;
      
      const { totalCost: expectedCost } = calculateGuestTotalCost(g, hotelSettings);
      return (g.paidAmount || 0) < expectedCost || expectedCost === 0;
    });

    if (hasOverdueGuest || hasUnpaidOrPartialGuest) {
      border3DClass = enable3D
        ? "border-b-[6px] border-b-rose-600 dark:border-b-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.35)] hover:shadow-[0_0_22px_rgba(244,63,94,0.5)] ring-2 ring-rose-500/35"
        : "border border-rose-500 dark:border-rose-800 shadow-[0_0_10px_rgba(244,63,94,0.2)] ring-1 ring-rose-500/20";
      accentColorClass = "text-rose-600 dark:text-rose-450 animate-pulse";
      cardColor = "bg-rose-500/5 dark:bg-rose-950/10 hover:bg-rose-500/10 dark:hover:bg-rose-950/15";
    }

    const isInteractive = role === 'receptionist' && (count > 0 || currentStatus === 'dirty' || currentStatus === 'out_of_order' || isPageEnabled('form'));

    return (
      <motion.div
        key={room.id}
        whileHover={isInteractive ? { 
          scale: 1.03, 
          y: -8,
          z: 15,
        } : undefined}
        whileTap={isInteractive ? { 
          scale: 0.98, 
          y: 0,
          z: 0,
        } : undefined}
        transition={{ type: "spring", stiffness: 380, damping: 20 }}
        onClick={() => {
          if (!isInteractive) return;
          if (statusEditingRoomId === room.id) return;
          if (count > 0 || currentStatus === 'dirty' || currentStatus === 'out_of_order' || hotelSettings?.hideQuickRegisterBtn) {
            setActiveActionsRoomId(room.id);
          } else {
            handleQuickRegisterRoom(room.id);
          }
        }}
        className={`p-2.5 sm:p-3.5 md:p-[14px] ${xlCardPadding} rounded-2xl border text-right flex flex-col justify-between min-h-[145px] sm:min-h-[160px] xl:min-h-[145px] h-auto relative select-none group transition-all duration-300 ${cardColor} [transform-style:preserve-3d] ${border3DClass} ${isInteractive ? 'cursor-pointer' : 'cursor-default'}`}
        title={role === 'receptionist' && isInteractive ? `الغرفة ${room.id} - انقر لتسكين نزيل مباشر` : `الغرفة ${room.id}`}
      >
        {/* Gloss layer */}
        {pageConfigs?.rooms?.showCardGloss !== false && (
          <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.06] to-transparent pointer-events-none rounded-t-2xl"></div>
        )}

        {/* ROOM STATUS ADJUSTER ICON */}
        {statusEditingRoomId === room.id && (
          <div 
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 bg-slate-50 dark:bg-slate-900 rounded-xl p-3 flex flex-col justify-between z-20 animate-in fade-in zoom-in-95 duration-150 shadow-2xl border-2 border-slate-300 dark:border-[#cca43b] [transform:translateZ(30px)]"
          >
            <div className="flex justify-between items-center pb-1.5 border-b border-slate-200 dark:border-slate-800">
              <span className="text-[12px] font-black text-slate-900 dark:text-amber-400 flex items-center gap-1 font-sans">
                تعديل حالة الغرفة {room.id}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setStatusEditingRoomId(null);
                }}
                className="text-[13px] text-slate-650 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 font-black px-1.5 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                ✕
              </button>
            </div>
            <div className="flex flex-col gap-1.5 pt-1.5 scrollbar-none flex-1 overflow-y-auto">
              {(['available', 'occupied', 'reserved', 'out_of_order', 'dirty'] as RoomStatusValue[]).map(st => {
                const sConf = STATUS_CONFIGS[st];
                const isCurrent = currentStatus === st;
                const Icon = sConf.icon;
                
                let btnStyle = '';
                let iconColor = '';
                
                if (st === 'available') {
                  btnStyle = isCurrent 
                    ? 'bg-emerald-100 dark:bg-[#07301e] text-emerald-950 dark:text-emerald-50 border-2 border-emerald-600 dark:border-emerald-400 font-extrabold ring-2 ring-emerald-500/30' 
                    : 'bg-emerald-50/95 hover:bg-emerald-100 dark:bg-[#042014]/65 dark:hover:bg-[#062c1c] text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-600/40';
                  iconColor = 'text-emerald-600 dark:text-emerald-400';
                } else if (st === 'occupied') {
                  btnStyle = isCurrent 
                    ? 'bg-indigo-100 dark:bg-[#151c4e] text-indigo-950 dark:text-indigo-50 border-2 border-indigo-600 dark:border-indigo-400 font-extrabold ring-2 ring-indigo-500/30' 
                    : 'bg-indigo-50/95 hover:bg-indigo-100 dark:bg-[#101438]/65 dark:hover:bg-[#161c4c] text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-600/40';
                  iconColor = 'text-indigo-600 dark:text-indigo-400';
                } else if (st === 'reserved') {
                  btnStyle = isCurrent 
                    ? 'bg-amber-100 dark:bg-[#3d2e0b] text-amber-950 dark:text-amber-50 border-2 border-amber-600 dark:border-amber-400 font-extrabold ring-2 ring-amber-500/30' 
                    : 'bg-amber-50/95 hover:bg-amber-100 dark:bg-[#201804]/65 dark:hover:bg-[#2f2307] text-[#cca43b] text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-600/40';
                  iconColor = 'text-amber-600 dark:text-amber-450';
                } else if (st === 'out_of_order') {
                  btnStyle = isCurrent 
                    ? 'bg-rose-100 dark:bg-[#47121b] text-rose-950 dark:text-rose-50 border-2 border-rose-600 dark:border-rose-450 font-extrabold ring-2 ring-rose-500/30' 
                    : 'bg-rose-50/95 hover:bg-rose-100 dark:bg-[#280a0f]/65 dark:hover:bg-[#3b0f16] text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-600/40';
                  iconColor = 'text-rose-600 dark:text-rose-400';
                } else if (st === 'dirty') {
                  btnStyle = isCurrent 
                    ? 'bg-orange-100 dark:bg-[#3d1a04] text-orange-950 dark:text-orange-50 border-2 border-orange-600 dark:border-orange-400 font-extrabold ring-2 ring-orange-500/30' 
                    : 'bg-orange-50/95 hover:bg-orange-100 dark:bg-[#200d02]/65 dark:hover:bg-[#301403] text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-600/40';
                  iconColor = 'text-orange-600 dark:text-orange-400';
                }

                return (
                  <button
                    key={st}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onUpdateRoomStatus(room.id, st);
                      setStatusEditingRoomId(null);
                    }}
                    className={`flex items-center justify-between w-full py-1.5 px-3 rounded-xl transition-all text-[12px] sm:text-xs font-black text-right ${btnStyle} ${
                      isCurrent ? 'scale-[1.02] shadow-sm' : 'hover:scale-[1.01]'
                    }`}
                  >
                    <span className="font-extrabold flex items-center gap-1">
                      {sConf.label}
                      {isCurrent && <span className="text-[10px] text-slate-500 dark:text-slate-400">(الحالية)</span>}
                    </span>
                    <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-between items-start w-full [transform:preserve-3d]">
          <div className="[transform:translateZ(20px)] text-right">
            <div className="flex items-center gap-1.5 justify-end">
              {(() => {
                if (count > 1) {
                  return (
                    <span 
                      className="w-2.5 h-2.5 rounded-full bg-blue-500 border border-blue-400 inline-block shadow-sm animate-pulse shrink-0" 
                      title="إقامة مشتركة (يوجد أكثر من نزيل في الغرفة)"
                    />
                  );
                } else if (count === 0) {
                  return (
                    <span 
                      className="w-2.5 h-2.5 rounded-full bg-emerald-500 border border-emerald-400 inline-block shadow-sm shrink-0" 
                      title="غرفة متاحة وشاغرة بالكامل"
                    />
                  );
                } else {
                  return (
                    <span 
                      className="w-2.5 h-2.5 rounded-full bg-amber-500 border border-amber-400 inline-block shadow-sm shrink-0" 
                      title="إقامة فردية (نزيل واحد فقط)"
                    />
                  );
                }
              })()}
              <span className="text-[9px] sm:text-[10px] font-black text-slate-450 dark:text-slate-550 block">غرفة</span>
            </div>
            <div className={`text-xl sm:text-2xl ${xlRoomNumberText} font-black font-sans leading-none mt-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)] ${accentColorClass}`}>
              {room.id}
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 [transform:translateZ(15px)] text-right">
            <span className={`text-[10px] ${xlRoomTypeText} bg-slate-100/10 dark:bg-black/40 text-slate-500 dark:text-slate-400 px-2 py-0.5 rounded border border-slate-300/10 select-none truncate max-w-[100px]`} title={room.type}>
              {room.type}
            </span>
            <div className="flex items-center gap-1 flex-wrap justify-end">
              <span className={`text-[9px] sm:text-[11px] ${badgeStyle}`}>
                {statusLabel}
              </span>
              {hasOverdueGuest || hasUnpaidOrPartialGuest ? (
                <span className="text-[7.5px] bg-rose-600 text-white font-extrabold px-1.5 py-0.5 rounded leading-none shrink-0 animate-pulse animate-duration-1000" title="يجب الدفع لتغطية مستحقات الإقامة">
                  يجب الدفع
                </span>
              ) : checkedInGuests.length > 0 ? (
                <span className="text-[7.5px] bg-emerald-600 text-white font-extrabold px-1.5 py-0.5 rounded leading-none shrink-0" title="تم سداد مستحقات الإقامة بالكامل">
                  تم الدفع
                </span>
              ) : null}
              {role === 'receptionist' && !hotelSettings?.hideQuickRoomStatusEdit && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStatusEditingRoomId(room.id);
                  }}
                  className="p-1 rounded-lg text-slate-450 dark:text-slate-550 hover:text-[#cca43b] hover:bg-slate-200 dark:hover:bg-slate-800 transition-all border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-black/5 dark:bg-black/20 cursor-pointer"
                  title="تغيير حالة الغرفة يدوياً"
                >
                  <Edit className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="text-[8px] text-slate-400 dark:text-slate-500 font-bold [transform:translateZ(10px)] text-right">
          {room.floorName || `الطابق ${room.floor || '1'}`}
        </div>

        <div className="flex justify-center items-center gap-1.5 my-1 [transform:translateZ(10px)]">
          <div className="w-10 sm:w-16 h-[1.5px] bg-gradient-to-r from-transparent via-[#cca43b]/35 to-transparent"></div>
          <div className="absolute w-1.5 h-1.5 bg-[#cca43b] rotate-45 opacity-75 group-hover:rotate-180 group-hover:scale-125 transition-all duration-700 pointer-events-none"></div>
          <div className="w-10 sm:w-16 h-[1.5px] bg-gradient-to-r from-transparent via-[#cca43b]/35 to-transparent"></div>
        </div>

        {pageConfigs?.rooms?.showOccupantNames && count > 0 && (
          <div className={`text-[7px] sm:text-[7.5px] ${xlGroupTextSize} text-slate-800 dark:text-neutral-200 font-bold tracking-tight text-right w-full mb-1 border-t border-slate-350 dark:border-slate-850 pt-1 border-dashed break-words whitespace-normal leading-tight [transform:translateZ(15px)] bg-black/5 dark:bg-black/30 px-1 py-0.5 rounded`}>
            {checkedInGuests.map(g => `${g.firstNameAr}`).join(' • ')}
          </div>
        )}



        {(!pageConfigs?.rooms?.hideEmptyBeds || count > 0) && (
          <div className="flex items-center gap-0.5 mt-0.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80 w-full justify-between [transform:translateZ(20px)]">
            <div className="flex gap-0.5 sm:gap-1 xl:gap-[3px]">
              {[0, 1, 2, 3, 4, 5].map(bedIndex => {
                const isOccupied = bedIndex < count;
                const gBooked = isOccupied ? checkedInGuests[bedIndex] : null;
                const gName = gBooked ? `${gBooked.firstNameAr} ${gBooked.lastNameAr}` : "";
                
                let nights = 0;
                let paidCheckOutStr = "";
                let guestOverdue = false;
                let paidAmt = 0;
                
                if (gBooked) {
                  const status = getGuestStayStatus(gBooked);
                  nights = status.numPeriodsCovered || 0;
                  paidCheckOutStr = status.expectedCheckOutDateStr;
                  guestOverdue = status.isOverdue;
                  paidAmt = gBooked.paidAmount || 0;
                }
                
                return (
                  <div key={bedIndex} className="relative font-sans group/bed">
                    {isOccupied && gBooked && (
                      <span className={`absolute -top-3.5 left-1/2 -translate-x-1/2 font-black text-[7px] px-1 py-0.5 rounded leading-none z-10 scale-85 shadow border ${
                        guestOverdue 
                          ? 'bg-rose-600 text-white border-rose-400' 
                          : 'bg-[#cca43b] text-slate-950 border-amber-300/30'
                      }`}>
                        {gBooked.selectedPeriods && Object.values(gBooked.selectedPeriods).some((count: any) => count > 0) ? `${nights}ف` : `${nights}ل`}
                      </span>
                    )}
                    <div
                      title={isOccupied ? `النزيل: ${gName} | المدفوع: ${paidAmt} د.ج | المغادرة المتوقعة: ${paidCheckOutStr} ${guestOverdue ? '(انتهت الإقامة ويجب الدفع للتمديد)' : ''}` : 'سرير شاغر ومجهز'}
                      className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${xlBedIconSize} rounded-md flex items-center justify-center border transition-all ${
                        isOccupied 
                          ? guestOverdue
                            ? 'bg-rose-950/40 border-rose-500 text-rose-500 scale-105 shadow-md animate-pulse'
                            : 'bg-[#0B3C5D] border-[#cca43b] text-[#cca43b] scale-105 shadow-md' 
                          : 'bg-transparent border-dashed border-slate-300 dark:border-slate-800 text-slate-400 dark:text-slate-600'
                      }`}
                    >
                      <svg viewBox="0 0 24 24" fill={isOccupied ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.5" className={`w-2.5 h-2.5 sm:w-3 sm:h-3 ${xlBedSvgSize}`}>
                        <rect x="2" y="10" width="20" height="10" rx="2" />
                        <path d="M6 10V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" />
                      </svg>
                    </div>
                  </div>
                );
              })}
            </div>

            {role === 'receptionist' && isAvailable ? (
              <span className="text-[8.5px] sm:text-[10px] text-[#cca43b] font-black hover:underline flex items-center gap-0.5 animate-pulse shrink-0">
                تسكين
              </span>
            ) : (
              <span className="text-[8.5px] sm:text-[10px] text-slate-450 dark:text-slate-550 font-extrabold shrink-0">
                {isAvailable ? "متاح ✓" : "كامل ✕"}
              </span>
            )}
          </div>
        )}
      </motion.div>
    );
  };

  const renderShowerCard = (shower: ShowerUnit) => {
    const isOccupied = shower.status === 'occupied';
    const isAvailable = shower.status === 'available';
    const isDirty = shower.status === 'dirty';
    const isReserved = shower.status === 'reserved';
    const isOutOfOrder = shower.status === 'out_of_order';

    let minutesLeft = 0;
    let isOverdue = false;
    let overdueMinutes = 0;

    if (isOccupied && shower.expectedEndTime) {
      const diffMs = shower.expectedEndTime - nowTs;
      if (diffMs > 0) {
        minutesLeft = Math.ceil(diffMs / (1000 * 60));
      } else {
        isOverdue = true;
        overdueMinutes = Math.abs(Math.floor(diffMs / (1000 * 60)));
      }
    }

    const enable3D = pageConfigs?.rooms?.enable3DShadows !== false;
    let border3DClass = "";
    let accentColorClass = "";
    let badgeBg = "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20";
    let statusText = "متاح للخدمة";
    let cardColor = "bg-white dark:bg-[#0c101d] hover:bg-slate-50 dark:hover:bg-[#111628]";

    if (isOccupied) {
      if (isOverdue) {
        border3DClass = enable3D
          ? "border-b-[6px] border-b-rose-600 dark:border-b-rose-500 shadow-[0_0_15px_rgba(244,63,94,0.35)] hover:shadow-[0_0_22px_rgba(244,63,94,0.5)] ring-2 ring-rose-500/35"
          : "border border-rose-500 shadow-sm";
        accentColorClass = "text-rose-600 dark:text-rose-450 animate-pulse";
        badgeBg = "bg-rose-500 text-white font-black animate-pulse";
        statusText = `تجاوز الوقت (+${overdueMinutes}د)`;
        cardColor = "bg-rose-500/5 dark:bg-rose-950/10 hover:bg-rose-500/10";
      } else {
        border3DClass = enable3D
          ? "border-b-[6px] border-b-cyan-600 dark:border-b-cyan-500 shadow-[0_12px_24px_rgba(6,182,212,0.08)] hover:shadow-[0_18px_32px_rgba(6,182,212,0.18)]"
          : "border border-slate-200 dark:border-slate-800 shadow-sm";
        accentColorClass = "group-hover:text-cyan-500 text-cyan-600 dark:text-cyan-400";
        badgeBg = "bg-cyan-500 text-slate-950 font-black";
        statusText = `مشغول (${minutesLeft}د متبقية)`;
        cardColor = "bg-cyan-500/5 dark:bg-cyan-950/15 hover:bg-cyan-500/10";
      }
    } else if (isDirty) {
      border3DClass = enable3D
        ? "border-b-[6px] border-b-orange-600 dark:border-b-orange-500 shadow-[0_12px_24px_rgba(249,115,22,0.08)] hover:shadow-[0_18px_32px_rgba(249,115,22,0.18)]"
        : "border border-slate-200 dark:border-slate-800 shadow-sm";
      accentColorClass = "group-hover:text-orange-500 text-orange-600 dark:text-orange-400";
      badgeBg = "bg-orange-500/15 text-orange-600 dark:text-orange-400 border-orange-500/30";
      statusText = "غير نظيف";
      cardColor = "bg-orange-500/5 dark:bg-orange-950/15";
    } else if (isReserved) {
      border3DClass = enable3D
        ? "border-b-[6px] border-b-purple-600 dark:border-b-purple-500 shadow-[0_12px_24px_rgba(168,85,247,0.08)] hover:shadow-[0_18px_32px_rgba(168,85,247,0.18)]"
        : "border border-slate-200 dark:border-slate-800 shadow-sm";
      accentColorClass = "group-hover:text-purple-500 text-purple-600 dark:text-purple-400";
      badgeBg = "bg-purple-500/15 text-purple-600 dark:text-purple-400 border-purple-500/30";
      statusText = "محجوز";
      cardColor = "bg-purple-500/5 dark:bg-purple-950/15";
    } else if (isOutOfOrder) {
      border3DClass = enable3D
        ? "border-b-[6px] border-b-rose-700 dark:border-b-rose-500 shadow-[0_12px_24px_rgba(239,68,68,0.05)] hover:shadow-[0_18px_32px_rgba(239,68,68,0.12)]"
        : "border border-slate-200 dark:border-slate-800 shadow-sm";
      accentColorClass = "group-hover:text-rose-500 text-rose-600 dark:text-rose-400";
      badgeBg = "bg-rose-500/15 text-rose-600 dark:text-rose-400 border-rose-500/30";
      statusText = "معطل / صيانة";
      cardColor = "bg-rose-500/5 dark:bg-rose-950/15";
    } else {
      border3DClass = enable3D
        ? "border-b-[6px] border-b-cyan-600 dark:border-b-cyan-500 shadow-[0_12px_24px_rgba(6,182,212,0.08)] hover:shadow-[0_18px_32px_rgba(6,182,212,0.18)]"
        : "border border-slate-200 dark:border-slate-800 shadow-sm";
      accentColorClass = "group-hover:text-cyan-500 text-cyan-600 dark:text-cyan-400";
      cardColor = "bg-emerald-500/5 dark:bg-emerald-950/10 hover:bg-emerald-500/10";
    }

    const displayShowerName = shower.name.replace(/^(الدوش|دوش)\s*/i, '').trim() || shower.name;

    return (
      <motion.div
        key={shower.id}
        whileHover={{ scale: 1.02, y: -4 }}
        whileTap={{ scale: 0.98 }}
        transition={{ type: "spring", stiffness: 380, damping: 20 }}
        onClick={() => {
          if (role !== 'receptionist') return;
          if (statusEditingShowerId === shower.id) return;
          setStatusEditingShowerId(shower.id);
        }}
        className={`p-2.5 sm:p-3.5 md:p-[14px] ${xlCardPadding} rounded-2xl border text-right flex flex-col justify-between min-h-[145px] sm:min-h-[160px] xl:min-h-[145px] h-auto relative select-none group transition-all duration-300 ${cardColor} ${border3DClass} cursor-pointer`}
        title="انقر لتعديل حالة الدوش يدوياً"
      >
        {/* Gloss layer */}
        {pageConfigs?.rooms?.showCardGloss !== false && (
          <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.06] to-transparent pointer-events-none rounded-t-2xl"></div>
        )}

        {/* SHOWER STATUS ADJUSTER OVERLAY MENU */}
        {statusEditingShowerId === shower.id && (
          <div 
            onClick={(e) => e.stopPropagation()}
            className="absolute inset-0 bg-slate-50 dark:bg-slate-900 rounded-2xl p-2.5 flex flex-col justify-between z-40 pointer-events-auto animate-in fade-in zoom-in-95 duration-150 shadow-2xl border-2 border-slate-300 dark:border-[#cca43b]"
          >
            <div className="flex justify-between items-center pb-1.5 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <span className="text-[11px] sm:text-[12px] font-black text-slate-900 dark:text-amber-400 flex items-center gap-1 font-sans">
                تعديل حالة {displayShowerName}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setStatusEditingShowerId(null);
                }}
                className="text-[12px] text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 font-black px-2 py-0.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                title="إغلاق القائمة"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-1 pt-1.5 scrollbar-none flex-1 overflow-y-auto">
              {(['available', 'occupied', 'reserved', 'out_of_order', 'dirty'] as ShowerStatusValue[]).map(st => {
                const sConf = STATUS_CONFIGS[st] || { label: st, icon: Droplets };
                const isCurrent = shower.status === st;
                const Icon = sConf.icon || Droplets;
                
                let btnStyle = '';
                let iconColor = '';
                
                if (st === 'available') {
                  btnStyle = isCurrent 
                    ? 'bg-emerald-100 dark:bg-[#07301e] text-emerald-950 dark:text-emerald-50 border-2 border-emerald-600 dark:border-emerald-400 font-extrabold ring-2 ring-emerald-500/30' 
                    : 'bg-emerald-50/95 hover:bg-emerald-100 dark:bg-[#042014]/65 dark:hover:bg-[#062c1c] text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-600/40';
                  iconColor = 'text-emerald-600 dark:text-emerald-400';
                } else if (st === 'occupied') {
                  btnStyle = isCurrent 
                    ? 'bg-cyan-100 dark:bg-[#083344] text-cyan-950 dark:text-cyan-50 border-2 border-cyan-600 dark:border-cyan-400 font-extrabold ring-2 ring-cyan-500/30' 
                    : 'bg-cyan-50/95 hover:bg-cyan-100 dark:bg-[#082f49]/65 dark:hover:bg-[#0e4a6e] text-cyan-900 dark:text-cyan-200 border border-cyan-300 dark:border-cyan-600/40';
                  iconColor = 'text-cyan-600 dark:text-cyan-400';
                } else if (st === 'reserved') {
                  btnStyle = isCurrent 
                    ? 'bg-purple-100 dark:bg-[#3b0764] text-purple-950 dark:text-purple-50 border-2 border-purple-600 dark:border-purple-400 font-extrabold ring-2 ring-purple-500/30' 
                    : 'bg-purple-50/95 hover:bg-purple-100 dark:bg-[#2e1065]/65 dark:hover:bg-[#3b0764] text-purple-900 dark:text-purple-200 border border-purple-300 dark:border-purple-600/40';
                  iconColor = 'text-purple-600 dark:text-purple-400';
                } else if (st === 'out_of_order') {
                  btnStyle = isCurrent 
                    ? 'bg-rose-100 dark:bg-[#47121b] text-rose-950 dark:text-rose-50 border-2 border-rose-600 dark:border-rose-450 font-extrabold ring-2 ring-rose-500/30' 
                    : 'bg-rose-50/95 hover:bg-rose-100 dark:bg-[#280a0f]/65 dark:hover:bg-[#3b0f16] text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-600/40';
                  iconColor = 'text-rose-600 dark:text-rose-400';
                } else if (st === 'dirty') {
                  btnStyle = isCurrent 
                    ? 'bg-orange-100 dark:bg-[#3d1a04] text-orange-950 dark:text-orange-50 border-2 border-orange-600 dark:border-orange-400 font-extrabold ring-2 ring-orange-500/30' 
                    : 'bg-orange-50/95 hover:bg-orange-100 dark:bg-[#200d02]/65 dark:hover:bg-[#301403] text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-600/40';
                  iconColor = 'text-orange-600 dark:text-orange-400';
                }

                return (
                  <button
                    key={st}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleUpdateSingleShowerStatus(shower.id, st);
                      setStatusEditingShowerId(null);
                    }}
                    className={`flex items-center justify-between w-full py-1.5 px-2.5 rounded-xl transition-all text-[10px] sm:text-[11px] font-black text-right cursor-pointer ${btnStyle} ${
                      isCurrent ? 'scale-[1.02] shadow-sm' : 'hover:scale-[1.01]'
                    }`}
                  >
                    <span className="font-extrabold flex items-center gap-1">
                      {sConf.label}
                      {isCurrent && <span className="text-[9px] text-slate-500 dark:text-slate-400">(الحالية)</span>}
                    </span>
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${iconColor}`} />
                  </button>
                );
              })}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setStatusEditingShowerId(null);
                  openShowerRentModal(shower);
                }}
                className="mt-1 flex items-center justify-center gap-1.5 w-full py-1.5 px-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white transition-all text-[10px] sm:text-[11px] font-black cursor-pointer shadow-sm active:scale-95 shrink-0"
              >
                <Droplets className="w-3.5 h-3.5" />
                <span>تأجير واستخدام الدوش</span>
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-between items-start w-full [transform:preserve-3d]">
          <div className="[transform:translateZ(20px)] text-right">
            <div className="flex items-center gap-1 justify-end">
              <span 
                className={`w-2 h-2 rounded-full ${isOccupied ? 'bg-cyan-500 border border-cyan-400 animate-pulse' : 'bg-emerald-500 border border-emerald-400'} inline-block shadow-sm shrink-0`} 
                title={isOccupied ? "دوش مشغول حالياً" : "دوش متاح للخدمة"}
              />
              <span className="text-[8px] sm:text-[9.5px] font-black text-slate-450 dark:text-slate-550 block">مرفق دوش</span>
            </div>
            <div className={`text-base sm:text-lg md:text-xl ${xlRoomNumberText} font-black font-sans leading-none mt-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)] ${accentColorClass}`}>
              {displayShowerName}
            </div>
          </div>

          <div className="flex flex-col items-end gap-1.5 [transform:translateZ(15px)] text-right">
            <div className="flex items-center gap-1 flex-wrap justify-end">
              <button
                type="button"
                onClick={(e) => {
                  if (role !== 'receptionist') return;
                  e.stopPropagation();
                  setStatusEditingShowerId(statusEditingShowerId === shower.id ? null : shower.id);
                }}
                className={`text-[8px] sm:text-[9px] font-black px-1.5 py-0.5 rounded border shadow-sm transition-all ${badgeBg} hover:brightness-110 cursor-pointer`}
                title="تغيير حالة الدوش يدوياً"
              >
                {statusText}
              </button>
              {role === 'receptionist' && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setStatusEditingShowerId(statusEditingShowerId === shower.id ? null : shower.id);
                  }}
                  className="p-1 rounded-lg text-slate-450 dark:text-slate-550 hover:text-[#cca43b] hover:bg-slate-200 dark:hover:bg-slate-800 transition-all border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-black/5 dark:bg-black/20 cursor-pointer"
                  title="تغيير حالة الدوش يدوياً"
                >
                  <Edit className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="text-[7.5px] sm:text-[8.5px] text-slate-400 dark:text-slate-500 font-bold [transform:translateZ(10px)] text-right">
          {shower.floorName || `الطابق ${shower.floor}`}
        </div>

        {/* Unified Gold Decorative Divider Line */}
        <div className="flex justify-center items-center gap-1.5 my-1 [transform:translateZ(10px)]">
          <div className="w-8 sm:w-14 h-[1.5px] bg-gradient-to-r from-transparent via-[#cca43b]/35 to-transparent"></div>
          <div className="absolute w-1.5 h-1.5 bg-[#cca43b] rotate-45 opacity-75 group-hover:rotate-180 group-hover:scale-125 transition-all duration-700 pointer-events-none"></div>
          <div className="w-8 sm:w-14 h-[1.5px] bg-gradient-to-r from-transparent via-[#cca43b]/35 to-transparent"></div>
        </div>

        <div className="space-y-1 my-0.5 [transform:translateZ(15px)]">
          {isOccupied ? (
            <div className="bg-cyan-500/5 dark:bg-cyan-950/30 p-1.5 rounded-xl border border-cyan-500/10 space-y-1">
              <div className="flex justify-between items-center text-[8px] xs:text-[9px] sm:text-[10px] md:text-[11px]">
                <span className="text-slate-500 dark:text-slate-400 font-extrabold shrink-0">المستحم:</span>
                <span className="font-black text-cyan-800 dark:text-cyan-300 truncate max-w-[95px] sm:max-w-[120px]">
                  {shower.currentGuestName || 'مستخدم الدوش'}
                </span>
              </div>
              <div className="flex justify-between items-center text-[7.5px] xs:text-[8.5px] sm:text-[9.5px] md:text-[10px]">
                <span className="text-slate-500 dark:text-slate-400 font-bold shrink-0">الموقع:</span>
                <span className="font-bold text-slate-700 dark:text-slate-300 font-mono truncate max-w-[90px]">
                  {shower.currentRoomNumber || 'زائر مباشر'}
                </span>
              </div>
              <div className="pt-0.5">
                <div className="flex justify-between text-[7.5px] xs:text-[8.5px] sm:text-[9px] md:text-[10px] font-mono font-bold mb-0.5 text-slate-500">
                  <span>{isOverdue ? `تجاوز ${overdueMinutes}د` : `متبقي ${minutesLeft}د`}</span>
                  <span>{shower.rentalPrice || 200}د.ج ({shower.durationMinutes}د)</span>
                </div>
                <div className="w-full h-1 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-500 ${
                      isOverdue ? 'bg-rose-500' : minutesLeft <= 5 ? 'bg-amber-500' : 'bg-cyan-500'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(0, (minutesLeft / (shower.durationMinutes || 30)) * 100))}%`
                    }}
                  />
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-50/80 dark:bg-slate-900/60 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-0.5 text-right">
              <div className="flex justify-between items-center text-[7.5px] sm:text-[8.5px] gap-1">
                <span className="text-slate-500 dark:text-slate-400 font-bold shrink-0">سعر الخدمة:</span>
                <span className="font-black text-slate-800 dark:text-slate-200 font-mono text-[8px] sm:text-[9px] truncate">
                  {shower.rentalPrice || 200} د.ج
                </span>
              </div>
              <div className="flex justify-between items-center text-[7.5px] sm:text-[8.5px] gap-1">
                <span className="text-slate-500 dark:text-slate-400 font-bold shrink-0">المدة المتاحة:</span>
                <span className="font-black text-slate-800 dark:text-slate-200 font-mono text-[8px] sm:text-[9px] truncate">
                  {shower.durationMinutes || 30} دقيقة
                </span>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-1 mt-0.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80 w-full justify-between [transform:translateZ(20px)]">
          <div className="flex items-center gap-1">
            <div className="p-1 rounded-md bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20">
              <ShowerHead className="w-3.5 h-3.5" />
            </div>
          </div>

          {role === 'receptionist' ? (
            isAvailable ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openShowerRentModal(shower);
                }}
                className="px-2.5 py-1 text-[9px] sm:text-[10px] bg-cyan-600 hover:bg-cyan-700 text-white font-black rounded-lg shadow-sm flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
              >
                <Droplets className="w-3 h-3" />
                <span>تأجير الدوش</span>
              </button>
            ) : isOccupied ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpdateSingleShowerStatus(shower.id, 'dirty', 'تم إنهاء الجلسة ويحتاج تنظيف');
                }}
                className="px-2.5 py-1 text-[9px] sm:text-[10px] bg-amber-600 hover:bg-amber-700 text-white font-black rounded-lg shadow-sm flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
              >
                <CheckSquare className="w-3 h-3" />
                <span>إنهاء الجلسة</span>
              </button>
            ) : isDirty ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpdateSingleShowerStatus(shower.id, 'available', 'تم التنظيف والغسيل');
                }}
                className="px-2.5 py-1 text-[9px] sm:text-[10px] bg-emerald-600 hover:bg-emerald-700 text-white font-black rounded-lg shadow-sm flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
              >
                <CheckCircle2 className="w-3 h-3" />
                <span>تنظيف</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpdateSingleShowerStatus(shower.id, 'available', 'تم الإصلاح');
                }}
                className="px-2.5 py-1 text-[9px] sm:text-[10px] bg-slate-700 hover:bg-slate-800 text-white font-black rounded-lg shadow-sm shrink-0 cursor-pointer transition-all active:scale-95"
              >
                تفعيل
              </button>
            )
          ) : (
            <span className="text-[8.5px] sm:text-[10px] text-slate-450 dark:text-slate-550 font-extrabold shrink-0">
              {isAvailable ? "متاح ✓" : "غير متاح ✕"}
            </span>
          )}
        </div>
      </motion.div>
    );
  };

  const renderFloorItems = (floor: { id: string; name: string }) => {
    const floorRooms = roomsByFloorGroups[floor.id] || [];
    const floorShowers = showers.filter(s => String(s.floor) === String(floor.id));
    const items: React.ReactNode[] = [];
    const renderedShowerIds = new Set<string>();

    floorRooms.forEach(room => {
      if (room.type === 'دوش' || room.id.startsWith('D-') || room.id.startsWith('دوش')) {
        const matchedShower = floorShowers.find(s => s.id === room.id || s.name === room.id) || {
          id: room.id,
          name: room.id.includes('دوش') ? room.id : `دوش ${room.id}`,
          floor: floor.id,
          floorName: floor.name,
          rentalPrice: 200,
          durationMinutes: 30,
          status: 'available' as const
        };
        renderedShowerIds.add(matchedShower.id);
        if (facilityTypeFilter !== 'rooms') {
          items.push(renderShowerCard(matchedShower));
        }
      } else {
        if (facilityTypeFilter !== 'showers') {
          items.push(renderRoomCard(room));
        }
      }
    });

    // Append remaining floor showers not matched by room card ID
    if (facilityTypeFilter !== 'rooms') {
      floorShowers.forEach(sh => {
        if (!renderedShowerIds.has(sh.id)) {
          items.push(renderShowerCard(sh));
        }
      });
    }

    return items;
  };

  return (
    <div className="max-w-full mx-auto space-y-6 animate-in fade-in duration-500 text-right select-none" dir="rtl">
      
      {/* Excel sync and backup boards completely removed */}

      {viewMode === 'circular' ? (
        <ParliamentRoomsView
          guests={guests}
          roomStatuses={roomStatuses}
          onUpdateRoomStatus={onUpdateRoomStatus}
          onNavigateToForm={onNavigateToForm}
          onSelectRoomGlobal={onSelectRoomGlobal}
          role={role}
          hotelSettings={hotelSettings}
          onUpdateGuest={onUpdateGuest}
        />
      ) : (
        /* SECTION 2: INTERACTIVE FILTERS & ROOM CARDS GRID */
        <div className="bg-white dark:bg-[#0c101d] border border-slate-200 dark:border-slate-850 p-6 rounded-3xl shadow-xl space-y-6">
        
        {/* FILTERS & LEGEND CONTAINER FOR ROOMS & SHOWERS */}
        {pageConfigs?.rooms?.hideStatusBanner !== true && (
        <div className="space-y-4">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 pb-4 border-b border-slate-150 dark:border-slate-800">
            <div className="flex items-center justify-between md:justify-start gap-3 w-full md:w-auto">
              <h3 className="font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <span className="w-2.5 h-2.5 bg-[#cca43b] rounded-full"></span>
                <span>مخطط الغرف والدوشات والتحكم في الاستيعاب</span>
                <span className="text-[10px] bg-amber-500/15 text-amber-700 dark:text-amber-300 font-mono px-2 py-0.5 rounded-full font-bold">
                  {HOTEL_ROOMS_DYNAMIC.length} غرفة + {showers.length} دوش
                </span>
              </h3>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleFloorFilter}
                  className={`px-3 py-1.5 rounded-xl border text-[10px] font-black cursor-pointer transition-all flex items-center gap-1 active:scale-95 ${
                    showFloorFilter
                      ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200/50'
                      : 'bg-gradient-to-r from-amber-500 to-[#cca43b] text-slate-950 border-amber-400 font-extrabold shadow-md scale-102 animate-pulse'
                  }`}
                  title={showFloorFilter ? "إخفاء لوحة تصنيف وفرز الطوابق لزيادة مساحة العرض" : "عرض لوحة تصنيف وفرز الطوابق"}
                >
                  {showFloorFilter ? (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>إخفاء الفرز</span>
                    </>
                  ) : (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>عرض الفرز</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Interactive filter badges */}
            <div className="flex flex-wrap gap-2 text-[10px]">
              <button
                type="button"
                onClick={() => setCapacityFilter('all')}
                className={`px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'all'
                    ? 'bg-gradient-to-br from-[#121929] to-[#04060b] text-white border-[#cca43b] font-black shadow-md scale-102'
                    : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-850 text-slate-600 dark:text-slate-400 hover:bg-slate-200/50'
                }`}
              >
                عرض الكل: ({HOTEL_ROOMS_DYNAMIC.length})
              </button>

              <button
                type="button"
                onClick={() => setCapacityFilter(prev => prev === 'ready' ? 'all' : 'ready')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'ready'
                    ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-black shadow-md scale-102'
                    : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-100 dark:border-emerald-900/30 text-emerald-600 dark:text-emerald-400 font-bold hover:bg-emerald-100/50'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${capacityFilter === 'ready' ? 'bg-slate-950' : 'bg-emerald-500'}`}></span>
                <span>جاهزة فورا: ({readyRoomsCount})</span>
              </button>
              
              <button
                type="button"
                onClick={() => setCapacityFilter(prev => prev === 'occupied' ? 'all' : 'occupied')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'occupied'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 font-black shadow-md scale-102'
                    : 'bg-amber-50 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/30 text-amber-600 dark:text-amber-400 font-bold hover:bg-amber-100/50'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${capacityFilter === 'occupied' ? 'bg-slate-950' : 'bg-amber-500'}`}></span>
                <span>مأهولة (جزئي): ({occupiedRoomsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setCapacityFilter(prev => prev === 'full' ? 'all' : 'full')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'full'
                    ? 'bg-indigo-500 text-white border-indigo-400 font-black shadow-md scale-102'
                    : 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-100 dark:border-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-bold hover:bg-indigo-100/50'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${capacityFilter === 'full' ? 'bg-white' : 'bg-indigo-500'}`}></span>
                <span>مكتملة (6/6): ({fullRoomsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setCapacityFilter(prev => prev === 'reserved' ? 'all' : 'reserved')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'reserved'
                    ? 'bg-[#cca43b] text-slate-950 border-[#cca43b] font-black shadow-md scale-102'
                    : 'bg-amber-50 dark:bg-amber-950/20 border-amber-100 dark:border-amber-900/30 text-amber-600 dark:text-amber-400 font-bold hover:bg-amber-100/50'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${capacityFilter === 'reserved' ? 'bg-slate-950' : 'bg-[#cca43b]'}`}></span>
                <span>محجوزة: ({reservedRoomsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setCapacityFilter(prev => prev === 'dirty' ? 'all' : 'dirty')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'dirty'
                    ? 'bg-orange-500 text-white border-orange-400 font-black shadow-md scale-102'
                    : 'bg-orange-50 dark:bg-orange-950/20 border-orange-100 dark:border-orange-900/30 text-orange-600 dark:text-orange-400 font-bold hover:bg-orange-100/50'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${capacityFilter === 'dirty' ? 'bg-white' : 'bg-orange-500'}`}></span>
                <span>غير نظيفة: ({dirtyRoomsCount})</span>
              </button>

              <button
                type="button"
                onClick={() => setCapacityFilter(prev => prev === 'out_of_order' ? 'all' : 'out_of_order')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border transition-all cursor-pointer select-none active:scale-95 ${
                  capacityFilter === 'out_of_order'
                    ? 'bg-rose-500 text-white border-rose-400 font-black shadow-md scale-102'
                    : 'bg-rose-50 dark:bg-rose-950/20 border-rose-100 dark:border-rose-900/30 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-100/50'
                }`}
              >
                <span className={`w-1.5 h-1.5 rounded-full ${capacityFilter === 'out_of_order' ? 'bg-white' : 'bg-rose-500'}`}></span>
                <span>خارج الخدمة: ({outOfOrderRoomsCount})</span>
              </button>
            </div>
          </div>

          <div className="space-y-6 animate-fadeIn">

        {/* Dynamic Floor Navigation & Grouping Panels */}
        {showFloorFilter && (
          <div className="bg-slate-50/70 dark:bg-slate-900/40 p-4 rounded-3xl border border-slate-200/60 dark:border-slate-850 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-[#cca43b]" />
                <div className="text-right">
                  <span className="text-[11px] font-black text-slate-700 dark:text-amber-400 block pb-0.5">فرز وتصنيف الغرف حسب غرف المرقد والطوابق</span>
                </div>
              </div>

              {/* Group by Floor Toggle Button */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setIsGroupedByFloor(!isGroupedByFloor)}
                  className={`px-3 py-1.5 rounded-xl border text-[10px] font-black cursor-pointer transition-all flex items-center gap-1.5 active:scale-95 ${
                    isGroupedByFloor
                      ? 'bg-[#cca43b]/10 text-[#cca43b] border-[#cca43b]/30'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-700 border-slate-200 dark:border-slate-850'
                  }`}
                >
                  <span>{isGroupedByFloor ? 'عرض مقسم حسب الطوابق' : 'عرض كل الغرف معاً'}</span>
                </button>
              </div>
            </div>

            {/* Dynamic Floor Selector Tabs Grid */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedFloorTab('all')}
                className={`px-3 py-2 rounded-xl text-[10px] font-black transition-all cursor-pointer border select-none active:scale-95 ${
                  selectedFloorTab === 'all'
                    ? 'bg-gradient-to-br from-[#121929] to-[#04060b] text-white border-[#cca43b] shadow-md'
                    : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-650 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                }`}
              >
                كافة الطوابق ({filteredRooms.length} غرف مفلترة)
              </button>

              {floorsList.map((floor) => {
                const floorRoomsCount = HOTEL_ROOMS_DYNAMIC.filter(r => (r.floor || '1') === floor.id).length;
                const activeOnFloorCount = HOTEL_ROOMS_DYNAMIC.filter(r => {
                  if ((r.floor || '1') !== floor.id) return false;
                  return (activeGuestsByRoom[r.id]?.length || 0) > 0;
                }).length;

                return (
                  <button
                    key={floor.id}
                    type="button"
                    onClick={() => setSelectedFloorTab(floor.id)}
                    className={`px-3 py-2 rounded-xl text-[10px] font-black transition-all cursor-pointer border select-none active:scale-95 flex items-center gap-1 ${
                      selectedFloorTab === floor.id
                        ? 'bg-[#cca43b] text-slate-950 border-[#cca43b] font-black shadow-md'
                        : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-850 text-slate-650 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-900'
                    }`}
                  >
                    <span>{floor.name}</span>
                    <span className="text-[8.5px] opacity-75 font-mono">({activeOnFloorCount}/{floorRoomsCount})</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* ROOM CARDS & SHOWER CARDS CONTAINER WITH UNIFIED MULTI-FLOOR ARCHITECTURE */}
        {isGroupedByFloor ? (
          <div className="space-y-8">
            {floorsList
              .filter(floor => {
                if (selectedFloorTab !== 'all' && selectedFloorTab !== floor.id) return false;
                const floorRooms = roomsByFloorGroups[floor.id] || [];
                const floorShowers = showers.filter(s => String(s.floor) === String(floor.id));
                if (facilityTypeFilter === 'rooms') return floorRooms.length > 0;
                if (facilityTypeFilter === 'showers') return floorShowers.length > 0;
                return floorRooms.length > 0 || floorShowers.length > 0;
              })
              .map(floor => {
                const floorRooms = roomsByFloorGroups[floor.id] || [];
                const floorShowers = showers.filter(s => String(s.floor) === String(floor.id));

                // Calculate Category / Room Type counts for this floor
                const categoryCounts: Record<string, number> = {};
                floorRooms.forEach(r => {
                  const type = r.type || 'غرفة زوجية';
                  categoryCounts[type] = (categoryCounts[type] || 0) + 1;
                });
                if (floorShowers.length > 0 && !categoryCounts['دوش']) {
                  categoryCounts['دوش'] = floorShowers.length;
                }

                const occupiedOnFloor = floorRooms.filter(r => (activeGuestsByRoom[r.id]?.length || 0) > 0).length;
                const vacantOnFloor = floorRooms.length - occupiedOnFloor;
                const occupiedShowers = floorShowers.filter(s => s.status === 'occupied').length;

                return (
                  <div key={floor.id} className="space-y-4 border-b border-slate-150/60 dark:border-slate-850/60 pb-6 last:border-none last:pb-0 font-sans" dir="rtl">
                    {/* Floor Header Badge & Room Categories Breakdown */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 border-r-4 border-amber-500 pr-3.5 text-right">
                      <div className="space-y-1">
                        <h4 className="text-xs sm:text-sm font-black text-slate-900 dark:text-amber-400 flex items-center gap-2 flex-wrap">
                          <span>{floor.name}</span>
                          <span className="text-[9px] bg-slate-150 dark:bg-slate-900 text-slate-650 dark:text-slate-400 font-extrabold px-1.5 py-0.5 rounded font-mono">
                            {floorRooms.length} غرف {floorShowers.length > 0 ? `+ ${floorShowers.length} دوش` : ''}
                          </span>
                        </h4>

                        {/* Category Breakdown Badges (e.g., 2 غرف فردية / 2 غرف زوجية / 3 دوش / 4 غرف ثلاثية) */}
                        <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                          {Object.entries(categoryCounts).map(([cat, cnt]) => (
                            <span
                              key={cat}
                              className={`text-[9.5px] font-black px-2 py-0.5 rounded-md border ${
                                cat === 'دوش'
                                  ? 'bg-cyan-500/10 text-cyan-700 dark:text-cyan-300 border-cyan-500/20'
                                  : 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20'
                              }`}
                            >
                              {cnt} {cat}
                            </span>
                          ))}
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2 text-[8px] sm:text-[9.5px] flex-wrap">
                        <span className="bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-black px-2 py-0.5 rounded-lg border border-emerald-500/10">
                          شاغرة: {vacantOnFloor}
                        </span>
                        <span className="bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-black px-2 py-0.5 rounded-lg border border-indigo-500/10">
                          مأهولة: {occupiedOnFloor}
                        </span>
                        {floorShowers.length > 0 && (
                          <span className="bg-cyan-500/10 text-cyan-600 dark:text-cyan-400 font-black px-2 py-0.5 rounded-lg border border-cyan-500/10">
                            دوشات: {occupiedShowers}/{floorShowers.length} مشغول
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Floor Rooms + Showers Unified Grid */}
                    <div className={`grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 ${getGridColsClass(roomsPerRow)} gap-3 sm:gap-4 md:gap-4 lg:gap-4.5 [perspective:1200px]`}>
                      {renderFloorItems(floor)}
                    </div>
                  </div>
                );
              })}
          </div>
        ) : (
          /* SINGLE FLAT GRID VIEW WITH MERGED ROOMS & SHOWERS PRESERVING FLOOR ORDER */
          <div className={`grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 ${getGridColsClass(roomsPerRow)} gap-3 sm:gap-4 md:gap-4 lg:gap-4.5 [perspective:1200px]`}>
            {floorsList
              .filter(floor => {
                if (selectedFloorTab !== 'all' && selectedFloorTab !== floor.id) return false;
                const floorRooms = roomsByFloorGroups[floor.id] || [];
                const floorShowers = showers.filter(s => String(s.floor) === String(floor.id));
                if (facilityTypeFilter === 'rooms') return floorRooms.length > 0;
                if (facilityTypeFilter === 'showers') return floorShowers.length > 0;
                return floorRooms.length > 0 || floorShowers.length > 0;
              })
              .flatMap(floor => renderFloorItems(floor))}
          </div>
        )}

        {/* Hidden original mapping container to ensure complete compile safety */}
        <div className="hidden">
          {filteredRooms.map(room => {
            const checkedInGuests = activeGuestsByRoom[room.id] || [];
            const count = checkedInGuests.length;
            
            const currentStatus = getEffectiveRoomStatus(room.id, count, roomStatuses);
            const conf = STATUS_CONFIGS[currentStatus];
            
            let cardColor = conf.cardColor;
            let badgeStyle = conf.badgeStyle;
            const showCount = pageConfigs?.rooms?.showOccupantsCount !== false;
            let statusLabel = showCount ? `${conf.label} (${count}/6)` : conf.label;

            const isAvailable = count < 6;

            // Highly tangible 3D physical borders and shadows reflecting real hotel room status
            const enable3D = pageConfigs?.rooms?.enable3DShadows !== false;
            let border3DClass = "";
            let accentColorClass = "";
            switch (currentStatus) {
              case 'available':
                border3DClass = enable3D
                  ? "border-b-[6px] border-b-emerald-600 dark:border-b-emerald-500 shadow-[0_12px_24px_rgba(16,185,129,0.08)] hover:shadow-[0_18px_32px_rgba(16,185,129,0.18)] dark:hover:shadow-[0_18px_32px_rgba(16,185,129,0.25)]"
                  : "border border-slate-200 dark:border-slate-800 shadow-sm";
                accentColorClass = "group-hover:text-emerald-500 text-emerald-600 dark:text-emerald-400";
                break;
              case 'occupied':
                border3DClass = enable3D
                  ? "border-b-[6px] border-b-indigo-700 dark:border-b-indigo-500 shadow-[0_12px_24px_rgba(99,102,241,0.08)] hover:shadow-[0_18px_32px_rgba(99,102,241,0.18)] dark:hover:shadow-[0_18px_32px_rgba(99,102,241,0.25)]"
                  : "border border-slate-200 dark:border-slate-800 shadow-sm";
                accentColorClass = "group-hover:text-indigo-500 text-indigo-600 dark:text-indigo-400";
                break;
              case 'reserved':
                border3DClass = enable3D
                  ? "border-b-[6px] border-b-[#cca43b] shadow-[0_12px_24px_rgba(204,164,59,0.08)] hover:shadow-[0_18px_32px_rgba(204,164,59,0.18)] dark:hover:shadow-[0_18px_32px_rgba(204,164,59,0.25)]"
                  : "border border-slate-200 dark:border-slate-800 shadow-sm";
                accentColorClass = "group-hover:text-amber-500 text-amber-600 dark:text-amber-400";
                break;
              case 'out_of_order':
                border3DClass = enable3D
                  ? "border-b-[6px] border-b-rose-700 dark:border-b-rose-500 shadow-[0_12px_24px_rgba(239,68,68,0.05)] hover:shadow-[0_18px_32px_rgba(239,68,68,0.12)]"
                  : "border border-slate-200 dark:border-slate-800 shadow-sm";
                accentColorClass = "group-hover:text-rose-500 text-rose-600 dark:text-rose-400";
                break;
              case 'dirty':
                border3DClass = enable3D
                  ? "border-b-[6px] border-b-orange-600 dark:border-b-orange-500 shadow-[0_12px_24px_rgba(249,115,22,0.08)] hover:shadow-[0_18px_32px_rgba(249,115,22,0.18)]"
                  : "border border-slate-200 dark:border-slate-800 shadow-sm";
                accentColorClass = "group-hover:text-orange-500 text-orange-600 dark:text-orange-400";
                break;
            }

            const isInteractive = role === 'receptionist' && (count > 0 || currentStatus === 'dirty' || currentStatus === 'out_of_order' || isPageEnabled('form'));

            return (
              <motion.div
                key={room.id}
                whileHover={isInteractive ? { 
                  scale: 1.03, 
                  y: -8,
                  z: 15,
                } : undefined}
                whileTap={isInteractive ? { 
                  scale: 0.98, 
                  y: 0,
                  z: 0,
                } : undefined}
                transition={{ type: "spring", stiffness: 380, damping: 20 }}
                onClick={() => {
                  if (!isInteractive) return;
                  if (statusEditingRoomId === room.id) return;
                  if (count > 0 || currentStatus === 'dirty' || currentStatus === 'out_of_order' || hotelSettings?.hideQuickRegisterBtn) {
                    setActiveActionsRoomId(room.id);
                  } else {
                    handleQuickRegisterRoom(room.id);
                  }
                }}
                className={`p-3.5 sm:p-5 rounded-2xl border text-right flex flex-col justify-between h-36 sm:h-42 relative select-none group transition-all duration-300 ${cardColor} [transform-style:preserve-3d] ${border3DClass} ${isInteractive ? 'cursor-pointer' : 'cursor-default'}`}
                title={role === 'receptionist' && isInteractive ? `الغرفة ${room.id} - انقر لتسكين نزيل مباشر` : `الغرفة ${room.id}`}
              >
                {/* Gloss layer */}
                {pageConfigs?.rooms?.showCardGloss !== false && (
                  <div className="absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.06] to-transparent pointer-events-none rounded-t-2xl"></div>
                )}

                {/* ROOM STATUS ADJUSTER ICON */}
                {statusEditingRoomId === room.id && (
                  <div 
                    onClick={(e) => e.stopPropagation()}
                    className="absolute inset-0 bg-white dark:bg-slate-900 rounded-xl p-3 flex flex-col justify-between z-20 animate-in fade-in zoom-in-95 duration-150 shadow-2xl border-2 border-slate-300 dark:border-[#cca43b] [transform:translateZ(30px)]"
                  >
                    <div className="flex justify-between items-center pb-1.5 border-b border-slate-200 dark:border-slate-800">
                      <span className="text-[12px] font-black text-slate-900 dark:text-amber-400 flex items-center gap-1 font-sans">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0 animation-pulse" />
                        تعديل حالة الغرفة {room.id}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setStatusEditingRoomId(null);
                        }}
                        className="text-[13px] text-slate-600 hover:text-rose-600 dark:text-slate-300 dark:hover:text-rose-400 font-black px-1.5 py-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="flex flex-col gap-1.5 pt-1.5 scrollbar-none flex-1 overflow-y-auto">
                      {(['available', 'occupied', 'reserved', 'out_of_order', 'dirty'] as RoomStatusValue[]).map(st => {
                        const sConf = STATUS_CONFIGS[st];
                        const isCurrent = currentStatus === st;
                        const Icon = sConf.icon;
                        
                        // Create high-contrast colored styling for each state selection option button
                        let btnStyle = '';
                        let iconColor = '';
                        
                        if (st === 'available') {
                          btnStyle = isCurrent 
                            ? 'bg-emerald-100 dark:bg-[#07301e] text-emerald-950 dark:text-emerald-50 border-2 border-emerald-600 dark:border-emerald-400 font-extrabold ring-2 ring-emerald-500/30' 
                            : 'bg-emerald-50/95 hover:bg-emerald-100 dark:bg-[#042014]/65 dark:hover:bg-[#062c1c] text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-600/40';
                          iconColor = 'text-emerald-600 dark:text-emerald-400';
                        } else if (st === 'occupied') {
                          btnStyle = isCurrent 
                            ? 'bg-indigo-100 dark:bg-[#151c4e] text-indigo-950 dark:text-indigo-50 border-2 border-indigo-600 dark:border-indigo-400 font-extrabold ring-2 ring-indigo-500/30' 
                            : 'bg-indigo-50/95 hover:bg-indigo-100 dark:bg-[#101438]/65 dark:hover:bg-[#161c4c] text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-600/40';
                          iconColor = 'text-indigo-600 dark:text-indigo-400';
                        } else if (st === 'reserved') {
                          btnStyle = isCurrent 
                            ? 'bg-amber-100 dark:bg-[#3d2e0b] text-amber-950 dark:text-amber-50 border-2 border-amber-600 dark:border-amber-400 font-extrabold ring-2 ring-amber-500/30' 
                            : 'bg-amber-50/95 hover:bg-amber-100 dark:bg-[#201804]/65 dark:hover:bg-[#2f2307] text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-600/40';
                          iconColor = 'text-amber-600 dark:text-amber-450';
                        } else if (st === 'out_of_order') {
                          btnStyle = isCurrent 
                            ? 'bg-rose-100 dark:bg-[#47121b] text-rose-950 dark:text-rose-50 border-2 border-rose-600 dark:border-rose-450 font-extrabold ring-2 ring-rose-500/30' 
                            : 'bg-rose-50/95 hover:bg-rose-100 dark:bg-[#280a0f]/65 dark:hover:bg-[#3b0f16] text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-600/40';
                          iconColor = 'text-rose-600 dark:text-rose-400';
                        } else if (st === 'dirty') {
                          btnStyle = isCurrent 
                            ? 'bg-orange-100 dark:bg-[#3d1a04] text-orange-950 dark:text-orange-50 border-2 border-orange-600 dark:border-orange-400 font-extrabold ring-2 ring-orange-500/30' 
                            : 'bg-orange-50/95 hover:bg-orange-100 dark:bg-[#200d02]/65 dark:hover:bg-[#301403] text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-600/40';
                          iconColor = 'text-orange-600 dark:text-orange-400';
                        }

                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpdateRoomStatus(room.id, st);
                              setStatusEditingRoomId(null);
                            }}
                            className={`flex items-center justify-between w-full py-1.5 px-3 rounded-xl transition-all text-[12px] sm:text-xs font-black text-right ${btnStyle} ${
                              isCurrent ? 'scale-[1.02] shadow-sm' : 'hover:scale-[1.01]'
                            }`}
                          >
                            <span className="font-extrabold flex items-center gap-1">
                              {sConf.label}
                              {isCurrent && <span className="text-[10px] text-slate-500 dark:text-slate-400">(الحالية)</span>}
                            </span>
                            <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-between items-start w-full [transform:preserve-3d]">
                  <div className="[transform:translateZ(20px)]">
                    <span className="text-[9px] sm:text-[10px] font-black text-slate-400 dark:text-slate-500 block">غرفة</span>
                    <div className={`text-xl sm:text-2xl font-black font-sans leading-none mt-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.22)] ${accentColorClass}`}>
                      {room.id}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 [transform:translateZ(15px)]">
                    <div className="flex items-center gap-1">
                      <span className={`text-[9px] sm:text-[11px] ${badgeStyle}`}>
                        {statusLabel}
                      </span>
                      {role === 'receptionist' && !hotelSettings?.hideQuickRoomStatusEdit && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setStatusEditingRoomId(room.id);
                          }}
                          className="p-1 rounded-lg text-slate-450 dark:text-slate-500 hover:text-[#cca43b] hover:bg-slate-200 dark:hover:bg-slate-800 transition-all border border-transparent hover:border-slate-300 dark:hover:border-slate-700 bg-black/5 dark:bg-black/20 cursor-pointer"
                          title="تغيير حالة الغرفة يدوياً"
                        >
                          <Edit className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                    {count > 0 && checkedInGuests.slice(0, 1).map(g => {
                      const isPaid = !!g.isPaid;
                      const paidDays = g.paidDays ?? 0;
                      
                      let badgeText = "";
                      let colorClass = "";
                      
                      const hasPeriods = g.selectedPeriods && Object.values(g.selectedPeriods).some((count: any) => count > 0);
                      if (hasPeriods) {
                        const status = getGuestStayStatus(g);
                        const expectedCost = calculateGuestTotalCost(g, hotelSettings).totalCost;
                        const isFullyPaid = (g.paidAmount || 0) >= expectedCost;
                        
                        if (status.isOverdue) {
                          badgeText = "انتهت فترة الإقامة ✕";
                          colorClass = "text-rose-700 bg-rose-50 border-rose-300 dark:text-rose-400 dark:bg-rose-950/40 dark:border-rose-500/30 font-black animate-pulse";
                        } else {
                          badgeText = isFullyPaid 
                            ? `فترات مدفوعة جارية (${status.expectedCheckOutStr})` 
                            : `فترات جارية متبقي دفع (${status.expectedCheckOutStr})`;
                          colorClass = isFullyPaid
                            ? "text-emerald-800 bg-emerald-50 border-emerald-300 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-500/30 font-black"
                            : "text-amber-800 bg-amber-50 border-amber-300 dark:text-amber-300 dark:bg-amber-950/40 dark:border-amber-500/30 font-black animate-pulse";
                        }
                      } else {
                        if (paidDays > 0) {
                          badgeText = `خالص ومسدد (+${paidDays} ليلة)`;
                          colorClass = "text-emerald-800 bg-emerald-50 border-emerald-300 dark:text-emerald-300 dark:bg-emerald-950/40 dark:border-emerald-500/30 font-black";
                        } else if (paidDays < 0) {
                          badgeText = `مستحق السداد (${paidDays} ليلة دين)`;
                          colorClass = "text-rose-700 bg-rose-50 dark:text-rose-400 dark:bg-rose-950/40 border-rose-300 dark:border-rose-500/30 font-black animate-pulse";
                        } else {
                          badgeText = isPaid ? "تم السداد" : "غير مسدد";
                          colorClass = isPaid 
                            ? "text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-300 dark:bg-emerald-950/20 dark:border-emerald-500/20 font-black"
                            : "text-rose-600 bg-rose-500/10 border-rose-500/25 dark:text-rose-400 dark:bg-rose-500/5 dark:border-rose-500/20 font-black";
                        }
                      }

                      return (
                        <div key={g.id} className="flex items-center" onClick={(e) => e.stopPropagation()}>
                          <span 
                            className={`text-[8.5px] font-sans px-2.5 py-0.5 rounded-full border text-center font-extrabold shadow-inner ${colorClass}`}
                            title={isPaid ? "تم تأكيد السداد للغرفة" : "لم يتم تأكيد السداد للغرفة - يجب دفع المستحقات"}
                          >
                            {badgeText}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Separator ornament line */}
                <div className="flex-1 flex items-center justify-center py-1 sm:py-2 relative pointer-events-none [transform:translateZ(10px)]">
                  <div className="w-10 sm:w-16 h-[1.5px] bg-gradient-to-r from-transparent via-[#cca43b]/35 to-transparent"></div>
                  <div className="absolute w-1.5 h-1.5 bg-[#cca43b] rotate-45 opacity-75 group-hover:rotate-180 group-hover:scale-125 transition-all duration-700 pointer-events-none"></div>
                  <div className="w-10 sm:w-16 h-[1.5px] bg-gradient-to-r from-transparent via-[#cca43b]/35 to-transparent"></div>
                </div>

                {/* Compact occupants display configured via Page Settings */}
                {pageConfigs?.rooms?.showOccupantNames && count > 0 && (
                  <div className="text-[7px] sm:text-[7.5px] text-slate-800 dark:text-neutral-200 font-bold tracking-tight text-right w-full mb-1 border-t border-slate-350 dark:border-slate-800 pt-1 border-dashed break-words whitespace-normal leading-tight [transform:translateZ(15px)] bg-black/5 dark:bg-black/30 px-1 py-0.5 rounded">
                    {checkedInGuests.map(g => `${g.firstNameAr}`).join(' • ')}
                  </div>
                )}

                {/* Bed occupancy grid */}
                {(!pageConfigs?.rooms?.hideEmptyBeds || count > 0) && (
                  <div className="flex items-center gap-1 mt-0.5 pt-1.5 border-t border-slate-200/60 dark:border-slate-800/80 w-full justify-between [transform:translateZ(20px)]">
                    <div className="flex gap-1">
                      {[0, 1, 2, 3, 4, 5].map(bedIndex => {
                        const isOccupied = bedIndex < count;
                        const gBooked = isOccupied ? checkedInGuests[bedIndex] : null;
                        const gName = gBooked ? `${gBooked.firstNameAr} ${gBooked.lastNameAr}` : "";
                        const nights = gBooked ? calculateNights(gBooked.checkInDate, gBooked.checkOutDate, undefined, hotelSettings, gBooked.checkInTime) : 0;
                        return (
                          <div key={bedIndex} className="relative font-sans group/bed">
                            {isOccupied && gBooked && (
                              <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 bg-[#cca43b] text-slate-950 font-black text-[7px] px-1 py-0.5 rounded leading-none z-10 scale-85 shadow border border-amber-300/30">
                                {nights}ل
                              </span>
                            )}
                            <div
                              title={isOccupied ? `سرير مأهول: ${gName} (${nights} ليلة)` : 'سرير شاغر ومجهز'}
                              className={`w-3.5 h-3.5 sm:w-4 sm:h-4 rounded-md flex items-center justify-center border transition-all ${
                                isOccupied 
                                  ? 'bg-[#0B3C5D] border-[#cca43b] text-[#cca43b] scale-105 shadow-md' 
                                  : 'bg-transparent border-dashed border-slate-300 dark:border-slate-800 text-slate-400 dark:text-slate-600'
                              }`}
                            >
                              <svg viewBox="0 0 24 24" fill={isOccupied ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.5" className="w-2.5 h-2.5 sm:w-3 sm:h-3">
                                <rect x="2" y="10" width="20" height="10" rx="2" />
                                <path d="M6 10V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v4" />
                              </svg>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {role === 'receptionist' && isAvailable ? (
                      <span className="text-[8px] sm:text-[10px] text-[#cca43b] font-black hover:underline flex items-center gap-0.5 animate-pulse shrink-0">
                        تسكين
                      </span>
                    ) : (
                      <span className="text-[8px] sm:text-[10px] text-slate-450 dark:text-slate-550 font-extrabold shrink-0">
                        {isAvailable ? "متاح ✓" : "كامل ✕"}
                      </span>
                    )}
                  </div>
                )}
              </motion.div>
            );
          })}
        </div>
        </div>
      </div>
      )}
      </div>
      )}

      {/* 24. Quick Room Operations & Fluid Guest Transfer Modal */}
      <AnimatePresence>
        {activeActionsRoomId && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            {/* Dark glass backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => {
                setActiveActionsRoomId(null);
                setTransferringGuest(null);
              }}
              className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm cursor-pointer"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.93, y: 20 }}
              className="relative bg-white dark:bg-slate-950 border-2 border-[#cca43b]/40 dark:border-[#cca43b]/50 rounded-3xl p-6 shadow-3xl max-w-5xl lg:max-w-6xl w-[95vw] h-[92vh] md:h-[85vh] text-right font-sans z-[150] flex flex-col overflow-hidden text-slate-850 dark:text-white"
              dir="rtl"
            >
              {/* Header */}
              <div className="flex justify-between items-center pb-4 border-b border-slate-100 dark:border-slate-900 mb-2 shrink-0">
                <div className="flex items-center gap-2">
                  <LayoutTemplate className="w-5 h-5 text-[#cca43b]" />
                  <div>
                    <h3 className="font-black text-sm text-slate-900 dark:text-white leading-none">إدارة وعمليات الغرفة {activeActionsRoomId}</h3>
                    <span className="text-[10px] text-[#cca43b] font-bold block mt-1">
                      الموقع: {HOTEL_ROOMS_DYNAMIC.find(r => r.id === activeActionsRoomId)?.floorName || 'الطابق الأول والوحيد'}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveActionsRoomId(null);
                    setTransferringGuest(null);
                  }}
                  className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-800 text-slate-400 hover:text-rose-500 hover:bg-rose-500/5 flex items-center justify-center transition-all cursor-pointer font-bold"
                >
                  ✕
                </button>
              </div>

              {/* Scrollable contents in two-column grid on desktop */}
              <div className="flex-1 overflow-hidden flex flex-col md:flex-row gap-6 min-h-0 py-2">
                
                {/* Right Column: Room details & controls (Sidebar) */}
                <div className="w-full md:w-80 shrink-0 flex flex-col gap-4 border-l border-slate-100 dark:border-slate-900 pl-0 md:pl-6 overflow-y-auto pr-1 order-first md:order-last">
                  
                  {/* Room metadata card */}
                  <div className="p-4 rounded-2xl border border-amber-500/20 bg-amber-500/5 relative overflow-hidden text-right shrink-0">
                    <div className="absolute top-0 left-0 bg-[#cca43b]/10 text-[#cca43b] border-r border-b border-[#cca43b]/30 px-3 py-1 rounded-bl-xl text-[10px] font-black">
                      {HOTEL_ROOMS_DYNAMIC.find(r => r.id === activeActionsRoomId)?.type || 'غرفة مريحة'}
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 block">تفاصيل وتصنيف الغرفة</span>
                      <span className="text-xl sm:text-2xl font-black font-sans text-slate-850 dark:text-slate-100 block">غرفة {activeActionsRoomId}</span>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs pt-3 border-t border-slate-300/20">
                      <span className="text-slate-450 dark:text-slate-400 font-bold">الموقع والطابق:</span>
                      <span className="font-black text-[#cca43b]">
                        {HOTEL_ROOMS_DYNAMIC.find(r => r.id === activeActionsRoomId)?.floorName || 'الطابق الأول'}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between text-xs">
                      <span className="text-slate-450 dark:text-slate-400 font-bold">السعة الاستيعابية الحالية:</span>
                      <span className="font-black text-slate-800 dark:text-white">
                        ({activeGuestsByRoom[activeActionsRoomId]?.length || 0} من 6) نزلاء مسجلين
                      </span>
                    </div>
                  </div>



                  {/* Transferring panel */}
                  {transferringGuest && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      className="p-4 rounded-2xl border border-[#cca43b]/40 bg-[#cca43b]/5 space-y-3.5 text-right shrink-0"
                    >
                      <div className="flex justify-between items-center pb-2 border-b border-white/10">
                        <span className="text-xs font-black text-amber-500 flex items-center gap-1.5">
                          نقل النزيل المقيم: {transferringGuest.firstNameAr} {transferringGuest.lastNameAr}
                        </span>
                        <button
                          type="button"
                          onClick={() => setTransferringGuest(null)}
                          className="text-amber-500 hover:text-rose-500 text-xs font-black cursor-pointer"
                        >
                          إلغاء ×
                        </button>
                      </div>

                      <div className="space-y-2.5">
                        <label className="text-[10px] font-black text-slate-500 dark:text-slate-400 block">اختر الغرفة الشاغرة البديلة للنقل فورا:</label>
                        <div className="grid grid-cols-3 gap-1.5 max-h-36 overflow-y-auto p-1 border border-slate-200 dark:border-slate-850 rounded-xl bg-white dark:bg-slate-900">
                          {HOTEL_ROOMS_DYNAMIC.filter(r => r.id !== activeActionsRoomId).map(r => {
                            const occCount = activeGuestsByRoom[r.id]?.length || 0;
                            const roomStat = getEffectiveRoomStatus(r.id, occCount, roomStatuses);
                            const isEligible = occCount < 6 && r.id !== activeActionsRoomId && roomStat !== 'out_of_order' && roomStat !== 'dirty';
                            
                            if (!isEligible) return null;
                            const isSelected = targetTransferRoomId === r.id;

                            return (
                              <button
                                key={r.id}
                                type="button"
                                onClick={() => setTargetTransferRoomId(r.id)}
                                className={`py-1.5 rounded-lg text-[10px] font-black border text-center transition-all cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#cca43b] text-slate-950 border-[#cca43b] shadow font-black scale-103'
                                    : 'bg-slate-50 hover:bg-slate-100 text-slate-700 dark:bg-slate-950 dark:hover:bg-slate-800 dark:text-slate-350 border-slate-200 dark:border-slate-800'
                                }`}
                              >
                                غ {r.id} ({occCount}/6)
                              </button>
                            );
                          })}
                        </div>

                        {targetTransferRoomId && (
                          <div className="pt-2 border-t border-white/5 flex justify-end">
                            <button
                              type="button"
                              onClick={() => handleExecuteTransfer(transferringGuest, targetTransferRoomId)}
                              className="bg-gradient-to-r from-emerald-600 to-[#0b3c5d] hover:from-emerald-700 text-white px-4 py-2 rounded-xl text-xs font-black transition-all shadow cursor-pointer active:scale-97 w-full"
                            >
                              تأكيد النقل المباشر ✓
                            </button>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}

                  {/* Room extra actions */}
                  <div className="p-4 rounded-2xl border border-slate-150 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-900/20 space-y-3 shrink-0">
                    <h4 className="text-xs font-black text-slate-800 dark:text-slate-200">التحكم والإجراءات الإضافية:</h4>
                    <div className="flex flex-col gap-2">
                      {activeGuestsByRoom[activeActionsRoomId]?.length < 6 && isPageEnabled('form') && !hotelSettings?.hideQuickRegisterBtn && (
                        <button
                          type="button"
                          onClick={() => {
                            handleQuickRegisterRoom(activeActionsRoomId);
                            setActiveActionsRoomId(null);
                          }}
                          className="py-2.5 px-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 hover:bg-emerald-500/10 text-emerald-800 dark:text-emerald-400 text-xs font-black text-center flex items-center justify-center gap-1 cursor-pointer w-full transition-colors"
                        >
                          تسجيل نزيل إضافي
                        </button>
                      )}
                      {!hotelSettings?.hideQuickRoomStatusEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusEditingRoomId(activeActionsRoomId);
                            setActiveActionsRoomId(null);
                          }}
                          className="py-2.5 px-3 rounded-xl border border-[#cca43b]/30 bg-[#cca43b]/5 hover:bg-[#cca43b]/10 text-amber-700 dark:text-amber-400 text-xs font-black text-center flex items-center justify-center gap-1 cursor-pointer w-full transition-colors"
                        >
                          تغيير حالة الغرفة يدوياً
                        </button>
                      )}
                    </div>
                  </div>

                </div>

                {/* Left Column: Occupants List with checkout date picker */}
                <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                  <h4 className="text-xs font-black text-[#0b3c5d] dark:text-amber-400 flex items-center gap-1">
                    النزلاء بهذه الغرفة ({activeGuestsByRoom[activeActionsRoomId]?.length || 0}/6):
                  </h4>
                  
                  {(() => {
                    const occupants = activeGuestsByRoom[activeActionsRoomId] || [];
                    if (occupants.length === 0) {
                      return (
                        <div className="p-12 rounded-3xl border border-dashed border-slate-200 dark:border-slate-800 text-center text-slate-400 text-xs font-bold bg-slate-50/50 dark:bg-slate-900/10">
                          الغرفة شاغرة ولا يوجد نزيل مسجّل بداخلها حالياً.
                        </div>
                      );
                    }

                    return (
                      <div className="space-y-6">
                        
                        {/* LIST OF OCCUPANT CARDS (REDUNDANCIES REMOVED & TIDY LAYOUT) */}
                        <div className="space-y-3.5" dir="rtl">
                          {occupants.map((g, index) => {
                            const isPrimary = index === 0;
                            const stayStatus = getGuestStayStatus(g);

                            return (
                              <div 
                                key={g.id} 
                                className={`p-4 rounded-2xl border bg-white dark:bg-slate-900/25 flex flex-col gap-3.5 text-right transition-all shadow-sm ${
                                  stayStatus.isOverdue 
                                    ? 'border-rose-500/60 dark:border-rose-500/40 ring-1 ring-rose-500/20 shadow-rose-500/5 bg-rose-500/[0.02]' 
                                    : 'border-slate-200 dark:border-slate-800 hover:border-amber-500/30'
                                }`} 
                                dir="rtl"
                              >
                                
                                {/* Header / Identity */}
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-2.5 border-b border-slate-100 dark:border-slate-800/60">
                                  <div>
                                    <div className="flex items-center gap-2 justify-start flex-wrap">
                                      <span className="text-sm font-black text-slate-800 dark:text-slate-200">
                                        {g.firstNameAr} {g.lastNameAr}
                                      </span>
                                      <span className={`text-[9px] font-extrabold px-2 py-0.5 rounded-full border ${
                                        index === 0 
                                          ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20' 
                                          : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border-indigo-500/20'
                                      }`}>
                                        {index === 0 ? 'النزيل الأول' : index === 1 ? 'النزيل الثاني' : index === 2 ? 'النزيل الثالث' : index === 3 ? 'النزيل الرابع' : index === 4 ? 'النزيل الخامس' : index === 5 ? 'النزيل السادس' : `النزيل ${index + 1}`}
                                      </span>
                                      
                                      {stayStatus.isOverdue && (
                                        <span className="text-[8px] bg-rose-600 text-white font-extrabold px-2 py-0.5 rounded-full animate-pulse leading-none">
                                          يجب الدفع
                                        </span>
                                      )}
                                    </div>
                                    <span className="text-[10px] text-slate-400 font-bold block mt-1">
                                      {g.idType}: {g.idNumber} | الهاتف: {g.phone || 'غير مسجل'}
                                    </span>
                                  </div>

                                  {/* Quick Info Badges */}
                                  <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400 text-right sm:text-left space-y-0.5 shrink-0">
                                    <div>تاريخ الدخول: <span className="font-mono text-slate-700 dark:text-slate-300 font-black">{g.checkInDate}</span></div>
                                    <div>تاريخ المغادرة المخطط: <span className="font-mono text-slate-700 dark:text-slate-300 font-black">{g.checkOutDate || 'غير محدد'}</span></div>
                                    <div>مغادرة بناء على الدفع: <span className="font-mono text-emerald-600 dark:text-emerald-400 font-black">{stayStatus.expectedCheckOutStr}</span></div>
                                  </div>
                                </div>

                                {/* Blinking alert message inside the guest card if stay period has expired */}
                                {stayStatus.isOverdue && (
                                  <div className="p-3 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-400 rounded-xl text-[11px] font-black leading-relaxed flex items-center gap-2 animate-pulse">
                                    <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0"></span>
                                    <span>تنبيه: انتهت فترة الإقامة المدفوعة للنزيل ({stayStatus.expectedCheckOutStr} {hotelSettings?.defaultCheckOutTime || "12:00"}). يجب عليه دفع المستحقات للتمديد أو تسجيل مغادرة فورية.</span>
                                  </div>
                                )}

                                {/* Individual Payment Status toggle */}
                                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 pt-1 border-b border-slate-100 dark:border-slate-800/60" dir="rtl">
                                  <div className="space-y-0.5 text-right">
                                    <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 block font-sans">حالة السداد والمدفوعات الفردية:</span>
                                    <span className="text-[9px] text-slate-400 block font-bold">تحديد ما إذا كان النزيل قد سدد مستحقاته أم لا</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <span className={`text-[10px] px-3 py-1.5 rounded-xl font-black border text-center transition-all flex items-center gap-1 ${
                                      g.isPaid 
                                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400' 
                                        : 'bg-rose-500/10 border-rose-500/25 text-rose-600 dark:text-rose-450 animate-pulse'
                                    }`}>
                                      {g.isPaid ? "خالص ومسدد بالكامل" : "غير خالص ومستحق السداد"}
                                    </span>

                                    {role === 'receptionist' && (
                                      <button
                                        type="button"
                                        onClick={async () => {
                                          await onUpdateGuest(g.id, { isPaid: !g.isPaid });
                                        }}
                                        className="py-1.5 px-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10 text-amber-700 dark:text-amber-400 text-[10px] font-black transition-colors cursor-pointer"
                                      >
                                        {g.isPaid ? "تغيير لـ غير خالص ✕" : "تغيير لـ خالص ومسدد ✓"}
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {/* ⏰ INTERACTIVE RENTAL PERIODS COUNTER (EXPLICITLY REQUESTED BY USER) */}
                                <div className="p-3 bg-gradient-to-l from-indigo-500/5 via-[#cca43b]/5 to-emerald-500/5 dark:from-indigo-950/20 dark:to-emerald-950/20 rounded-2xl border border-slate-150 dark:border-slate-800 space-y-3.5" dir="rtl">
                                  <div className="flex justify-between items-center pb-2 border-b border-slate-200/50 dark:border-slate-800/80">
                                    <div>
                                      <span className="text-[10.5px] font-black text-slate-800 dark:text-slate-200 block">عداد فترات الإقامة الزمنية والمدفوعة للنزيل:</span>
                                      <span className="text-[9px] text-slate-450 block mt-0.5">تحديث تلقائي للفترات المتتالية لضمان استقرار الحساب المالي</span>
                                    </div>
                                    <div className="flex flex-col items-end gap-1">
                                      <span className="text-[9px] bg-amber-500/15 text-amber-600 dark:text-amber-400 font-extrabold px-2 py-0.5 rounded border border-amber-500/25">عداد فترات مرن ومتتالي</span>
                                      <span className="text-[9.5px] font-black text-slate-700 dark:text-slate-300">
                                        إجمالي الفترات المحجوزة: <span className="text-emerald-600 dark:text-emerald-400 font-mono font-black">{getSequentialLength(g.checkInTime || '08:00', g.selectedPeriods || {}, hotelSettings?.rentalPeriods)}</span>
                                      </span>
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {(() => {
                                      const periodsList = hotelSettings?.rentalPeriods || [
                                        { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
                                        { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
                                        { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
                                      ];
                                      const startingPeriod = getStartingPeriod(g.checkInTime || '08:00', periodsList);

                                      return periodsList.map((p) => {
                                        const currentCount = g.selectedPeriods?.[p.id] ?? 0;
                                        const isStart = p.id === startingPeriod.id;

                                        return (
                                          <div 
                                            key={p.id} 
                                            className={`p-2.5 bg-white dark:bg-slate-950 rounded-xl border flex flex-col justify-between gap-2.5 shadow-sm transition-all duration-200 ${
                                              isStart 
                                                ? 'border-amber-500/80 dark:border-amber-500/60 ring-2 ring-amber-500/10 dark:ring-amber-500/5 bg-amber-500/[0.02] dark:bg-amber-500/[0.01]' 
                                                : 'border-slate-200 dark:border-slate-800'
                                            }`}
                                          >
                                            <div className="text-right space-y-1">
                                              <div className="flex items-center justify-between gap-1">
                                                <span className="text-[10.5px] font-black text-slate-700 dark:text-slate-300 block">{p.name}</span>
                                                {isStart && (
                                                  <span className="text-[7.5px] bg-amber-500 text-white dark:bg-amber-600/95 font-extrabold px-1.5 py-0.5 rounded-full animate-pulse shrink-0">
                                                    فترة الدخول ✓
                                                  </span>
                                                )}
                                              </div>
                                              <span className="text-[8.5px] text-slate-400 font-bold block font-mono">{p.startTime} - {p.endTime}</span>
                                              {isStart && (
                                                <span className="text-[7.5px] text-amber-600 dark:text-amber-400 font-semibold block leading-tight">
                                                  * يبدأ دفع النزيل من هذه الفترة (توقيت دخوله ضمن الحدود مع هامش ساعة)
                                                </span>
                                              )}
                                            </div>

                                            <div className="flex items-center justify-between gap-1.5 bg-slate-50 dark:bg-slate-900 p-1.5 rounded-lg border border-slate-100 dark:border-slate-800">
                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  const nextN = getNextSequentialNForDecrement(
                                                    g.checkInTime || '08:00',
                                                    g.selectedPeriods || {},
                                                    p.id,
                                                    periodsList
                                                  );
                                                  const updatedPeriods = getCountsForSequentialLength(
                                                    g.checkInTime || '08:00',
                                                    nextN,
                                                    periodsList
                                                  );
                                                  await onUpdateGuest(g.id, { selectedPeriods: updatedPeriods });
                                                }}
                                                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-rose-500 hover:text-white dark:hover:bg-rose-600 dark:hover:text-white flex items-center justify-center font-black text-sm shadow-sm active:scale-90 transition-all cursor-pointer"
                                              >
                                                -
                                              </button>
                                              
                                              <span className="text-xs font-black font-mono text-slate-850 dark:text-white">
                                                {currentCount} فترات
                                              </span>

                                              <button
                                                type="button"
                                                onClick={async () => {
                                                  const nextN = getNextSequentialNForIncrement(
                                                    g.checkInTime || '08:00',
                                                    g.selectedPeriods || {},
                                                    p.id,
                                                    periodsList
                                                  );
                                                  const updatedPeriods = getCountsForSequentialLength(
                                                    g.checkInTime || '08:00',
                                                    nextN,
                                                    periodsList
                                                  );
                                                  await onUpdateGuest(g.id, { selectedPeriods: updatedPeriods });
                                                }}
                                                className="w-7 h-7 rounded-lg bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:bg-emerald-500 hover:text-white dark:hover:bg-emerald-600 dark:hover:text-white flex items-center justify-center font-black text-sm shadow-sm active:scale-90 transition-all cursor-pointer"
                                              >
                                                +
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      });
                                    })()}
                                  </div>

                                  {(() => {
                                    const gHasPeriods = g.selectedPeriods && Object.values(g.selectedPeriods as Record<string, number>).some((count: number) => count > 0);
                                    const gPeriodCheckout = gHasPeriods ? calculatePeriodCheckout(
                                      g.checkInDate || getLocalDateString(),
                                      g.checkInTime || '08:00',
                                      g.selectedPeriods as Record<string, number>,
                                      hotelSettings?.rentalPeriods
                                    ) : null;

                                    if (!gPeriodCheckout) return null;

                                    return (
                                      <div className="mt-3.5 p-2.5 bg-white dark:bg-slate-900 border border-amber-500/30 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-2.5 text-right shadow-sm" dir="rtl">
                                        <div className="flex items-center gap-2">
                                          <div className="p-1.5 bg-amber-500/10 text-amber-600 dark:text-amber-400 rounded-lg shrink-0">
                                            <Clock className="w-4 h-4 animate-pulse" />
                                          </div>
                                          <div>
                                            <span className="text-[9px] font-extrabold text-slate-500 dark:text-slate-400 block">تاريخ وساعة المغادرة حسب الفترات المحددة:</span>
                                            <div className="flex flex-wrap items-baseline gap-1 mt-0.5">
                                              <span className="text-[10px] font-black text-slate-800 dark:text-amber-400 bg-slate-50 dark:bg-slate-800 px-1.5 py-0.5 rounded border border-slate-200/50 dark:border-slate-700">
                                                {gPeriodCheckout.checkOutDate}
                                              </span>
                                              <span className="text-[9px] font-bold text-slate-400">في تمام الساعة</span>
                                              <span className="text-[11px] font-black text-emerald-600 dark:text-emerald-400 font-mono bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/25">
                                                {gPeriodCheckout.checkOutTime}
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                        <div className="text-left w-full sm:w-auto shrink-0">
                                          <span className="text-[8.5px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-extrabold px-2 py-0.5 rounded border border-emerald-500/20 block text-center">
                                            ✓ حساب آلي دقيق
                                          </span>
                                        </div>
                                      </div>
                                    );
                                  })()}
                                </div>



                                {/* Actions row */}
                                {role === 'receptionist' && onUpdateGuest && (
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                                    
                                    <div className="flex flex-wrap gap-1.5">
                                      {!hotelSettings?.hideTransferBtn && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setTransferringGuest(g);
                                            setTargetTransferRoomId('');
                                          }}
                                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-black transition-all cursor-pointer shadow-sm active:scale-95 flex items-center gap-1 border border-slate-200 dark:border-slate-700"
                                        >
                                          <span>نقل لغرفة أخرى ⇄</span>
                                        </button>
                                      )}

                                      {!hotelSettings?.hideCheckoutBtn && (
                                        <button
                                          type="button"
                                          onClick={async () => {
                                            const outDate = customCheckoutDates[g.id] || g.checkOutDate || getLocalDateString();
                                            if (window.confirm(`هل أنت متأكد من تسجيل المغادرة الفورية للنزيل ${g.firstNameAr} ${g.lastNameAr}؟`)) {
                                              await onUpdateGuest(g.id, {
                                                checkOutDate: outDate,
                                                checkoutConfirmed: true,
                                                isLateCheckout: false
                                              });
                                              const occupantsInRoom = activeGuestsByRoom[activeActionsRoomId] || [];
                                              const otherGuestsInRoom = occupantsInRoom.filter(og => og.id !== g.id);
                                              if (otherGuestsInRoom.length === 0) {
                                                onUpdateRoomStatus(activeActionsRoomId, 'dirty');
                                              }
                                            }
                                          }}
                                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[10px] font-black transition-all cursor-pointer shadow-sm active:scale-95 flex items-center gap-1"
                                        >
                                          <span>تسجيل مغادرة منفصل</span>
                                        </button>
                                      )}
                                    </div>

                                    {/* Individual Checkout Date Picker */}
                                    <div className="flex items-center gap-1.5 self-end sm:self-auto">
                                      <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400">تغيير تاريخ المغادرة الفردي:</span>
                                      <InlineCalendarDatePicker
                                        value={customCheckoutDates[g.id] || g.checkOutDate || getLocalDateString()}
                                        onChange={(newVal) => {
                                          setCustomCheckoutDates(prev => ({ ...prev, [g.id]: newVal }));
                                          onUpdateGuest(g.id, { checkOutDate: newVal });
                                        }}
                                        showSaveButton={false}
                                      />
                                    </div>

                                  </div>
                                )}

                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

              </div>

              {/* Close footer */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-900 flex justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setActiveActionsRoomId(null);
                    setTransferringGuest(null);
                  }}
                  className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 font-black px-5 py-2.5 rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  إغلاق النافذة
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Rent Shower Modal */}
      <AnimatePresence>
        {rentModalShower && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn" dir="rtl">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white dark:bg-[#0f172a] border border-cyan-500/30 rounded-3xl p-6 max-w-lg w-full space-y-5 shadow-2xl text-right overflow-hidden relative"
            >
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="p-2.5 bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-2xl shadow-md">
                    <Droplets className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-base font-black text-slate-900 dark:text-white">
                      تأجير واستخدام {rentModalShower.name}
                    </h3>
                    <p className="text-xs text-slate-400 font-bold">
                      {rentModalShower.floorName || `الطابق ${rentModalShower.floor}`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRentModalShower(null)}
                  className="p-2 text-slate-400 hover:text-rose-500 rounded-full transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Guest Selection Mode */}
              <div className="space-y-3">
                <label className="text-xs font-black text-slate-700 dark:text-slate-300 block">
                  صفة مستخدم الدوش:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowerGuestMode('hotel_guest')}
                    className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                      showerGuestMode === 'hotel_guest'
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-extrabold shadow'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    نزيل مقيم بالمرقد
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowerGuestMode('walk_in')}
                    className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                      showerGuestMode === 'walk_in'
                        ? 'bg-cyan-500 text-slate-950 border-cyan-400 font-extrabold shadow'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    زائر خارجي مباشر
                  </button>
                </div>

                {showerGuestMode === 'hotel_guest' ? (
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-slate-600 dark:text-slate-400 block">
                      اختر النزيل المقيم حالياً:
                    </label>
                    <select
                      value={selectedHotelGuestId}
                      onChange={(e) => setSelectedHotelGuestId(e.target.value)}
                      className="w-full text-xs p-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl font-bold text-slate-800 dark:text-slate-200 cursor-pointer"
                    >
                      <option value="">-- اختر النزيل من القائمة --</option>
                      {guests.filter(g => !g.checkoutConfirmed).map(g => (
                        <option key={g.id} value={g.id}>
                          {g.firstNameAr} {g.lastNameAr} - (غرفة {g.roomNumber})
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <label className="text-xs font-extrabold text-slate-600 dark:text-slate-400 block">
                      اسم الزائر المباشر:
                    </label>
                    <input
                      type="text"
                      value={showerWalkInName}
                      onChange={(e) => setShowerWalkInName(e.target.value)}
                      placeholder="اكتب اسم الزائر المباشر..."
                      className="w-full text-xs p-3 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl font-bold text-slate-800 dark:text-slate-200"
                    />
                  </div>
                )}
              </div>

              {/* Price & Duration */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-600 dark:text-slate-400 block">
                    سعر التأجير (د.ج):
                  </label>
                  <input
                    type="number"
                    step="50"
                    min="0"
                    value={showerRentalPrice}
                    onChange={(e) => setShowerRentalPrice(Number(e.target.value) || 0)}
                    className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl font-bold font-mono text-slate-800 dark:text-slate-200"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-extrabold text-slate-600 dark:text-slate-400 block">
                    مدة الاستخدام (بالدقائق):
                  </label>
                  <input
                    type="number"
                    step="5"
                    min="5"
                    max="180"
                    value={showerDurationMinutes}
                    onChange={(e) => setShowerDurationMinutes(Number(e.target.value) || 30)}
                    className="w-full text-xs p-2.5 border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-xl font-bold font-mono text-slate-800 dark:text-slate-200"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-1.5">
                <label className="text-xs font-extrabold text-slate-600 dark:text-slate-400 block">
                  طريقة السداد والتحصيل:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setShowerPaymentMethod('cash')}
                    className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                      showerPaymentMethod === 'cash'
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-extrabold shadow'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    دفع نقدي مباشر (تسجيل مدخول)
                  </button>
                  {showerGuestMode === 'hotel_guest' && (
                    <button
                      type="button"
                      onClick={() => setShowerPaymentMethod('room_tab')}
                      className={`py-2 px-3 rounded-xl text-xs font-black transition-all cursor-pointer border ${
                        showerPaymentMethod === 'room_tab'
                          ? 'bg-indigo-600 text-white border-indigo-500 font-extrabold shadow'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      إضافة لحساب الغرفة (فيشة النزيل)
                    </button>
                  )}
                </div>
              </div>

              {/* Confirm Actions */}
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setRentModalShower(null)}
                  className="px-4 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-extrabold rounded-xl text-xs cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleConfirmShowerRent}
                  className="px-6 py-2.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-black rounded-xl text-xs shadow-lg transition-all active:scale-95 cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>تأكيد وتسجيل التأجير</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SHOWER RENTAL RECEIPT MODAL */}
      {printingShowerReceipt && (
        <PrintableReceipt
          hotelSettings={hotelSettings}
          onClose={() => setPrintingShowerReceipt(null)}
          receiptData={printingShowerReceipt}
        />
      )}

    </div>
  );
}
