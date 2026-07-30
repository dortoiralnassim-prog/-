import { Guest, AppNote, RoomStatusValue, StaffReminder, RentalPeriod, ServiceItem, ServiceFacilityUnit, ServiceOrder, ShowerUnit, ShowerStatusValue, RoomBooking, FinanceTransaction } from "./types";
import { persistLocalDatabase, getLocalStorageItem } from "./localDb";

export const generateId = () => {
  return Math.random().toString(36).substring(2, 9);
};

export const saveGuests = (guests: Guest[]) => {
  persistLocalDatabase("hotel-palms-guests", "guests", guests);
};

const defaultGuests: Guest[] = [];

export const loadGuests = (): Guest[] => {
  const data = getLocalStorageItem("hotel-palms-guests");
  if (data) {
    try {
      const parsed = JSON.parse(data) as Guest[];
      const seen = new Set<string>();
      return parsed.filter(g => {
        const id = g.id || '';
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    } catch (e) {
      return defaultGuests;
    }
  }
  return defaultGuests;
};

export const saveBookings = (bookings: RoomBooking[]) => {
  persistLocalDatabase("hotel-palms-bookings", "bookings", bookings);
};

const defaultBookings: RoomBooking[] = [];

export const loadBookings = (): RoomBooking[] => {
  const data = getLocalStorageItem("hotel-palms-bookings");
  if (data) {
    try {
      const parsed = JSON.parse(data) as RoomBooking[];
      const seen = new Set<string>();
      return parsed.filter(b => {
        const id = b.id || '';
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    } catch (e) {
      return defaultBookings;
    }
  }
  return defaultBookings;
};

export const saveNotes = (notes: AppNote[]) => {
  persistLocalDatabase("hotel-palms-notes", "notes", notes);
};

export const loadNotes = (): AppNote[] => {
  const data = getLocalStorageItem("hotel-palms-notes");
  if (data) {
    try {
      const parsed = JSON.parse(data) as AppNote[];
      const seen = new Set<string>();
      return parsed.filter(n => {
        const id = n.id || '';
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
    } catch (e) {
      return [];
    }
  }
  return [];
};

export const getLocalDateString = (d: Date = new Date()): string => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const getAdjustedCheckInDate = (checkInDate: string, checkInTime?: string): string => {
  if (!checkInDate) return checkInDate;
  if (!checkInTime) return checkInDate;
  const parts = checkInTime.split(':');
  if (parts.length >= 1) {
    const hour = parseInt(parts[0], 10);
    if (!isNaN(hour) && hour < 8) {
      // Early morning check-in (before 8:00 AM) counts as checking in the previous day
      return addDaysToDateString(checkInDate, -1);
    }
  }
  return checkInDate;
};

export const calculateNights = (checkInStr: string, checkOutStr?: string, isLateCheckout?: boolean, hotelSettings?: HotelSettings, checkInTime?: string): number => {
  if (!checkInStr) return 0;
  
  const parseLocalDate = (str: string): Date => {
    if (!str) return new Date();
    const parts = str.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);
      if (!isNaN(y) && !isNaN(m) && !isNaN(d)) {
        return new Date(y, m, d);
      }
    }
    const slashParts = str.split('/');
    if (slashParts.length === 3) {
      if (slashParts[0].length === 4) {
        const y = parseInt(slashParts[0], 10);
        const m = parseInt(slashParts[1], 10) - 1;
        const d = parseInt(slashParts[2], 10);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) return new Date(y, m, d);
      } else {
        const d = parseInt(slashParts[0], 10);
        const m = parseInt(slashParts[1], 10) - 1;
        const y = parseInt(slashParts[2], 10);
        if (!isNaN(y) && !isNaN(m) && !isNaN(d)) return new Date(y, m, d);
      }
    }
    const parsed = new Date(str);
    return isNaN(parsed.getTime()) ? new Date() : parsed;
  };

  const adjustedCheckInStr = getAdjustedCheckInDate(checkInStr, checkInTime);
  const start = parseLocalDate(adjustedCheckInStr);
  const end = checkOutStr ? parseLocalDate(checkOutStr) : new Date();
  
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return 1;

  const d1 = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const d2 = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  
  const diffTime = d2.getTime() - d1.getTime();
  const calendarNights = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));
  
  let nights = calendarNights;

  if (nights === 0) {
    nights = 1;
  }
  if (isLateCheckout) {
    nights += 1;
  }
  
  if (nights <= 0) {
    nights = 1;
  }
  
  return nights;
};

export const saveRoomStatuses = (statuses: Record<string, RoomStatusValue>) => {
  persistLocalDatabase("hotel-palms-room-statuses", "room_statuses", statuses);
};

export const loadRoomStatuses = (): Record<string, RoomStatusValue> => {
  const data = getLocalStorageItem("hotel-palms-room-statuses");
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      return {};
    }
  }
  return {};
};

export const saveStaffReminders = (reminders: StaffReminder[]) => {
  persistLocalDatabase("hotel-palms-staff-reminders", "reminders", reminders);
};

export const loadStaffReminders = (): StaffReminder[] => {
  const data = getLocalStorageItem("hotel-palms-staff-reminders");
  if (data) {
    try {
      return JSON.parse(data);
    } catch (e) {
      return [];
    }
  }
  return [];
};

import { HotelSettings } from "./types";

export const defaultHotelSettings: HotelSettings = {
  hotelNameAr: "مرقد النسيم",
  hotelNameEn: "MARQAD AL NASSIM",
  hotelSubtitle: "لوحة الاستقبال والتحكم الذكي",
  hotelPhone: "0555000000",
  hotelEmail: "info@marqad.com",
  hotelGreeting: "وصل استلام مالي رسمي (نقدي)",
  defaultRatePerNight: 0,
  defaultCheckOutTime: "12:00",
  touristTaxRate: 0,
  enableSoundEffects: true,
  enableZelligeBackground: false,
  enableCalculatorAndPackages: false,
  roomsPerRowDesktop: 5,
  customPopularServices: [
    { name: 'فطور الصباح / Breakfast', amount: 500 },
    { name: 'وجبة غداء فاخرة / Lunch', amount: 1200 },
    { name: 'وجبة عشاء كامل ممتد / Dinner', amount: 1500 },
    { name: 'مواقف سيارات محروسة / Protected Parking', amount: 400 },
    { name: 'خدمة غسيل وكي ملابس / Laundry', amount: 600 }
  ],
  quickRatesPresets: [3000, 4000, 5000, 6000, 7500, 10000],
  hotelSecretCode: "5454",
  disableLoginFirewall: false,
  customHotelRooms: [
    ...Array.from({ length: 14 }, (_, i) => ({ id: String(101 + i), floor: '1', floorName: 'الطابق الأول', type: 'غرفة زوجية' })),
    ...Array.from({ length: 6 }, (_, i) => ({ id: String(201 + i), floor: '2', floorName: 'الطابق الثاني', type: 'غرفة فردية' })),
    ...Array.from({ length: 2 }, (_, i) => ({ id: String(301 + i), floor: '3', floorName: 'الطابق الثالث', type: 'غرفة ممتازة' }))
  ],
  floorConfigs: [
    { floorId: '1', floorName: 'الطابق الأول', roomsCount: 14, roomType: 'غرفة زوجية', startRoomNumber: 101, roomTypes: [{ type: 'غرفة زوجية', count: 14 }] },
    { floorId: '2', floorName: 'الطابق الثاني', roomsCount: 6, roomType: 'غرفة فردية', startRoomNumber: 201, roomTypes: [{ type: 'غرفة فردية', count: 6 }] },
    { floorId: '3', floorName: 'الطابق الثالث', roomsCount: 2, roomType: 'غرفة ممتازة', startRoomNumber: 301, roomTypes: [{ type: 'غرفة ممتازة', count: 2 }] }
  ],
  globalPricingMode: 'daily',
  enabledPages: ['rooms', 'registry', 'form', 'notes', 'accounting', 'profiles', 'settings', 'bookings', 'fridge'],
  hideCheckoutBtn: false,
  hideTransferBtn: false,
  hideEditGuestBtn: false,
  hideDeleteGuestBtn: false,
  hideQuickRegisterBtn: false,
  hideParliamentLayout: false,
  hideQuickRoomStatusEdit: false,
  hideNotesClearAction: false,
  hideStaffRemindersButton: false,
  hidePrintFormDirectly: false,
  optionalFatherAndMotherName: true,
  defaultPoliceNotesAr: ".............. لا شيئ يذكر ..............",
  enableCalculatedTaxes: false,
  customVatRate: 0,
  customStampDutyRate: 0,
  customStampDutyFixed: false,
  customStampDutyValue: 0,
  enableApprovedRentalCalculation: true,
  hideAccountingAddTransaction: false,
  hideAccountingDeleteTransaction: false,
  hideExtraServicesSelection: false,
  voiceAlertStyle: 'style1',
  voiceAlertGender: 'default',
  enableVoiceAlert: true,
  rentalPeriods: [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ],
  roomClassificationPrices: {
    'غرفة فردية': 3000,
    'غرفة زوجية': 4000,
    'غرفة ثلاثية': 5000,
    'غرفة رباعية': 6000,
    'غرفة عائلية': 7000,
    'غرفة خماسية': 8000,
    'غرفة سداسية': 9000,
    'غرفة ممتازة': 7500,
    'جناح': 10000
  },
  enableShowersSection: true,
  showersCount: 4,
  defaultShowerPrice: 200,
  defaultShowerDurationMinutes: 30,
  customHotelShowers: [
    { id: 'D-1', name: 'دوش 1', floor: '1', floorName: 'الطابق الأول', rentalPrice: 200, durationMinutes: 30 },
    { id: 'D-2', name: 'دوش 2', floor: '1', floorName: 'الطابق الأول', rentalPrice: 200, durationMinutes: 30 },
    { id: 'D-3', name: 'دوش 3', floor: '1', floorName: 'الطابق الأول', rentalPrice: 200, durationMinutes: 30 },
    { id: 'D-4', name: 'دوش 4', floor: '1', floorName: 'الطابق الأول', rentalPrice: 200, durationMinutes: 30 }
  ],
  showerFloorConfigs: [
    { floorId: '1', floorName: 'الطابق الأول', showersCount: 4, startShowerNumber: 1 }
  ]
};

export const getHotelShowers = (settings?: HotelSettings): ShowerUnit[] => {
  const currentSettings = settings || loadHotelSettings();
  if (currentSettings?.customHotelShowers && currentSettings.customHotelShowers.length > 0) {
    return currentSettings.customHotelShowers.map(s => ({
      id: s.id || `D-${s.name}`,
      name: s.name || 'دوش',
      floor: s.floor || '1',
      floorName: s.floorName || `الطابق ${s.floor || '1'}`,
      rentalPrice: s.rentalPrice || currentSettings.defaultShowerPrice || 200,
      durationMinutes: s.durationMinutes || currentSettings.defaultShowerDurationMinutes || 30,
      status: 'available'
    }));
  }
  const count = currentSettings?.showersCount !== undefined ? currentSettings.showersCount : 4;
  const defaultPrice = currentSettings?.defaultShowerPrice || 200;
  const defaultDuration = currentSettings?.defaultShowerDurationMinutes || 30;
  return Array.from({ length: count }, (_, i) => ({
    id: `D-${i + 1}`,
    name: `دوش ${i + 1}`,
    floor: '1',
    floorName: 'الطابق الأول',
    rentalPrice: defaultPrice,
    durationMinutes: defaultDuration,
    status: 'available'
  }));
};

export const saveShowerUnits = (showers: ShowerUnit[]) => {
  persistLocalDatabase("hotel-palms-shower-units", "showers", showers);
};

export const loadShowerUnits = (settings?: HotelSettings): ShowerUnit[] => {
  const data = getLocalStorageItem("hotel-palms-shower-units");
  if (data) {
    try {
      const parsed = JSON.parse(data) as ShowerUnit[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {
      console.error("Failed loading shower units", e);
    }
  }
  return getHotelShowers(settings);
};

export const saveHotelSettings = (settings: HotelSettings) => {
  persistLocalDatabase("hotel-palms-hotel-settings", "hotel_settings", settings);
};

export const loadNextReceiptNumber = (): number => {
  const data = getLocalStorageItem("hotel-palms-next-receipt-number");
  if (data) {
    const num = parseInt(data, 10);
    if (!isNaN(num) && num > 0) return num;
  }
  return 1;
};

export const saveNextReceiptNumber = (num: number) => {
  persistLocalDatabase("hotel-palms-next-receipt-number", "next_receipt_number", String(num));
};

export const getAndIncrementReceiptNumber = (customNum?: number): number => {
  const current = customNum !== undefined ? customNum : loadNextReceiptNumber();
  saveNextReceiptNumber(current + 1);
  return current;
};

export const convertAmountToWordsAr = (amount: number): string => {
  if (!amount || isNaN(amount) || amount <= 0) return 'صفر دينار جزائري لا غير';
  
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];

  if (amount < 20) {
    return `فقط ${ones[amount]} دينار جزائري لا غير`;
  }

  if (amount < 100) {
    const unit = amount % 10;
    const ten = Math.floor(amount / 10);
    const unitText = unit > 0 ? `${ones[unit]} و` : '';
    return `فقط ${unitText}${tens[ten]} دينار جزائري لا غير`;
  }

  if (amount < 1000) {
    const hundred = Math.floor(amount / 100);
    const remainder = amount % 100;
    const remainderText = remainder > 0 ? ` و${convertAmountToWordsAr(remainder).replace('فقط ', '').replace(' دينار جزائري لا غير', '')}` : '';
    return `فقط ${hundreds[hundred]}${remainderText} دينار جزائري لا غير`;
  }

  if (amount < 1000000) {
    const thousands = Math.floor(amount / 1000);
    const remainder = amount % 1000;
    let thousandText = `${thousands} ألف`;
    if (thousands === 1) thousandText = 'ألف';
    else if (thousands === 2) thousandText = 'ألفان';
    else if (thousands >= 3 && thousands <= 10) thousandText = `${ones[thousands]} آلاف`;
    else if (thousands < 100) {
      thousandText = `${convertAmountToWordsAr(thousands).replace('فقط ', '').replace(' دينار جزائري لا غير', '')} ألف`;
    }

    const remainderText = remainder > 0 ? ` و${convertAmountToWordsAr(remainder).replace('فقط ', '').replace(' دينار جزائري لا غير', '')}` : '';
    return `فقط ${thousandText}${remainderText} دينار جزائري لا غير`;
  }

  return `فقط ${amount.toLocaleString('ar-DZ')} دينار جزائري لا غير`;
};

export const loadHotelSettings = (): HotelSettings => {
  const data = getLocalStorageItem("hotel-palms-hotel-settings");
  if (data) {
    try {
      const parsed = JSON.parse(data);
      if (parsed && parsed.optionalFatherAndMotherName === undefined) {
        parsed.optionalFatherAndMotherName = true;
      }
      return { ...defaultHotelSettings, ...parsed };
    } catch (e) {
      return defaultHotelSettings;
    }
  }
  return defaultHotelSettings;
};

/**
 * Formats a date string representation to DD/MM/YYYY format.
 * Extremely safe and works for formats like YYYY-MM-DD or standard ISO strings.
 */
export const formatDateDMY = (dateStr: string | undefined | null): string => {
  if (!dateStr || dateStr.trim() === '') return '---';
  
  const trimmed = dateStr.trim();
  
  // Custom: If it starts with ../../ or is just a 4-digit number, return it directly
  if (trimmed.startsWith('../../') || /^\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  
  // If already in DD/MM/YYYY format, keep as is
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  
  // Pattern: YYYY-MM-DD
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (ymdMatch) {
    return `${ymdMatch[3]}/${ymdMatch[2]}/${ymdMatch[1]}`;
  }

  // Try parsing generic ISO string or custom format via Date object
  try {
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getDate()).padStart(2, '0');
      const mm = String(d.getMonth() + 1).padStart(2, '0');
      const yyyy = d.getFullYear();
      return `${dd}/${mm}/${yyyy}`;
    }
  } catch (e) {
    // Falls back to returning original trimmed value
  }
  
  return trimmed;
};

export const addDaysToDateString = (dateStr: string, days: number): string => {
  if (!dateStr) return '';
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  const year = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10);
  const day = parseInt(parts[2], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return dateStr;
  const d = new Date(year, month - 1, day);
  if (isNaN(d.getTime())) return dateStr;
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const dayPadded = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${dayPadded}`;
};

/**
 * Calculates the guest's detailed stay cost, taking into account any rate updates with starting dates.
 */
export const calculateGuestTotalCost = (
  guest: Guest,
  hotelSettings?: HotelSettings
): {
  totalCost: number;
  breakdown: Array<{ date: string; rate: number; reason?: string }>;
  totalNights: number;
} => {
  const settings = hotelSettings || loadHotelSettings();
  const pricingMode = settings?.globalPricingMode || guest.pricingMode || 'daily';
  
  let baseStayCost = 0;
  let totalNights = 0;
  const breakdown: Array<{ date: string; rate: number; reason?: string }> = [];

  const activePeriods = getGuestActivePeriods(guest, settings);
  if (Object.values(activePeriods).some(count => count > 0)) {
    const periods = settings?.rentalPeriods || [
      { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
      { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
      { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
    ];

    Object.entries(activePeriods).forEach(([pid, count]) => {
      if (count > 0) {
        const pInfo = periods.find(p => p.id === pid) || { name: `فترة ${pid}`, defaultPrice: 2000 };
        const price = pInfo.defaultPrice;
        baseStayCost += count * price;
        totalNights += count;
        breakdown.push({
          date: `${pInfo.name} (عدد ${count})`,
          rate: count * price,
          reason: `حساب الفترة: ${count} فترات × ${price} د.ج`
        });
      }
    });
  } else if (pricingMode === 'hourly') {
    const totalHours = (guest.stayDurationHours || 3) + (guest.extraPaidHours || 0);
    const hourlyRate = guest.baseRate || settings?.hourlyRate || 500;
    totalNights = totalHours;
    
    if (guest.ratePeriods && guest.ratePeriods.length > 0) {
      const sortedPeriods = [...guest.ratePeriods].sort((a, b) => a.startDate.localeCompare(b.startDate));
      
      for (let h = 0; h < totalHours; h++) {
        let activeRate = hourlyRate;
        let activeReason = "السعر الساعي الأساسي";
        
        const checkInDate = guest.checkInDate || '';
        const parts = checkInDate.split('-');
        let hourDateStr = checkInDate;
        if (parts.length === 3) {
          const checkInTimeStr = guest.checkInTime || '12:00';
          const [checkInH, checkInM] = checkInTimeStr.split(':').map(Number);
          const d = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10), checkInH || 12, checkInM || 0);
          d.setHours(d.getHours() + h);
          const y = d.getFullYear();
          const m = String(d.getMonth() + 1).padStart(2, '0');
          const day = String(d.getDate()).padStart(2, '0');
          hourDateStr = `${y}-${m}-${day}`;
        }
        
        const period = [...sortedPeriods].reverse().find(p => {
          if (p.startDate.startsWith('hour-')) {
            const hIndex = parseInt(p.startDate.replace('hour-', ''), 10);
            return h >= hIndex;
          }
          return p.startDate <= hourDateStr;
        });
        
        if (period) {
          activeRate = period.rate;
          activeReason = period.reason || "سعر ساعي محدث";
        }
        
        baseStayCost += activeRate;
        breakdown.push({ date: `ساعة ${h + 1} (${hourDateStr})`, rate: activeRate, reason: activeReason });
      }
    } else {
      baseStayCost = totalHours * hourlyRate;
      for (let i = 0; i < totalHours; i++) {
        breakdown.push({
          date: `ساعة ${i + 1}`,
          rate: hourlyRate,
          reason: "السعر الساعي الأساسي"
        });
      }
    }
  } else {
    // Daily mode
    if (guest.checkOutDate && guest.checkInDate) {
      totalNights = calculateNights(guest.checkInDate, guest.checkOutDate, guest.isLateCheckout, settings, guest.checkInTime);
      if (totalNights < 1) totalNights = 1;
    } else {
      totalNights = 1;
    }
    
    const baseRate = guest.baseRate || settings?.defaultRatePerNight || 0;
    const sortedPeriods = guest.ratePeriods 
      ? [...guest.ratePeriods].sort((a, b) => a.startDate.localeCompare(b.startDate))
      : [];
      
    for (let i = 0; i < totalNights; i++) {
      const adjustedCheckIn = getAdjustedCheckInDate(guest.checkInDate || '', guest.checkInTime);
      const nightDate = addDaysToDateString(adjustedCheckIn, i);
      
      const activePeriod = [...sortedPeriods].reverse().find(p => p.startDate <= nightDate);
      const activeRate = activePeriod ? activePeriod.rate : baseRate;
      const activeReason = activePeriod ? activePeriod.reason : "السعر الأساسي";
      
      baseStayCost += activeRate;
      breakdown.push({ date: nightDate, rate: activeRate, reason: activeReason });
    }
  }

  // Calculate Extra services cost
  const getServicePrice = (keywords: string[], defaultPrice: number) => {
    if (!settings?.customPopularServices) return defaultPrice;
    const found = settings.customPopularServices.find(s => 
      keywords.some(kw => s.name.toLowerCase().includes(kw.toLowerCase()))
    );
    return found ? found.amount : defaultPrice;
  };

  const breakfastPrice = getServicePrice(['فطور', 'breakfast'], 500);
  const dinnerPrice = getServicePrice(['عشاء', 'dinner'], 1200);
  const parkingPrice = getServicePrice(['موقف', 'parking'], 400);
  const laundryPrice = getServicePrice(['غسيل', 'laundry'], 600);

  let extrasCost = 0;
  const stayCount = pricingMode === 'daily' ? (totalNights || 1) : 1;
  if (guest.extraBreakfast) {
    extrasCost += stayCount * breakfastPrice;
    breakdown.push({ date: "خدمة الفطور الإضافية", rate: stayCount * breakfastPrice, reason: `فطور لـ ${stayCount} ليالي/أيام × ${breakfastPrice} د.ج` });
  }
  if (guest.extraDinner) {
    extrasCost += stayCount * dinnerPrice;
    breakdown.push({ date: "خدمة العشاء الإضافية", rate: stayCount * dinnerPrice, reason: `عشاء لـ ${stayCount} ليالي/أيام × ${dinnerPrice} د.ج` });
  }
  if (guest.extraParking) {
    extrasCost += stayCount * parkingPrice;
    breakdown.push({ date: "موقف السيارات الإضافي", rate: stayCount * parkingPrice, reason: `موقف لـ ${stayCount} ليالي/أيام × ${parkingPrice} د.ج` });
  }
  if (guest.extraLaundry) {
    extrasCost += laundryPrice;
    breakdown.push({ date: "مصبغة وغسيل الملابس", rate: laundryPrice, reason: `تكلفة غسيل مسطحة بقيمة ${laundryPrice} د.ج` });
  }
  if (guest.customServiceCharges && guest.customServiceCharges.length > 0) {
    guest.customServiceCharges.forEach(charge => {
      const itemTotal = (charge.amount || 0) * (charge.quantity || 1);
      extrasCost += itemTotal;
      breakdown.push({
        date: `${charge.name} (${charge.date || 'خدمة اقتصادية'})`,
        rate: itemTotal,
        reason: `مبيعات/خدمات اقتصادية: ${charge.quantity || 1} × ${charge.amount} د.ج`
      });
    });
  }

  const delayPenalty = guest.delayPenaltyPaid || 0;
  if (delayPenalty > 0) {
    breakdown.push({ date: "غرامة تأخير تسجيل المغادرة", rate: delayPenalty, reason: "غرامة مستحقة بسبب تخطي موعد المغادرة" });
  }

  const discountAmount = guest.discountAmount || 0;
  const grossTotal = baseStayCost + extrasCost + delayPenalty;
  const totalCost = Math.max(0, grossTotal - discountAmount);

  if (discountAmount > 0) {
    breakdown.push({ date: "تخفيض ممنوح", rate: -discountAmount, reason: `خصم بقيمة ${discountAmount} د.ج` });
  }

  return { totalCost, breakdown, totalNights };
};

export const getDaysDiff = (dateStr1: string, dateStr2: string): number => {
  if (!dateStr1 || !dateStr2) return 0;
  const parseLocalDate = (str: string): Date => {
    const parts = str.split('-');
    if (parts.length === 3) {
      return new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
    }
    return new Date(str);
  };
  const d1 = parseLocalDate(dateStr1);
  const d2 = parseLocalDate(dateStr2);
  const t1 = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate()).getTime();
  const t2 = new Date(d2.getFullYear(), d2.getMonth(), d2.getDate()).getTime();
  return Math.round((t2 - t1) / (1000 * 60 * 60 * 24));
};

export const getRequiredPaidNights = (checkInDate: string, hotelSettings?: HotelSettings, checkInTime?: string): number => {
  if (!checkInDate) return 0;
  const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, checkInTime);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const todayStr = `${y}-${m}-${d}`;
  
  const daysPassed = getDaysDiff(adjustedCheckIn, todayStr);
  
  const settings = hotelSettings || loadHotelSettings();
  const [endH, endM] = (settings?.defaultCheckOutTime || "12:00").split(':').map(Number);
  const checkoutHourToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), isNaN(endH) ? 12 : endH, isNaN(endM) ? 0 : endM, 0, 0);
  
  if (now.getTime() >= checkoutHourToday.getTime()) {
    return Math.max(0, daysPassed + 1);
  } else {
    return Math.max(0, daysPassed);
  }
};

/**
 * Helper to get the correct chronological end Date of a period, correctly handling cross-midnight periods.
 */
const getPeriodEnd = (current: Date, period: { startTime: string; endTime: string }): Date => {
  const [sh, sm] = period.startTime.split(':').map(Number);
  const [eh, em] = period.endTime.split(':').map(Number);
  
  const pStart = new Date(current.getFullYear(), current.getMonth(), current.getDate(), sh, sm, 0, 0);
  const pEnd = new Date(current.getFullYear(), current.getMonth(), current.getDate(), eh, em, 0, 0);
  
  if (eh < sh || (eh === sh && em < sm)) {
    // Crosses midnight (e.g. 18:00 to 08:00 next day)
    // If the current time is after or equal to the start time, the end is on the next day.
    if (current.getTime() >= pStart.getTime()) {
      pEnd.setDate(pEnd.getDate() + 1);
    }
  } else {
    // Standard period (does not cross midnight, e.g. 08:00 to 12:00)
    // If we somehow moved past the end time or start is tomorrow, handle it correctly.
  }
  return pEnd;
};

/**
 * Predicts checkout date/time and millisecond timestamp based on active chronological period consumption.
 * Supports crossing midnight, customizable periods, and multiple days.
 */
export const calculatePeriodCheckout = (
  checkInDate: string,
  checkInTime: string,
  selectedPeriods: Record<string, number>,
  rentalPeriods?: RentalPeriod[]
): { checkOutDate: string; checkOutTime: string; expectedMillis: number } => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];

  const counts = { ...(selectedPeriods || {}) };
  const totalCount = Object.values(counts).reduce((a, b) => a + b, 0);
  
  const defaultInTime = checkInTime || "08:00";
  const [inH, inM] = defaultInTime.split(':').map(Number);
  const parts = checkInDate.split('-');
  const startYear = parts.length === 3 ? parseInt(parts[0], 10) : new Date().getFullYear();
  const startMonth = parts.length === 3 ? parseInt(parts[1], 10) - 1 : new Date().getMonth();
  const startDay = parts.length === 3 ? parseInt(parts[2], 10) : new Date().getDate();

  let currentDate = new Date(startYear, startMonth, startDay, inH, inM, 0, 0);

  if (totalCount === 0) {
    currentDate.setHours(currentDate.getHours() + 4);
    const y = currentDate.getFullYear();
    const m = String(currentDate.getMonth() + 1).padStart(2, '0');
    const d = String(currentDate.getDate()).padStart(2, '0');
    const t = `${String(currentDate.getHours()).padStart(2, '0')}:${String(currentDate.getMinutes()).padStart(2, '0')}`;
    return { checkOutDate: `${y}-${m}-${d}`, checkOutTime: t, expectedMillis: currentDate.getTime() };
  }

  let loops = 0;
  const remainingCounts = { ...counts };

  const hasRemaining = () => Object.values(remainingCounts).some(v => v > 0);

  while (hasRemaining() && loops < 100) {
    loops++;
    const hour = currentDate.getHours();
    const minute = currentDate.getMinutes();
    const currentTimeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

    const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
    
    let activePeriod = sortedPeriods.find(p => {
      const start = p.startTime;
      const end = p.endTime;
      if (start < end) {
        return currentTimeStr >= start && currentTimeStr < end;
      } else {
        return currentTimeStr >= start || currentTimeStr < end;
      }
    });

    if (!activePeriod) {
      const nextPeriod = sortedPeriods.find(p => p.startTime > currentTimeStr) || sortedPeriods[0];
      const [sh, sm] = nextPeriod.startTime.split(':').map(Number);
      if (nextPeriod.startTime <= currentTimeStr) {
        currentDate.setDate(currentDate.getDate() + 1);
      }
      currentDate.setHours(sh, sm, 0, 0);
      activePeriod = nextPeriod;
    }

    // Advance to the end of the active period, correctly handling crossing midnight
    const periodEnd = getPeriodEnd(currentDate, activePeriod);

    // Safety guard to ensure currentDate always moves forward in time
    if (periodEnd.getTime() <= currentDate.getTime()) {
      periodEnd.setTime(currentDate.getTime() + 60 * 60 * 1000); // force advance by 1 hour
    }

    if (remainingCounts[activePeriod.id] > 0) {
      remainingCounts[activePeriod.id]--;
      currentDate = periodEnd;
    } else {
      currentDate = periodEnd;
      if (!hasRemaining()) {
        break;
      }
    }
  }

  const y = currentDate.getFullYear();
  const m = String(currentDate.getMonth() + 1).padStart(2, '0');
  const d = String(currentDate.getDate()).padStart(2, '0');
  const t = `${String(currentDate.getHours()).padStart(2, '0')}:${String(currentDate.getMinutes()).padStart(2, '0')}`;

  return {
    checkOutDate: `${y}-${m}-${d}`,
    checkOutTime: t,
    expectedMillis: currentDate.getTime()
  };
};

/**
 * Determines which rental period a check-in time belongs to, with a 1-hour grace margin preceding each period.
 */
export const getStartingPeriod = (
  checkInTimeStr: string,
  rentalPeriods?: RentalPeriod[]
): RentalPeriod => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];
  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const inTime = checkInTimeStr || '08:00';
  
  const timeToMinutes = (timeStr: string) => {
    const [h, m] = timeStr.split(':').map(Number);
    return (isNaN(h) ? 0 : h) * 60 + (isNaN(m) ? 0 : m);
  };
  const inM = timeToMinutes(inTime);

  for (const p of sortedPeriods) {
    const startM = timeToMinutes(p.startTime);
    const endM = timeToMinutes(p.endTime);
    // 1 hour preceding margin
    const precedingStartM = (startM - 60 + 1440) % 1440;

    if (startM < endM) {
      if (precedingStartM > startM) { // wrapped around midnight
        if (inM >= precedingStartM || inM < endM) return p;
      } else {
        if (inM >= precedingStartM && inM < endM) return p;
      }
    } else { // crosses midnight
      if (precedingStartM > startM) {
        if (inM >= precedingStartM || inM < endM) return p;
      } else {
        if (inM >= precedingStartM || inM < endM) return p;
      }
    }
  }

  // Fallback if no margin match
  for (const p of sortedPeriods) {
    const startM = timeToMinutes(p.startTime);
    const endM = timeToMinutes(p.endTime);
    if (startM < endM) {
      if (inM >= startM && inM < endM) return p;
    } else {
      if (inM >= startM || inM < endM) return p;
    }
  }

  return sortedPeriods[0];
};

/**
 * Automatically fills consecutive/intervening rental periods.
 */
export const getFilledPeriods = (
  checkInTime: string,
  selectedPeriods: Record<string, number>,
  rentalPeriods?: RentalPeriod[]
): Record<string, number> => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];

  const targetCounts = { ...(selectedPeriods || {}) };
  const totalTarget = Object.values(targetCounts).reduce((sum, val) => sum + val, 0);
  if (totalTarget === 0) {
    return {};
  }

  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const inTime = checkInTime || '08:00';

  // Use the 1-hour grace margin starting period!
  const startingPeriod = getStartingPeriod(inTime, sortedPeriods);
  let activePeriodIndex = sortedPeriods.findIndex(p => p.id === startingPeriod.id);
  if (activePeriodIndex === -1) activePeriodIndex = 0;

  const filledCounts: Record<string, number> = {};
  periods.forEach(p => {
    filledCounts[p.id] = 0;
  });

  const needed = { ...targetCounts };
  const isSatisfied = () => {
    return Object.keys(needed).every(id => filledCounts[id] >= (targetCounts[id] || 0));
  };

  let currentIndex = activePeriodIndex;
  let loops = 0;
  while (!isSatisfied() && loops < 1000) {
    loops++;
    const period = sortedPeriods[currentIndex];
    filledCounts[period.id]++;
    currentIndex = (currentIndex + 1) % sortedPeriods.length;
  }

  return filledCounts;
};

/**
 * Calculates the current contiguous sequence length N of a guest's stay.
 */
export const getSequentialLength = (
  checkInTime: string,
  selectedPeriods: Record<string, number>,
  rentalPeriods?: RentalPeriod[]
): number => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];
  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
  
  const inTime = checkInTime || '08:00';
  const startPeriod = getStartingPeriod(inTime, sortedPeriods);
  const startIndex = sortedPeriods.findIndex(p => p.id === startPeriod?.id);
  
  const targetCounts = { ...(selectedPeriods || {}) };
  const totalTarget = Object.values(targetCounts).reduce((sum, val) => sum + val, 0);
  if (totalTarget === 0) return 0;
  
  const isSatisfied = (filled: Record<string, number>) => {
    return Object.keys(targetCounts).every(id => filled[id] >= (targetCounts[id] || 0));
  };
  
  let N = 0;
  const filledCounts: Record<string, number> = {};
  periods.forEach(p => { filledCounts[p.id] = 0; });
  
  let currentIndex = startIndex !== -1 ? startIndex : 0;
  while (!isSatisfied(filledCounts) && N < 1000) {
    const period = sortedPeriods[currentIndex];
    filledCounts[period.id]++;
    N++;
    currentIndex = (currentIndex + 1) % sortedPeriods.length;
  }
  return N;
};

/**
 * Calculates the new sequential length N when incrementing a specific period ID.
 */
export const getNextSequentialNForIncrement = (
  checkInTime: string,
  selectedPeriods: Record<string, number>,
  periodId: string,
  rentalPeriods?: RentalPeriod[]
): number => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];
  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const startPeriod = getStartingPeriod(checkInTime, sortedPeriods);
  const startIndex = sortedPeriods.findIndex(p => p.id === startPeriod?.id);
  const startIdx = startIndex !== -1 ? startIndex : 0;

  const currentN = getSequentialLength(checkInTime, selectedPeriods, sortedPeriods);

  // Search forward for the occurrence that would make the count of periodId equal to currentCount + 1
  let N = currentN;
  let loops = 0;
  while (loops < 1000) {
    loops++;
    const idx = (startIdx + N) % sortedPeriods.length;
    const p = sortedPeriods[idx];
    if (p.id === periodId) {
      return N + 1;
    }
    N++;
  }
  return currentN + 1;
};

/**
 * Calculates the new sequential length N when decrementing a specific period ID.
 */
export const getNextSequentialNForDecrement = (
  checkInTime: string,
  selectedPeriods: Record<string, number>,
  periodId: string,
  rentalPeriods?: RentalPeriod[]
): number => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];
  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const startPeriod = getStartingPeriod(checkInTime, sortedPeriods);
  const startIndex = sortedPeriods.findIndex(p => p.id === startPeriod?.id);
  const startIdx = startIndex !== -1 ? startIndex : 0;

  const currentN = getSequentialLength(checkInTime, selectedPeriods, sortedPeriods);
  if (currentN <= 0) return 0;

  // Search backward from the end of the sequence for the last occurrence of periodId
  for (let i = currentN - 1; i >= 0; i--) {
    const idx = (startIdx + i) % sortedPeriods.length;
    const p = sortedPeriods[idx];
    if (p.id === periodId) {
      return i; // setting N to i removes this occurrence
    }
  }
  return Math.max(0, currentN - 1);
};

/**
 * Generates the Record<string, number> representing period counts for a sequence of length N.
 */
export const getCountsForSequentialLength = (
  checkInTime: string,
  N: number,
  rentalPeriods?: RentalPeriod[]
): Record<string, number> => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];
  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));
  const startPeriod = getStartingPeriod(checkInTime, sortedPeriods);
  const startIndex = sortedPeriods.findIndex(p => p.id === startPeriod?.id);
  const startIdx = startIndex !== -1 ? startIndex : 0;

  const counts: Record<string, number> = {};
  periods.forEach(p => { counts[p.id] = 0; });

  for (let i = 0; i < N; i++) {
    const p = sortedPeriods[(startIdx + i) % sortedPeriods.length];
    counts[p.id]++;
  }
  return counts;
};

/**
 * Calculates consumed periods based on elapsed stay duration.
 */
export const getConsumedPeriods = (
  checkInDate: string,
  checkInTime: string,
  endMillis: number,
  rentalPeriods?: RentalPeriod[]
): Record<string, number> => {
  const periods = rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];

  const sortedPeriods = [...periods].sort((a, b) => a.startTime.localeCompare(b.startTime));

  const inTime = checkInTime || '08:00';
  const [inH, inM] = inTime.split(':').map(Number);
  const parts = checkInDate.split('-');
  const startYear = parts.length === 3 ? parseInt(parts[0], 10) : new Date().getFullYear();
  const startMonth = parts.length === 3 ? parseInt(parts[1], 10) - 1 : new Date().getMonth();
  const startDay = parts.length === 3 ? parseInt(parts[2], 10) : new Date().getDate();

  let currentDate = new Date(startYear, startMonth, startDay, inH, inM, 0, 0);
  const targetTime = endMillis;

  const consumed: Record<string, number> = {};
  periods.forEach(p => {
    consumed[p.id] = 0;
  });

  if (targetTime <= currentDate.getTime()) {
    let activePeriodIndex = sortedPeriods.findIndex(p => {
      const start = p.startTime;
      const end = p.endTime;
      if (start < end) {
        return inTime >= start && inTime < end;
      } else {
        return inTime >= start || inTime < end;
      }
    });
    if (activePeriodIndex === -1) activePeriodIndex = 0;
    consumed[sortedPeriods[activePeriodIndex].id] = 1;
    return consumed;
  }

  let loops = 0;
  while (currentDate.getTime() < targetTime && loops < 1000) {
    loops++;
    const hour = currentDate.getHours();
    const minute = currentDate.getMinutes();
    const currentTimeStr = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;

    let activePeriod = sortedPeriods.find(p => {
      const start = p.startTime;
      const end = p.endTime;
      if (start < end) {
        return currentTimeStr >= start && currentTimeStr < end;
      } else {
        return currentTimeStr >= start || currentTimeStr < end;
      }
    });

    if (!activePeriod) {
      const nextPeriod = sortedPeriods.find(p => p.startTime > currentTimeStr) || sortedPeriods[0];
      const [sh, sm] = nextPeriod.startTime.split(':').map(Number);
      if (nextPeriod.startTime <= currentTimeStr) {
        currentDate.setDate(currentDate.getDate() + 1);
      }
      currentDate.setHours(sh, sm, 0, 0);
      activePeriod = nextPeriod;
    }

    consumed[activePeriod.id]++;

    const periodEnd = getPeriodEnd(currentDate, activePeriod);
    if (periodEnd.getTime() <= currentDate.getTime()) {
      periodEnd.setTime(currentDate.getTime() + 60 * 60 * 1000);
    }
    currentDate = periodEnd;
  }

  return consumed;
};

/**
 * Resolves the final active periods for a guest, combining pre-registered (filled) and actual consumed periods.
 */
export const getGuestActivePeriods = (
  guest: Guest,
  hotelSettings?: HotelSettings
): Record<string, number> => {
  const settings = hotelSettings || loadHotelSettings();
  const periods = settings?.rentalPeriods || [
    { id: 'morning', name: 'فترة صباحية', startTime: '08:00', endTime: '12:00', defaultPrice: 2000 },
    { id: 'nap', name: 'فترة القيلولة', startTime: '12:00', endTime: '18:00', defaultPrice: 2500 },
    { id: 'night', name: 'فترة الليل', startTime: '18:00', endTime: '08:00', defaultPrice: 4000 }
  ];

  const checkInTime = guest.checkInTime || '08:00';
  const checkInDate = guest.checkInDate || getLocalDateString();
  
  const selectedPeriods = guest.selectedPeriods || {};
  const hasSelected = Object.values(selectedPeriods).some(v => v > 0);
  if (!hasSelected) {
    return {};
  }

  // Calculate filledPreRegistered consecutive periods starting from check-in time
  const filledPreRegistered = getFilledPeriods(checkInTime, selectedPeriods, periods);

  // Calculate when their paid stay ends
  const periodCheckout = calculatePeriodCheckout(checkInDate, checkInTime, filledPreRegistered, periods);
  const expectedCheckOutMillis = periodCheckout.expectedMillis;

  const endMillis = guest.checkoutConfirmed
    ? (guest.actualCheckOutDate ? new Date(guest.actualCheckOutDate).getTime() : Date.now())
    : Date.now();

  const activePeriods = { ...filledPreRegistered };

  // Only calculate extra consumed periods if they stayed past the paid checkout time
  if (endMillis > expectedCheckOutMillis) {
    const extraConsumed = getConsumedPeriods(
      periodCheckout.checkOutDate,
      periodCheckout.checkOutTime,
      endMillis,
      periods
    );
    periods.forEach(p => {
      activePeriods[p.id] = (activePeriods[p.id] || 0) + (extraConsumed[p.id] || 0);
    });
  }

  return activePeriods;
};

export const defaultServiceItems: ServiceItem[] = [
  {
    id: "wifi-1",
    nameAr: "اشتراك واي فاي (24 ساعة)",
    nameEn: "24h Wi-Fi Pass",
    category: "wifi",
    price: 200,
    costPrice: 20,
    trackInventory: false,
    unit: "يوم",
    description: "رمز وصول للإنترنت عالي السرعة لمدة 24 ساعة متواصلة",
    isAvailable: true
  },
  {
    id: "wifi-2",
    nameAr: "كود واي فاي سريع (ساعتين)",
    nameEn: "2h Express Wi-Fi",
    category: "wifi",
    price: 100,
    costPrice: 10,
    trackInventory: false,
    unit: "كود",
    description: "وصول سريع للإنترنت لمدة ساعتين مناسبة للقيلولة والزيارة السريعة",
    isAvailable: true
  },
  {
    id: "wifi-3",
    nameAr: "اشتراك واي فاي أسبوعي VIP",
    nameEn: "Weekly VIP Wi-Fi",
    category: "wifi",
    price: 800,
    costPrice: 80,
    trackInventory: false,
    unit: "أسبوع",
    description: "تغطية كاملة مع أولوية سرعة فائقة للأجهزة المتعددة لمدة 7 أيام",
    isAvailable: true
  },

  {
    id: "snack-1",
    nameAr: "قارورة ماء معدني",
    nameEn: "Mineral Water Bottle",
    category: "snacks_beverages",
    price: 50,
    costPrice: 25,
    stockQuantity: 60,
    minStockAlert: 10,
    trackInventory: true,
    unit: "قارورة",
    description: "ماء معدني طبيعي بارد أو دافئ (0.5 لتر أو 1.5 لتر)",
    isAvailable: true,
    variants: [
      { id: "var-water-05", name: "حجم صغير 0.5L", price: 50, stockQuantity: 35 },
      { id: "var-water-15", name: "حجم كبير 1.5L", price: 90, stockQuantity: 25 }
    ]
  },
  {
    id: "snack-2",
    nameAr: "قهوة ساخنة ممتازة",
    nameEn: "Hot Premium Coffee",
    category: "snacks_beverages",
    price: 80,
    costPrice: 30,
    stockQuantity: 100,
    minStockAlert: 15,
    trackInventory: true,
    unit: "كأس",
    description: "قهوة إيطالية أو عربية طازجة محضرة فوراً",
    isAvailable: true,
    variants: [
      { id: "var-c1", name: "قهوة سوداء (أسبرسو)", price: 80 },
      { id: "var-c2", name: "قهوة بالحليب (Capuchino)", price: 100 },
      { id: "var-c3", name: "قهوة حليب مضاعف (Latte)", price: 120 }
    ]
  },
  {
    id: "snack-3",
    nameAr: "شاي بالنعناع / شاي أحمر",
    nameEn: "Mint / Red Tea",
    category: "snacks_beverages",
    price: 50,
    costPrice: 15,
    stockQuantity: 80,
    minStockAlert: 15,
    trackInventory: true,
    unit: "كأس",
    description: "شاي منعش ساخن بالنعناع الطازج أو الأعشاب",
    isAvailable: true
  },
  {
    id: "snack-4",
    nameAr: "مشروب غازي بارد (33cl)",
    nameEn: "Cold Soft Drink",
    category: "snacks_beverages",
    price: 100,
    costPrice: 65,
    stockQuantity: 45,
    minStockAlert: 10,
    trackInventory: true,
    unit: "علبة",
    description: "تشكيلة مشروبات غازية متنوعة باردة",
    isAvailable: true
  },
  {
    id: "snack-5",
    nameAr: "سندويتش خفيف / كرواسون",
    nameEn: "Snack Sandwich / Croissant",
    category: "snacks_beverages",
    price: 150,
    costPrice: 85,
    stockQuantity: 25,
    minStockAlert: 5,
    trackInventory: true,
    unit: "قطعة",
    description: "وجبة خفيفة، سندويتش جبن أو كرواسون طازج",
    isAvailable: true
  },
  {
    id: "snack-6",
    nameAr: "شوكولاطة ومقرمشات",
    nameEn: "Chocolate & Chips",
    category: "snacks_beverages",
    price: 100,
    costPrice: 60,
    stockQuantity: 30,
    minStockAlert: 8,
    trackInventory: true,
    unit: "علبة",
    description: "رقائق بطاطس أو ألواح شوكولاطة محشوة",
    isAvailable: true
  },

  {
    id: "fridge-1",
    nameAr: "قارورة ماء معدني كبيرة (1.5 لتر)",
    nameEn: "Large Mineral Water Bottle (1.5L)",
    category: "fridge",
    price: 90,
    costPrice: 45,
    stockQuantity: 60,
    minStockAlert: 15,
    trackInventory: true,
    unit: "قارورة",
    description: "قارورة ماء معدني مبردة من الثلاجة، حجم كبير 1.5 لتر",
    isAvailable: true
  },
  {
    id: "fridge-2",
    nameAr: "قارورة ماء معدني صغيرة (0.5 لتر)",
    nameEn: "Small Mineral Water Bottle (0.5L)",
    category: "fridge",
    price: 50,
    costPrice: 25,
    stockQuantity: 80,
    minStockAlert: 20,
    trackInventory: true,
    unit: "قارورة",
    description: "قارورة ماء معدني مبردة من الثلاجة، حجم صغير 0.5 لتر",
    isAvailable: true
  },
  {
    id: "fridge-3",
    nameAr: "مشروب غازي بارد",
    nameEn: "Cold Soft Drink",
    category: "fridge",
    price: 120,
    costPrice: 60,
    stockQuantity: 40,
    minStockAlert: 10,
    trackInventory: true,
    unit: "علبة",
    description: "مشروب غازي بارد من الثلاجة (33cl)",
    isAvailable: true
  },
  {
    id: "fridge-4",
    nameAr: "قهوة باردة معلبة",
    nameEn: "Cold Canned Coffee",
    category: "fridge",
    price: 100,
    costPrice: 50,
    stockQuantity: 30,
    minStockAlert: 8,
    trackInventory: true,
    unit: "علبة",
    description: "قهوة باردة جاهزة محفوظة في الثلاجة",
    isAvailable: true
  },
  {
    id: "fridge-5",
    nameAr: "علبة شوكولاطة",
    nameEn: "Chocolate Box",
    category: "fridge",
    price: 250,
    costPrice: 130,
    stockQuantity: 20,
    minStockAlert: 5,
    trackInventory: true,
    unit: "علبة",
    description: "علبة شوكولاطة فاخرة محفوظة في الثلاجة",
    isAvailable: true
  },

  {
    id: "shower-1",
    nameAr: "جلسة دوش ماء ساخن + منشفة معقمة",
    nameEn: "Hot Shower + Sterilized Towel",
    category: "shower",
    price: 250,
    costPrice: 50,
    trackInventory: false,
    unit: "جلسة",
    description: "استخدام كابينة الدوش بالماء الساخن مع منشفة معقمة ومستلزمات نظافة شخصية (30 دقيقة)",
    isAvailable: true
  },
  {
    id: "shower-2",
    nameAr: "خدمة دوش عادي سريع",
    nameEn: "Quick Standard Shower",
    category: "shower",
    price: 150,
    costPrice: 20,
    trackInventory: false,
    unit: "جلسة",
    description: "جلسة استحمام سريعة في الكابينات المتاحة",
    isAvailable: true
  },

  {
    id: "other-1",
    nameAr: "خدمة غسيل وكي الملابس",
    nameEn: "Laundry & Ironing Service",
    category: "other",
    price: 400,
    costPrice: 100,
    trackInventory: false,
    unit: "مجموعة",
    description: "غسيل معقم وكي احترافي لملابس النزيل",
    isAvailable: true
  },
  {
    id: "other-2",
    nameAr: "حفظ الأمانات والحقائب",
    nameEn: "Luggage Storage",
    category: "other",
    price: 200,
    costPrice: 0,
    trackInventory: false,
    unit: "حقيبة/يوم",
    description: "تأمين وحفظ حقائب وأمتعة المسافرين والنزلاء في قاعة الأمانات",
    isAvailable: true
  },
  {
    id: "other-3",
    nameAr: "طباعة ونسخ وثائق",
    nameEn: "Document Printing & Scanning",
    category: "other",
    price: 20,
    costPrice: 5,
    trackInventory: false,
    unit: "صفحة",
    description: "طباعة وثائق وبطاقات هويت للنزلاء والزوار",
    isAvailable: true
  }
];

export const defaultServiceFacilities: ServiceFacilityUnit[] = [
  { id: "fac-shower-1", name: "كابينة دوش رقم 1 (ماء ساخن)", type: "shower", status: "available", expectedDurationMinutes: 30 },
  { id: "fac-shower-2", name: "كابينة دوش رقم 2 (ماء ساخن)", type: "shower", status: "available", expectedDurationMinutes: 30 },
  { id: "fac-shower-3", name: "كابينة دوش رقم 3 (ماء ساخن)", type: "shower", status: "available", expectedDurationMinutes: 30 },
  { id: "fac-wifi-1", name: "شبكة الواي فاي الرئيسية (Fiber 100M)", type: "wifi", status: "available" }
];

export const saveServiceItems = (items: ServiceItem[]) => {
  persistLocalDatabase("hotel_palms_service_items", "service_items", items);
};

export const loadServiceItems = (): ServiceItem[] => {
  const data = getLocalStorageItem("hotel_palms_service_items");
  if (data) {
    try {
      const parsed = JSON.parse(data) as ServiceItem[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {
      // fallback
    }
  }
  return defaultServiceItems;
};

export const saveServiceFacilities = (facilities: ServiceFacilityUnit[]) => {
  persistLocalDatabase("hotel_palms_service_facilities", "service_facilities", facilities);
};

export const loadServiceFacilities = (): ServiceFacilityUnit[] => {
  const data = getLocalStorageItem("hotel_palms_service_facilities");
  if (data) {
    try {
      const parsed = JSON.parse(data) as ServiceFacilityUnit[];
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch (e) {
      // fallback
    }
  }
  return defaultServiceFacilities;
};

export const saveServiceOrders = (orders: ServiceOrder[]) => {
  persistLocalDatabase("hotel_palms_service_orders", "service_orders", orders);
};

export const loadServiceOrders = (): ServiceOrder[] => {
  const data = getLocalStorageItem("hotel_palms_service_orders");
  if (data) {
    try {
      const parsed = JSON.parse(data) as ServiceOrder[];
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      // fallback
    }
  }
  return [];
};

export const saveFinanceTransactions = (transactions: FinanceTransaction[]) => {
  persistLocalDatabase("hotel_palms_finance_transactions", "finance_transactions", transactions);
};

export const loadFinanceTransactions = (): FinanceTransaction[] => {
  const data = getLocalStorageItem("hotel_palms_finance_transactions");
  if (data) {
    try {
      const parsed = JSON.parse(data) as FinanceTransaction[];
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      // fallback
    }
  }
  return [];
};

export const defaultShowerUnits: ShowerUnit[] = [
  { id: "D-1", name: "دوش 1", floor: "1", floorName: "الطابق الأول", rentalPrice: 200, durationMinutes: 30, status: "available" },
  { id: "D-2", name: "دوش 2", floor: "1", floorName: "الطابق الأول", rentalPrice: 200, durationMinutes: 30, status: "available" },
  { id: "D-3", name: "دوش 3", floor: "1", floorName: "الطابق الأول", rentalPrice: 200, durationMinutes: 30, status: "available" },
  { id: "D-4", name: "دوش 4", floor: "1", floorName: "الطابق الأول", rentalPrice: 200, durationMinutes: 30, status: "available" }
];





