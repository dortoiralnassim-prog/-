import React, { useState, useEffect, useRef, useMemo } from 'react';
import { motion, AnimatePresence, useDragControls } from 'motion/react';
import { Guest, UserRole, AppNote, NotePriority, RoomStatusValue, RoomStatus, StaffReminder, HotelSettings, AppNotification, NotificationType, UserProfile, ServiceItem, ServiceFacilityUnit, ServiceOrder, FinanceTransaction, ShowerUnit, RoomBooking } from './types';
import { loadGuests, saveGuests, loadNotes, saveNotes, generateId, loadRoomStatuses, saveRoomStatuses, loadStaffReminders, saveStaffReminders, loadHotelSettings, saveHotelSettings, addDaysToDateString, calculateNights, getRequiredPaidNights, calculatePeriodCheckout, calculateGuestTotalCost, getFilledPeriods, getGuestActivePeriods, getAdjustedCheckInDate, getLocalDateString, loadServiceItems, saveServiceItems, loadServiceFacilities, saveServiceFacilities, loadServiceOrders, saveServiceOrders, loadShowerUnits, saveShowerUnits, loadBookings, saveBookings, loadFinanceTransactions, saveFinanceTransactions } from './utils';
import { requestPersistentStorage, getOrRestoreCollection, persistLocalDatabase, getLocalStorageItem } from './localDb';
import GuestForm from './components/GuestForm';
import GuestRegistry from './components/GuestRegistry';
import PrintableForm from './components/PrintableForm';
import SettingsScreen from './components/SettingsScreen';
import EconomicServicesView from './components/EconomicServicesView';
import OnlineBookingsView from './components/OnlineBookingsView';
import FridgeView from './components/FridgeView';
import { BrandLogo } from './components/BrandLogo';
import RoomMapView from './components/RoomMapView';
import ParliamentRoomsView from './components/ParliamentRoomsView';
import StaffRemindersModal from './components/StaffRemindersModal';
import { LogOut, Lock, MessageSquareText, Shield, BookOpen, Key, Eye, EyeOff, Sun, Moon, UserPlus, Edit3, Palette, Sparkles, LayoutTemplate, Sliders, Menu, MoreHorizontal, Bell, Receipt, ChevronDown, ChevronUp, Check, Minimize2, Maximize2, Users, Award, Database, Keyboard, Printer, ChevronRight, ChevronLeft, Wrench, UserCheck, Settings, Clock, Phone, AlertTriangle, Calendar, DollarSign, Info, Save, ShoppingBag, Globe, Refrigerator } from 'lucide-react';


// Firebase imports
import { db, auth, OperationType, handleFirestoreError, isPlaceholderConfig } from './firebase';
import { collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, getDocFromServer } from 'firebase/firestore';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, User, signInAnonymously } from 'firebase/auth';

// Helper to dynamically check for Master Admin status based on lowercase username
const MASTER_USERNAMES = ['admin', 'manager', 'supervisor', 'hotel', 'inn', 'reception', 'staff'];
const isMasterAdminEmail = (email: string | null | undefined): boolean => {
  if (!email) return false;
  const lower = email.toLowerCase().trim();
  const username = lower.split('@')[0];
  return MASTER_USERNAMES.includes(username);
};

// Safe helper to parse local date string avoiding timezone/UTC offset day shift bugs (handles both YYYY-MM-DD and DD/MM/YYYY)
const parseLocalYMD = (dateStr: string | null | undefined): { year: number, month: number, day: number } | null => {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const parts = dateStr.trim().split(/[-/]/).map(p => parseInt(p, 10));
  if (parts.length < 3 || parts.some(isNaN)) return null;
  
  // If the last part has 4 digits, it's DD/MM/YYYY format
  if (parts[2] >= 1000) {
    return {
      year: parts[2],
      month: Math.max(0, Math.min(11, parts[1] - 1)), // 0-indexed in JS
      day: parts[0]
    };
  }
  // Otherwise, assume YYYY-MM-DD format
  return {
    year: parts[0],
    month: Math.max(0, Math.min(11, parts[1] - 1)), // 0-indexed in JS
    day: parts[2]
  };
};

// Formats overdue minutes into detailed Arabic text (X days, Y hours, Z minutes)
const formatDelayTime = (minutes: number): string => {
  if (minutes <= 0) return '0 دقيقة';
  const days = Math.floor(minutes / (24 * 60));
  const remainingMinutesAfterDays = minutes % (24 * 60);
  const hours = Math.floor(remainingMinutesAfterDays / 60);
  const finalMinutes = remainingMinutesAfterDays % 60;

  const parts = [];
  if (days > 0) {
    if (days === 1) parts.push('يوم واحد');
    else if (days === 2) parts.push('يومين');
    else if (days >= 3 && days <= 10) parts.push(`${days} أيام`);
    else parts.push(`${days} يوماً`);
  }
  if (hours > 0) {
    if (hours === 1) parts.push('ساعة واحدة');
    else if (hours === 2) parts.push('ساعتين');
    else if (hours >= 3 && hours <= 10) parts.push(`${hours} ساعات`);
    else parts.push(`${hours} ساعة`);
  }
  if (finalMinutes > 0 || parts.length === 0) {
    if (finalMinutes === 1) parts.push('دقيقة واحدة');
    else if (finalMinutes === 2) parts.push('دقيقتين');
    else if (finalMinutes >= 3 && finalMinutes <= 10) parts.push(`${finalMinutes} دقائق`);
    else parts.push(`${finalMinutes} دقيقة`);
  }
  return parts.join(' و ');
};

export default function App() {
  const [role, setRole] = useState<UserRole>('receptionist');
  const [isAppLocked, setIsAppLocked] = useState(false);
  const [globalAlert, setGlobalAlert] = useState<{ message: string; type: 'success' | 'warning' } | null>(null);

  const collapsedDragControls = useDragControls();
  const expandedDragControls = useDragControls();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const originalAlert = window.alert;
    window.alert = (message: any) => {
      const msgStr = String(message ?? '');
      const isSuccess = msgStr.includes('بنجاح') || msgStr.includes('تم') || msgStr.includes('نجاح') || msgStr.includes('تأكيد');
      setGlobalAlert({
        message: msgStr,
        type: isSuccess ? 'success' : 'warning'
      });
    };
    return () => {
      window.alert = originalAlert;
    };
  }, []);
  const [activeTab, setActiveTab] = useState<'form' | 'registry' | 'notes' | 'settings' | 'rooms' | 'accounting' | 'profiles' | 'services' | 'bookings' | 'fridge'>('rooms'); // Default to rooms (Room Map)
  const [receptionistPin, setReceptionistPin] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('receptionistPin') || '1111';
    }
    return '1111';
  });
  const [policePin, setPolicePin] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('policePin') || '2222';
    }
    return '2222';
  });
  
  // Real-time synced memory arrays (bootstrapped with local backup cache first)
  const [guests, setGuests] = useState<Guest[]>(() => loadGuests());
  const [bookings, setBookings] = useState<RoomBooking[]>(() => loadBookings());
  const [financeTransactions, setFinanceTransactions] = useState<FinanceTransaction[]>(() => loadFinanceTransactions());

  const handleRecordFinanceIncome = (tx: FinanceTransaction) => {
    setFinanceTransactions(prev => {
      const next = [tx, ...prev];
      saveFinanceTransactions(next);
      return next;
    });
  };
  const [guestPrefillData, setGuestPrefillData] = useState<{ firstNameAr?: string; phoneNumber?: string; checkInDate?: string; checkOutDate?: string; notes?: string } | null>(null);

  // Clear any online-booking prefill once the user navigates away from the registration form,
  // so a subsequent blank "new guest" registration doesn't reuse stale booking data.
  useEffect(() => {
    if (activeTab !== 'form') {
      setGuestPrefillData(null);
    }
  }, [activeTab]);
  const [serviceItems, setServiceItems] = useState<ServiceItem[]>(() => loadServiceItems());
  const [serviceFacilities, setServiceFacilities] = useState<ServiceFacilityUnit[]>(() => loadServiceFacilities());
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>(() => loadServiceOrders());

  const handleUpdateServiceItems = (items: ServiceItem[]) => {
    setServiceItems(items);
    saveServiceItems(items);
  };

  const handleUpdateServiceFacilities = (facilities: ServiceFacilityUnit[]) => {
    setServiceFacilities(facilities);
    saveServiceFacilities(facilities);
  };

  const handleAddServiceOrder = (order: ServiceOrder, guestToUpdate?: { guestId: string; charge?: { id: string; name: string; amount: number; quantity: number; date: string; category?: string }; charges?: { id: string; name: string; amount: number; quantity: number; date: string; category?: string }[] }) => {
    setServiceOrders(prev => {
      const next = [order, ...prev];
      saveServiceOrders(next);
      return next;
    });

    if (guestToUpdate) {
      setGuests(prevGuests => {
        const nextGuests = prevGuests.map(g => {
          if (g.id === guestToUpdate.guestId) {
            const currentCharges = g.customServiceCharges || [];
            const newCharges = guestToUpdate.charges 
              ? guestToUpdate.charges 
              : guestToUpdate.charge 
                ? [guestToUpdate.charge] 
                : [];
            return {
              ...g,
              customServiceCharges: [...currentCharges, ...newCharges]
            };
          }
          return g;
        });
        saveGuests(nextGuests);
        return nextGuests;
      });
    }
  };
  const [notes, setNotes] = useState<AppNote[]>(() => loadNotes());
  const [roomStatuses, setRoomStatuses] = useState<Record<string, RoomStatusValue>>(() => loadRoomStatuses());
  const [showerUnits, setShowerUnits] = useState<ShowerUnit[]>(() => loadShowerUnits());
  const handleUpdateShowerUnits = (updated: ShowerUnit[]) => {
    setShowerUnits(updated);
    saveShowerUnits(updated);
  };
  const [reminders, setReminders] = useState<StaffReminder[]>(() => loadStaffReminders());
  const [isRemindersOpen, setIsRemindersOpen] = useState(false);
  const [activeAlarmReminder, setActiveAlarmReminder] = useState<StaffReminder | null>(null);

  const [hotelSettings, setHotelSettingsRaw] = useState<HotelSettings>(() => loadHotelSettings());
  const setHotelSettings = (newVal: HotelSettings | ((prev: HotelSettings) => HotelSettings)) => {
    if (typeof newVal === 'function') {
      setHotelSettingsRaw((prev) => {
        const res = newVal(prev);
        if (res && res.optionalFatherAndMotherName === undefined) {
          res.optionalFatherAndMotherName = true;
        }
        return res;
      });
    } else {
      const res = { ...newVal };
      if (res && res.optionalFatherAndMotherName === undefined) {
        res.optionalFatherAndMotherName = true;
      }
      setHotelSettingsRaw(res);
    }
  };

  const [isLocalDbOnly, setIsLocalDbOnly] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const stored = getLocalStorageItem('hotel_palms_use_local_db_only');
      if (stored !== null) {
        return stored === 'true';
      }
    }
    return isPlaceholderConfig;
  });

  const subNavRef = useRef<HTMLDivElement>(null);
  const [subNavDrag, setSubNavDrag] = useState({ isDragging: false, startX: 0, scrollLeft: 0 });

  const handleSubNavMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!subNavRef.current) return;
    const scrollContainer = subNavRef.current;
    const startX = e.pageX - scrollContainer.offsetLeft;
    const scrollLeft = scrollContainer.scrollLeft;
    setSubNavDrag({
      isDragging: true,
      startX,
      scrollLeft
    });
  };

  const handleSubNavMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!subNavRef.current || !subNavDrag.isDragging) return;
    e.preventDefault();
    const scrollContainer = subNavRef.current;
    const x = e.pageX - scrollContainer.offsetLeft;
    const walk = (x - subNavDrag.startX) * 1.5;
    scrollContainer.scrollLeft = subNavDrag.scrollLeft - walk;
  };

  const handleSubNavMouseUpOrLeave = () => {
    if (subNavDrag.isDragging) {
      setSubNavDrag(prev => ({ ...prev, isDragging: false }));
    }
  };

  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      const stored = getLocalStorageItem("hotel-palms-notifications");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [profiles, setProfiles] = useState<UserProfile[]>(() => {
    try {
      const saved = localStorage.getItem("local_staff_profiles");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isPageSettingsOpen, setIsPageSettingsOpen] = useState(false);
  
  // Real-time rental period overdue alerts persistent manager states
  const [dismissedOverdueIds, setDismissedOverdueIds] = useState<string[]>(() => {
    try {
      const stored = localStorage.getItem("hotel_palms_dismissed_overdue_ids");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [isOverdueHubCollapsed, setIsOverdueHubCollapsed] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem("hotel_palms_overdue_hub_collapsed");
      return stored ? JSON.parse(stored) : false;
    } catch {
      return false;
    }
  });

  const [isOverdueHubHidden, setIsOverdueHubHidden] = useState<boolean>(() => {
    try {
      const stored = localStorage.getItem("hotel_palms_overdue_hub_hidden");
      return stored ? JSON.parse(stored) : false;
    } catch {
      return false;
    }
  });

  const handleDismissOverdueAlert = (guestId: string) => {
    setDismissedOverdueIds(prev => {
      const next = [...prev, guestId];
      localStorage.setItem("hotel_palms_dismissed_overdue_ids", JSON.stringify(next));
      return next;
    });
  };

  const handleResetDismissedOverdueAlerts = () => {
    setDismissedOverdueIds([]);
    localStorage.removeItem("hotel_palms_dismissed_overdue_ids");
  };

  const handleToggleOverdueHubCollapsed = () => {
    setIsOverdueHubCollapsed(prev => {
      const next = !prev;
      localStorage.setItem("hotel_palms_overdue_hub_collapsed", JSON.stringify(next));
      return next;
    });
  };

  const handleToggleOverdueHubHidden = (hidden: boolean) => {
    setIsOverdueHubHidden(hidden);
    localStorage.setItem("hotel_palms_overdue_hub_hidden", JSON.stringify(hidden));
  };

  const [pageConfigs, setPageConfigs] = useState<Record<string, any>>(() => {
    if (typeof window !== 'undefined') {
      const saved = getLocalStorageItem('hotel_palms_page_configs');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          // Fallback on json corrupt
        }
      }
    }
    return {
      rooms: {
        viewMode: 'grid',
        showOccupantNames: true,
        defaultFloor: 'all'
      },
      form: {
        defaultNationality: 'جزائرية',
        defaultIdType: 'بطاقة تعريف وطنية',
        showKeyboardAssistant: false
      },
      registry: {
        registryDensity: 'spacious',
        pageSize: '20',
        policeOnlyFilter: false
      },
      notes: {
        enableAlertAudio: true,
        defaultChannel: 'all'
      },
      accounting: {
        currency: 'DZD',
        defaultNightlyRate: 0
      }
    };
  });

  const [viewMode, setViewMode] = useState<'grid' | 'circular'>(() => {
    return 'grid'; // will be synced with pageConfigs or default to grid
  });

  const [settingsSection, setSettingsSection] = useState<'info' | 'rooms_config'>('info');
  const [formHeaderActions, setFormHeaderActions] = useState<{
    onSave: () => void;
    onSaveAndPrint: () => void;
    onPreviewPrint: () => void;
  } | null>(null);

  // Sync viewMode with pageConfigs on load
  useEffect(() => {
    if (pageConfigs?.rooms?.viewMode) {
      setViewMode(pageConfigs.rooms.viewMode);
    }
  }, [pageConfigs]);

  const handleSetViewModeGlobal = (mode: 'grid' | 'circular') => {
    setViewMode(mode);
    handleSavePageConfigs('rooms', {
      ...pageConfigs.rooms,
      viewMode: mode
    });
  };

  const handleSavePageConfigs = (tab: string, updatedConfigs: Record<string, any>) => {
    setPageConfigs(prev => {
      const next = { ...prev, [tab]: updatedConfigs };
      localStorage.setItem('hotel_palms_page_configs', JSON.stringify(next));
      return next;
    });
  };

  const handleSaveProfile = async (profileData: UserProfile) => {
    setProfiles((prev) => {
      const filtered = prev.filter((p) => p.username.toLowerCase() !== profileData.username.toLowerCase());
      const updated = [...filtered, profileData];
      localStorage.setItem("local_staff_profiles", JSON.stringify(updated));
      return updated;
    });

    if (firebaseUser && !firebaseUser.uid.startsWith('local_receptionist_') && !firebaseUser.uid.startsWith('police_bypass_')) {
      try {
        await setDoc(doc(db, 'profiles', profileData.username.toLowerCase()), profileData);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `profiles/${profileData.username}`);
      }
    }
  };

  const handleDeleteProfile = async (username: string) => {
    setProfiles((prev) => {
      const updated = prev.filter((p) => p.username.toLowerCase() !== username.toLowerCase());
      localStorage.setItem("local_staff_profiles", JSON.stringify(updated));
      return updated;
    });

    if (firebaseUser && !firebaseUser.uid.startsWith('local_receptionist_') && !firebaseUser.uid.startsWith('police_bypass_')) {
      try {
        await deleteDoc(doc(db, 'profiles', username.toLowerCase()));
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `profiles/${username}`);
      }
    }
  };

  const handleUpdateHotelSettings = async (settings: HotelSettings) => {
    const updated = { ...settings, lastModified: Date.now() };
    setHotelSettings(updated);
    saveHotelSettings(updated);
    
    // Sync to Firestore
    if (firebaseUser && !firebaseUser.uid.startsWith('local_receptionist_') && !firebaseUser.uid.startsWith('police_bypass_')) {
      try {
        await setDoc(doc(db, 'settings', 'hotel_info'), updated);
      } catch (error) {
        console.error("Failed to sync hotel settings to Firestore: ", error);
      }
    }
  };

  const [firebaseUser, setFirebaseUser] = useState<User | null>(() => {
    return {
      uid: 'local_receptionist_secret_admin',
      isAnonymous: false,
      displayName: 'المدير العام (دخول سري آمن)',
      email: 'manager@hotel-or-inn.com',
      emailVerified: true,
    } as unknown as User;
  });
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  const [isDbRestored, setIsDbRestored] = useState(false);
  const isExplicitSignOutRef = useRef(false);

  // Authorized emails list
  const [authorizedEmails, setAuthorizedEmails] = useState<string[]>([
    'manager@hotel-or-inn.com',
    'admin@hotel-or-inn.com',
    'receptionist@hotel-or-inn.com'
  ]);
  const [manualUsers, setManualUsers] = useState<{username: string, password: string}[]>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('manualUsers');
      return saved ? JSON.parse(saved) : [];
    }
    return [];
  });
  const [authError, setAuthError] = useState<string | null>(null);

  const [printingGuest, setPrintingGuest] = useState<Guest | null>(null);
  const [editingGuest, setEditingGuest] = useState<Guest | null>(null);
  const [isEnteringData, setIsEnteringData] = useState(false);
  const [isRoomPanelOpen, setIsRoomPanelOpen] = useState(false);
  const [isMobileMoreOpen, setIsMobileMoreOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isStaffMenuOpen, setIsStaffMenuOpen] = useState(false);
  const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
  const [selectedRoomGlobal, setSelectedRoomGlobal] = useState<string | null>(null);

  const [collapsedNotificationIds, setCollapsedNotificationIds] = useState<string[]>(() => {
    try {
      const stored = getLocalStorageItem("hotel_palms_collapsed_notifications");
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  });

  const [selectedNotificationCategory, setSelectedNotificationCategory] = useState<string | null>(null);
  const [expandedNotificationGroups, setExpandedNotificationGroups] = useState<Record<string, boolean>>({});

  const toggleCollapseNotification = (id: string) => {
    setCollapsedNotificationIds(prev => {
      const updated = prev.includes(id) 
        ? prev.filter(item => item !== id) 
        : [...prev, id];
      localStorage.setItem("hotel_palms_collapsed_notifications", JSON.stringify(updated));
      return updated;
    });
  };
  const darkMode = false;

  const currentUsername = firebaseUser?.email?.split('@')[0] || (role === 'police' ? 'الشرطة_الوطنية' : 'receptionist');
  const unreadNotes = notes.filter(n => {
    const isForChannel = n.channel === 'all' || (role === 'receptionist' && n.channel === 'internal') || !n.channel;
    return isForChannel && !n.readBy?.includes(currentUsername);
  });

  const pendingNotifications = notifications.filter(n => {
    const isUnconfirmed = !n.confirmedBy?.includes(currentUsername);
    if (role === 'police') {
      // For police: show coordinator chat, check-ins, and check-outs only
      return isUnconfirmed && (n.type === 'police_message' || n.type === 'new_guest' || n.type === 'guest_checkout');
    }
    return isUnconfirmed;
  });

  // Dynamic overdue guest calculations for real-time notification alerts
  const overdueGuestAlerts = useMemo(() => {
    if (hotelSettings?.enableApprovedRentalCalculation === false) return [];

    const activeGuests = guests.filter(g => !g.checkoutConfirmed);
    const now = Date.now();

    return activeGuests.map(g => {
      let checkInMillis = 0;
      if (g.checkInDate && g.checkInTime) {
        try {
          checkInMillis = new Date(`${g.checkInDate}T${g.checkInTime}`).getTime();
        } catch {
          checkInMillis = 0;
        }
      }
      if (!checkInMillis || isNaN(checkInMillis)) {
        const ts = g.timestamp;
        if (ts) {
          if (typeof ts === 'number') {
            checkInMillis = ts;
          } else if (typeof (ts as any).toDate === 'function') {
            checkInMillis = (ts as any).toDate().getTime();
          } else if (typeof (ts as any).seconds === 'number') {
            checkInMillis = (ts as any).seconds * 1000;
          } else {
            const parsed = new Date(ts as any).getTime();
            checkInMillis = isNaN(parsed) ? now : parsed;
          }
        } else {
          checkInMillis = now;
        }
      }

      let expectedCheckOutMillis = checkInMillis;

      const hourlyRate = g.baseRate || hotelSettings?.hourlyRate || 500;
      const paidAmount = typeof g.paidAmount === 'number' ? g.paidAmount : 0;
      const pricingMode = hotelSettings?.globalPricingMode || g.pricingMode || 'daily';

      if (pricingMode === 'hourly') {
        // Calculate paid hours
        const paidHours = hourlyRate > 0 ? Math.floor(paidAmount / hourlyRate) : g.stayDurationHours || 3;
        const totalHours = Math.max(1, paidHours) + (g.extraPaidHours || 0);
        expectedCheckOutMillis = checkInMillis + (totalHours * 60 * 60 * 1000);
      } else {
        // Daily mode
        const targetDateStr = g.isIndefiniteStay ? g.expectedCheckOutDate : g.checkOutDate;
        const inDate = new Date(checkInMillis);
        const [endH, endM] = (hotelSettings?.defaultCheckOutTime || "12:00").split(':').map(Number);
        
        if (targetDateStr) {
          try {
            const parts = targetDateStr.split('-');
            let outDate: Date;
            if (parts.length === 3) {
              outDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
            } else {
              outDate = new Date(targetDateStr);
            }
            outDate.setHours(endH, endM, 0, 0);
            expectedCheckOutMillis = outDate.getTime();
          } catch {
            const outDate = new Date(inDate);
            outDate.setDate(inDate.getDate() + 1);
            outDate.setHours(endH, endM, 0, 0);
            expectedCheckOutMillis = outDate.getTime();
          }
        } else {
          const dailyRate = g.baseRate || hotelSettings?.defaultRatePerNight || 0;
          const paidNights = dailyRate > 0 ? Math.floor(paidAmount / dailyRate) : 1;
          const totalNights = Math.max(1, paidNights);
          
          const outDate = new Date(inDate);
          outDate.setDate(inDate.getDate() + totalNights);
          outDate.setHours(endH, endM, 0, 0);
          expectedCheckOutMillis = outDate.getTime();
        }
      }

      // Check if overdue
      const diffMinutes = Math.floor((now - expectedCheckOutMillis) / (1000 * 60));
      const margin = 30; // 30 minutes grace margin

      if (diffMinutes > margin) {
        const delayHours = Math.ceil(diffMinutes / 60);
        const resolvedBaseRate = g.baseRate || (pricingMode === 'hourly' ? (hotelSettings?.hourlyRate || 500) : (hotelSettings?.defaultRatePerNight || 0));
        
        // Calculate precise details
        let actualNightsOrHours = 1;
        let totalCostUpToNow = 0;
        if (pricingMode === 'hourly') {
          actualNightsOrHours = Math.max(1, Math.ceil((now - checkInMillis) / (1000 * 60 * 60)));
          totalCostUpToNow = actualNightsOrHours * resolvedBaseRate;
        } else {
          actualNightsOrHours = Math.max(1, Math.ceil((now - checkInMillis) / (1000 * 60 * 60 * 24)));
          totalCostUpToNow = actualNightsOrHours * resolvedBaseRate;
        }
        const remainingRequiredPayment = Math.max(0, totalCostUpToNow - paidAmount);

        const computedPaidNightsCount = pricingMode === 'hourly' 
          ? (hourlyRate > 0 ? Math.floor(paidAmount / hourlyRate) : g.stayDurationHours || 3)
          : (g.paidDays !== undefined && g.paidDays !== null && g.paidDays >= 0 ? g.paidDays : (resolvedBaseRate > 0 ? Math.floor(paidAmount / resolvedBaseRate) : 1));

        return {
          id: g.id,
          guestName: `${g.firstNameAr || ''} ${g.lastNameAr || ''}`.trim() || `نزيل الغرفة ${g.roomNumber}`,
          roomNumber: g.roomNumber,
          delayMinutes: diffMinutes,
          isNewPeriod: diffMinutes > 240, // 4 hours delay is considered a new period
          penaltyFee: delayHours * (hotelSettings?.hourlyRate || 500),
          classificationName: pricingMode === 'hourly' ? 'إيجار ساعي' : 'إيجار يومي',
          isPaid: !!g.isPaid,
          paidDays: g.paidDays ?? 0,
          phoneNumber: g.phoneNumber || 'غير مسجل',
          checkInDate: g.checkInDate,
          checkInTime: g.checkInTime || '12:00',
          checkOutDate: g.isIndefiniteStay ? (g.expectedCheckOutDate || 'مفتوح') : (g.checkOutDate || 'غير محدد'),
          paidAmount: paidAmount,
          baseRate: resolvedBaseRate,
          pricingMode: pricingMode,
          actualDuration: actualNightsOrHours,
          totalCostUpToNow: totalCostUpToNow,
          remainingRequiredPayment: remainingRequiredPayment,
          idType: g.idType || 'بطاقة تعريف وطنية',
          idNumber: g.idNumber || 'غير مسجل',
          paidNightsCount: Math.max(1, computedPaidNightsCount)
        };
      }
      return null;
    }).filter(Boolean) as {
      id: string;
      guestName: string;
      roomNumber: string;
      delayMinutes: number;
      isNewPeriod: boolean;
      penaltyFee: number;
      classificationName: string;
      isPaid: boolean;
      paidDays: number;
      phoneNumber: string;
      checkInDate: string;
      checkInTime: string;
      checkOutDate: string;
      paidAmount: number;
      baseRate: number;
      pricingMode: string;
      actualDuration: number;
      totalCostUpToNow: number;
      remainingRequiredPayment: number;
      idType: string;
      idNumber: string;
      paidNightsCount: number;
    }[];
  }, [guests, hotelSettings]);

  const activeOverdueAlerts = useMemo(() => {
    return overdueGuestAlerts.filter(alert => !dismissedOverdueIds.includes(alert.id));
  }, [overdueGuestAlerts, dismissedOverdueIds]);

  // Play buzzer sound when a new guest enters late/new_period status
  const previousOverdueIdsRef = useRef<string[]>([]);
  const notifiedOverdueKeysRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (hotelSettings?.enableApprovedRentalCalculation === false) return;
    const currentOverdueIds = activeOverdueAlerts.map(a => a.id);
    const hasNewOverdue = currentOverdueIds.some(id => !previousOverdueIdsRef.current.includes(id));
    if (hasNewOverdue && currentOverdueIds.length > 0) {
      playBuzzerSound();
    }
    previousOverdueIdsRef.current = currentOverdueIds;
  }, [activeOverdueAlerts, hotelSettings?.enableApprovedRentalCalculation]);

  // Page visibility helper and automatic redirect effect
  const isPageEnabled = (pageId: string): boolean => {
    const alwaysEnabled = ['notes', 'profiles', 'services'];
    if (alwaysEnabled.includes(pageId)) return true;
    const enabled = hotelSettings?.enabledPages || ['rooms', 'registry', 'form', 'accounting', 'settings', 'notes', 'profiles', 'services', 'bookings', 'fridge'];
    return enabled.includes(pageId);
  };

  const handleNavigateGuestHub = () => {
    setEditingGuest(null);
    if (isPageEnabled('registry')) {
      setActiveTab('registry');
    } else if (isPageEnabled('form')) {
      setActiveTab('form');
    }
  };

  const handleNavigateOperationsHub = () => {
    setEditingGuest(null);
    const subpages = ['accounting', 'settings'];
    for (const p of subpages) {
      if (isPageEnabled(p)) {
        setActiveTab(p as any);
        break;
      }
    }
  };

  useEffect(() => {
    const enabled = hotelSettings?.enabledPages || ['rooms', 'registry', 'form', 'accounting', 'settings', 'notes', 'profiles', 'services', 'bookings', 'fridge'];
    const alwaysEnabled = ['notes', 'profiles', 'services'];
    if (!enabled.includes(activeTab) && !alwaysEnabled.includes(activeTab)) {
      const priority = ['rooms', 'registry', 'form', 'accounting', 'settings', 'services'];
      for (const t of priority) {
        if (enabled.includes(t)) {
          setActiveTab(t as any);
          break;
        }
      }
    }
  }, [hotelSettings?.enabledPages, activeTab]);

  // 1. Firebase Auth state listener with fast verify
  useEffect(() => {
    const unsubscribe = auth.onAuthStateChanged(async (user) => {
      if (user) {
        if (user.isAnonymous) {
          setFirebaseUser(user);
          setRole('police');
          setActiveTab('registry'); // Default view for policing
          setIsAuthLoading(false);
        } else {
          // Authenticated user. Check if authorized in DB or fallbacks
          try {
            const docSnap = await getDocFromServer(doc(db, 'settings', 'authorized_emails'));
            let allowed: string[] = [];
            if (docSnap.exists() && Array.isArray(docSnap.data()?.allowedEmails)) {
              allowed = docSnap.data().allowedEmails;
            }
            const userEmail = user.email?.toLowerCase() || '';
            const isAllowed = isMasterAdminEmail(userEmail) || allowed.map(e => e.toLowerCase()).includes(userEmail) || userEmail.endsWith('@hotel-or-inn.com');
            if (isAllowed) {
              setFirebaseUser(user);
              setRole('receptionist');
              setAuthError(null);
            } else {
              setAuthError(`اسم المستخدم (${user.email?.split('@')[0] || ''}) غير مصرح له بالولوج إلى النظام. لا يمكن لأي حساب عشوائي الدخول بدون تصريح مسبق.`);
              await signOut(auth);
              setFirebaseUser(null);
              setRole(null);
            }
          } catch (err) {
            // offline fallback
            const userEmail = user.email?.toLowerCase() || '';
            const isAllowed = isMasterAdminEmail(userEmail) || userEmail.endsWith('@hotel-or-inn.com');
            if (isAllowed) {
              setFirebaseUser(user);
              setRole('receptionist');
              setAuthError(null);
            } else {
              setAuthError(`عذراً، فشل التحقق من تصاريح هويتك من قاعدة البيانات.`);
              await signOut(auth);
              setFirebaseUser(null);
              setRole(null);
            }
          }
          setIsAuthLoading(false);
        }
      } else {
        setFirebaseUser(prev => {
          if (!isExplicitSignOutRef.current && prev && (prev.uid.startsWith('police_bypass_') || prev.uid.startsWith('local_receptionist_'))) {
            return prev; // Retain local mock police & receptionist user sessions across async triggers
          }
          setRole(null);
          return null;
        });
        setIsAuthLoading(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // 1.5 Secure Hardware-level Local Database Restoration
  useEffect(() => {
    async function initAndRestoreLocalDB() {
      try {
        await requestPersistentStorage();
        await getOrRestoreCollection('hotel-palms-guests', 'guests', guests, setGuests);
        await getOrRestoreCollection('hotel-palms-bookings', 'bookings', bookings, setBookings);
        await getOrRestoreCollection('hotel-palms-notes', 'notes', notes, setNotes);
        await getOrRestoreCollection('hotel-palms-room-statuses', 'room_statuses', roomStatuses, setRoomStatuses);
        await getOrRestoreCollection('hotel-palms-staff-reminders', 'reminders', reminders, setReminders);
        await getOrRestoreCollection('hotel-palms-hotel-settings', 'hotel_settings', hotelSettings, setHotelSettings);
        await getOrRestoreCollection('hotel-palms-notifications', 'notifications', notifications, setNotifications);
        await getOrRestoreCollection('local_staff_profiles', 'profiles', profiles, setProfiles);
      } catch (err) {
        console.error("[Local DB] Init or restore error background bypass:", err);
      } finally {
        setIsDbRestored(true);
      }
    }
    initAndRestoreLocalDB();
  }, []);

  // 1.55 Live Local Database state-watching synchronized background backup
  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-guests', 'guests', guests).catch(() => {});
    }
  }, [guests, isDbRestored]);

  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-bookings', 'bookings', bookings).catch(() => {});
    }
  }, [bookings, isDbRestored]);

  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-notes', 'notes', notes).catch(() => {});
    }
  }, [notes, isDbRestored]);

  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-room-statuses', 'room_statuses', roomStatuses).catch(() => {});
    }
  }, [roomStatuses, isDbRestored]);

  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-staff-reminders', 'reminders', reminders).catch(() => {});
    }
  }, [reminders, isDbRestored]);

  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-hotel-settings', 'hotel_settings', hotelSettings).catch(() => {});
    }
  }, [hotelSettings, isDbRestored]);

  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('hotel-palms-notifications', 'notifications', notifications).catch(() => {});
    }
  }, [notifications, isDbRestored]);



  useEffect(() => {
    if (isDbRestored) {
      persistLocalDatabase('local_staff_profiles', 'profiles', profiles).catch(() => {});
    }
  }, [profiles, isDbRestored]);

  // Handle immediate update of all React States from the local backup storage
  const handleRefreshAllLocalData = () => {
    try {
      setGuests(loadGuests());
      setNotes(loadNotes());
      setRoomStatuses(loadRoomStatuses());
      setReminders(loadStaffReminders());
      setHotelSettings(loadHotelSettings());
      
      const savedNotifs = getLocalStorageItem("hotel-palms-notifications");
      if (savedNotifs) {
        setNotifications(JSON.parse(savedNotifs));
      }
      
      const savedProfiles = localStorage.getItem("local_staff_profiles");
      if (savedProfiles) {
        setProfiles(JSON.parse(savedProfiles));
      }

      const savedRecepPin = localStorage.getItem('receptionistPin');
      if (savedRecepPin) {
        setReceptionistPin(savedRecepPin);
      }

      const savedPolicePin = localStorage.getItem('policePin');
      if (savedPolicePin) {
        setPolicePin(savedPolicePin);
      }

      const savedUsersList = localStorage.getItem('manualUsers');
      if (savedUsersList) {
        setManualUsers(JSON.parse(savedUsersList));
      }
      console.log("🔄 React State refreshed successfully from the latest Local Database!");
    } catch (e) {
      console.error("Failed to refresh state variables from Local Database:", e);
    }
  };

  // 2. Validate connection to Firestore on initial boot
  useEffect(() => {
    async function testConnection() {
      if (isPlaceholderConfig) {
        console.log("ℹ️ Default/remixed demo credentials detected. Running in seamless local-first mode.");
        return;
      }
      try {
        await getDocFromServer(doc(db, 'test', 'connection'));
      } catch (error) {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          console.warn("Firebase test connection indicates that the client is offline. Operating in local backup mode.");
        }
      }
    }
    testConnection();
  }, []);

  // 3. Real-Time Firestore Synced Subscribers (Only attach if authenticated/ready and not in local mode)
  useEffect(() => {
    if (!firebaseUser || isLocalDbOnly) return;

    const isMockUser = firebaseUser.uid.startsWith('police_bypass_') || firebaseUser.uid.startsWith('local_receptionist_');
    if (isMockUser) return;

    // A. Guests collection listener
    const unsubscribeGuests = onSnapshot(
      collection(db, 'guests'),
      (snapshot) => {
        const loaded: Guest[] = [];
        snapshot.forEach((doc) => {
          loaded.push({ ...(doc.data() as Guest), id: doc.id });
        });
        // Sort descending by registration timestamp
        loaded.sort((a, b) => b.timestamp - a.timestamp);
        // Guarantee 100% unique IDs
        const seen = new Set<string>();
        const uniqueLoaded = loaded.filter(g => {
          const identifier = g.id || '';
          if (!identifier || seen.has(identifier)) return false;
          seen.add(identifier);
          return true;
        });
        setGuests(uniqueLoaded);
        saveGuests(uniqueLoaded); // sync backup
      },
      (error) => {
        if (auth.currentUser) {
          handleFirestoreError(error, OperationType.GET, 'guests');
        } else {
          console.warn("Guests snapshot error suppressed due to sign-out or mock session:", error);
        }
      }
    );

    // A.5 Online bookings collection listener
    const unsubscribeBookings = onSnapshot(
      collection(db, 'bookings'),
      (snapshot) => {
        const loaded: RoomBooking[] = [];
        snapshot.forEach((docSnap) => {
          loaded.push({ ...(docSnap.data() as RoomBooking), id: docSnap.id });
        });
        loaded.sort((a, b) => b.createdAt - a.createdAt);
        const seen = new Set<string>();
        const uniqueLoaded = loaded.filter(b => {
          const identifier = b.id || '';
          if (!identifier || seen.has(identifier)) return false;
          seen.add(identifier);
          return true;
        });
        setBookings(uniqueLoaded);
        saveBookings(uniqueLoaded); // sync backup
      },
      (error) => {
        if (auth.currentUser) {
          handleFirestoreError(error, OperationType.GET, 'bookings');
        } else {
          console.warn("Bookings snapshot error suppressed due to sign-out or mock session:", error);
        }
      }
    );

    // B. Notes collection listener
    const unsubscribeNotes = onSnapshot(
      collection(db, 'notes'),
      (snapshot) => {
        const loaded: AppNote[] = [];
        snapshot.forEach((doc) => {
          loaded.push({ ...(doc.data() as AppNote), id: doc.id });
        });
        loaded.sort((a, b) => b.timestamp - a.timestamp);
        // Guarantee 100% unique IDs
        const seen = new Set<string>();
        const uniqueLoaded = loaded.filter(n => {
          const identifier = n.id || '';
          if (!identifier || seen.has(identifier)) return false;
          seen.add(identifier);
          return true;
        });
        setNotes(uniqueLoaded);
        saveNotes(uniqueLoaded); // sync backup
      },
      (error) => {
        if (auth.currentUser) {
          handleFirestoreError(error, OperationType.GET, 'notes');
        } else {
          console.warn("Notes snapshot error suppressed due to sign-out or mock session:", error);
        }
      }
    );

    // C. Rooms status collection listener
    const unsubscribeRooms = onSnapshot(
      collection(db, 'rooms'),
      (snapshot) => {
        const records: Record<string, RoomStatusValue> = {};
        snapshot.forEach((doc) => {
          const room = doc.data() as RoomStatus;
          records[room.roomId] = room.status;
        });
        setRoomStatuses(records);
        saveRoomStatuses(records); // sync backup
      },
      (error) => {
        if (auth.currentUser) {
          handleFirestoreError(error, OperationType.GET, 'rooms');
        } else {
          console.warn("Rooms snapshot error suppressed due to sign-out or mock session:", error);
        }
      }
    );

    // D. Hotel settings collection listener
    const unsubscribeHotel = onSnapshot(
      doc(db, 'settings', 'hotel_info'),
      (docSnap) => {
        if (docSnap.exists()) {
          const synced = docSnap.data() as HotelSettings;
          const currentLocal = loadHotelSettings();
          if (!currentLocal.lastModified || (synced.lastModified && synced.lastModified > currentLocal.lastModified)) {
            setHotelSettings(synced);
            saveHotelSettings(synced);
          } else {
            console.log("[Sync Bypass] Retained newer local hotel settings over older/reverted server snapshot.");
          }
        }
      },
      (error) => {
        console.warn("Hotel settings subscription error suppressed:", error);
      }
    );

    // E. Notifications collection listener
    const unsubscribeNotifications = onSnapshot(
      collection(db, 'notifications'),
      (snapshot) => {
        const loaded: AppNotification[] = [];
        snapshot.forEach((docSnap) => {
          loaded.push({ ...(docSnap.data() as AppNotification), id: docSnap.id });
        });
        loaded.sort((a, b) => b.timestamp - a.timestamp);
        const seen = new Set<string>();
        const uniqueLoaded = loaded.filter(n => {
          if (!n.id || seen.has(n.id)) return false;
          seen.add(n.id);
          return true;
        });
        setNotifications(uniqueLoaded);
        localStorage.setItem("hotel-palms-notifications", JSON.stringify(uniqueLoaded));
      },
      (error) => {
        console.warn("Notifications subscription error suppressed:", error);
      }
    );

    // G. Profiles collection listener
    const unsubscribeProfiles = onSnapshot(
      collection(db, 'profiles'),
      (snapshot) => {
        const loaded: UserProfile[] = [];
        snapshot.forEach((docSnap) => {
          loaded.push({ ...(docSnap.data() as UserProfile), username: docSnap.id });
        });
        setProfiles(loaded);
        localStorage.setItem("local_staff_profiles", JSON.stringify(loaded));
      },
      (error) => {
        console.warn("Profiles subscription error suppressed:", error);
      }
    );

    return () => {
      unsubscribeGuests();
      unsubscribeBookings();
      unsubscribeNotes();
      unsubscribeRooms();
      unsubscribeHotel();
      unsubscribeNotifications();
      unsubscribeProfiles();
    };
  }, [firebaseUser]);

  // 4. Real-time Synced Subscriber for Settings/Authorized Emails & Manual Users
  useEffect(() => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;

    const isMockUser = firebaseUser.uid.startsWith('police_bypass_') || firebaseUser.uid.startsWith('local_receptionist_');
    if (isMockUser) return;

    const unsubscribeEmails = onSnapshot(
      doc(db, 'settings', 'authorized_emails'),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && Array.isArray(data.allowedEmails)) {
            const merged = Array.from(new Set([
              'manager@hotel-or-inn.com',
              'admin@hotel-or-inn.com',
              ...data.allowedEmails
            ]));
            setAuthorizedEmails(merged);
          }
        }
      },
      (error) => {
        if (auth.currentUser) {
          console.error("Error loading settings/authorized_emails: ", error);
        } else {
          console.warn("Settings/authorized_emails error suppressed due to sign-out or mock session:", error);
        }
      }
    );

    const unsubscribeManual = onSnapshot(
      doc(db, 'settings', 'manual_users'),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          if (data && Array.isArray(data.users)) {
            setManualUsers(data.users);
            localStorage.setItem('manualUsers', JSON.stringify(data.users));
          }
        }
      },
      (error) => {
        console.warn("Could not load manual_users from Firestore:", error);
      }
    );

    return () => {
      unsubscribeEmails();
      unsubscribeManual();
    };
  }, [firebaseUser, isLocalDbOnly]);

  // Email & Password authentication handlers
  const handleEmailSignIn = async (email: string, password: string) => {
    try {
      setAuthError(null);

      // Check manually configured credentials first
      const inputUsername = email.split('@')[0].trim().toLowerCase();
      const matchedManual = manualUsers.find(u => u.username.toLowerCase().trim() === inputUsername);
      if (matchedManual) {
        if (matchedManual.password === password) {
          const mockUser = {
            uid: 'local_receptionist_manual_' + inputUsername,
            isAnonymous: false,
            displayName: `الموظف ${matchedManual.username}`,
            email: `${inputUsername}@hotel-or-inn.com`,
            emailVerified: true,
          } as unknown as User;

          // Double check they are represented in authorized state to keep consistency
          const emailToInsert = `${inputUsername}@hotel-or-inn.com`;
          if (!authorizedEmails.map(e => e.toLowerCase()).includes(emailToInsert)) {
            setAuthorizedEmails(prev => [...prev, emailToInsert]);
          }

          setFirebaseUser(mockUser);
          setRole('receptionist');
          setAuthError(null);
          return;
        } else {
          const errorMsg = "الرمز السري أو كلمة المرور غير صحيحة.";
          setAuthError(errorMsg);
          throw new Error(errorMsg);
        }
      }

      await signInWithEmailAndPassword(auth, email, password);
    } catch (error: any) {
      if (error.code === 'auth/operation-not-allowed' || (error.message && error.message.includes('auth/operation-not-allowed'))) {
        console.warn("Email/Password auth is not enabled in Firebase Console. Falling back to high-fidelity simulated local session to bypass blocking.");
        const username = email.split('@')[0];
        const mockUser = {
          uid: 'local_receptionist_' + Math.random().toString(36).substring(2, 9),
          isAnonymous: false,
          displayName: `الموظف ${username} (محلي مؤقت)`,
          email: email.includes('@') ? email : `${email}@hotel-or-inn.com`,
          emailVerified: true,
        } as unknown as User;
        setFirebaseUser(mockUser);
        setRole('receptionist');
        setAuthError(null);
        return;
      }
      console.error("Email Sign-In Error: ", error);
      let localizedError = "البريد الإلكتروني أو كلمة المرور المدخلة غير صحيحة.";
      if (error.code === 'auth/invalid-credential' || error.code === 'auth/wrong-password' || error.code === 'auth/user-not-found') {
        localizedError = "البريد الإلكتروني أو كلمة المرور المدخلة غير صحيحة.";
      } else if (error.code === 'auth/invalid-email') {
        localizedError = "يرجى إدخال بريد إلكتروني صحيح كصيغة (example@domain.com).";
      } else if (error.code === 'auth/too-many-requests') {
        localizedError = "تم حظر محاولات الدخول مؤقتاً بسبب تكرار كلمة المرور الخاطئة. يرجى المحاولة لاحقاً.";
      }
      setAuthError(localizedError);
      throw error;
    }
  };

  const handleEmailSignUp = async (email: string, password: string) => {
    try {
      setAuthError(null);
      
      // Enforce the 6-operator limit
      if (authorizedEmails.length >= 6) {
        const errMsg = "تنبيه أمني: لقد تم تجاوز الحد الأقصى المسموح به لمشغلي التطبيق وموظفي الاستقبال (6 مستخدمين كحد أقصى). يرجى مراجعة إدارة المرقد لإلغاء تفعيل حسابات قديمة ثانية.";
        setAuthError(errMsg);
        throw new Error(errMsg);
      }

      await createUserWithEmailAndPassword(auth, email, password);

      // Auto-save this new email to the database-authorized list
      const emailToInsert = email.trim().toLowerCase();
      if (!authorizedEmails.map(e => e.toLowerCase()).includes(emailToInsert)) {
        const newList = [...authorizedEmails, emailToInsert];
        setAuthorizedEmails(newList);
        try {
          const filtered = newList.filter(e => !isMasterAdminEmail(e));
          await setDoc(doc(db, 'settings', 'authorized_emails'), {
            allowedEmails: filtered
          });
        } catch (dbErr) {
          console.warn("Could not save new sign-up directly to settings/authorized_emails:", dbErr);
        }
      }
    } catch (error: any) {
      if (error.code === 'auth/operation-not-allowed' || (error.message && error.message.includes('auth/operation-not-allowed'))) {
        console.warn("Email/Password registration is not enabled in Firebase. Falling back to high-fidelity simulated local session.");
        const username = email.split('@')[0];
        const mockUser = {
          uid: 'local_receptionist_' + Math.random().toString(36).substring(2, 9),
          isAnonymous: false,
          displayName: `الموظف الجديد ${username} (محلي مؤقت)`,
          email: email.includes('@') ? email : `${email}@hotel-or-inn.com`,
          emailVerified: true,
        } as unknown as User;

        // Auto-save mock user to list too
        const emailToInsert = mockUser.email?.toLowerCase() || '';
        if (emailToInsert && !authorizedEmails.map(e => e.toLowerCase()).includes(emailToInsert)) {
          const newList = [...authorizedEmails, emailToInsert];
          setAuthorizedEmails(newList);
        }

        setFirebaseUser(mockUser);
        setRole('receptionist');
        setAuthError(null);
        return;
      }
      console.error("Email Sign-Up Error: ", error);
      let localizedError = error.message || "فشل إنشاء الحساب الجديد في قواعد بيانية مرقد.";
      if (error.code === 'auth/email-already-in-use') {
        localizedError = "هذا البريد الإلكتروني مسجل بالفعل في حساب موظف آخر.";
      } else if (error.code === 'auth/weak-password') {
        localizedError = "كلمة المرور ضعيفة جداً. يرجى كتابة 6 خانات أو أحرف على الأقل.";
      } else if (error.code === 'auth/invalid-email') {
        localizedError = "يرجى إدخال بريد إلكتروني صحيح كصيغة (example@domain.com).";
      }
      setAuthError(localizedError);
      throw error;
    }
  };

  const handleSignOut = async () => {
    try {
      isExplicitSignOutRef.current = true;
      setFirebaseUser(null);
      setRole(null); // automatically lock screen
      await signOut(auth);
    } catch (error) {
      console.error("Sign-Out Error: ", error);
    } finally {
      setTimeout(() => {
        isExplicitSignOutRef.current = false;
      }, 1000);
    }
  };

  const handleReceptionistBypass = async () => {
    // Construct a high-fidelity local Mock User to act as receptionist in offline/disabled auth environments
    const mockRepUser = {
      uid: 'local_receptionist_' + Math.random().toString(36).substring(2, 9),
      isAnonymous: false,
      displayName: 'موظف الاستقبال (المزامنة المحلية)',
      email: 'local_receptionist@hotel-or-inn.com',
      emailVerified: true,
    } as unknown as User;
    
    setFirebaseUser(mockRepUser);
    // Note: Do not pre-set role here, let the user enter their 4-digit PIN '1111' to complete standard sequence
    setIsAuthLoading(false);
  };

  const handleSecretAdminBypass = async () => {
    // Construct a local admin/manager mock details that maps to isMasterAdminEmail
    const adminUser = {
      uid: 'local_receptionist_secret_admin',
      isAnonymous: false,
      displayName: 'المدير العام (دخول سري آمن)',
      email: 'manager@hotel-or-inn.com',
      emailVerified: true,
    } as unknown as User;
    
    setFirebaseUser(adminUser);
    setRole('receptionist');
    setActiveTab('rooms');
    setIsAuthLoading(false);
  };

  const handleAddAuthorizedEmail = async (email: string) => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;
    
    // Check limit first
    if (authorizedEmails.length >= 6) {
      const errMsg = "تنبيه أمني: لقد تم تجاوز الحد الأقصى المسموح به لمشغلي التطبيق وموظفي الاستقبال (6 مستخدمين كحد أقصى). يرجى مرافقة إدارة المرقد لإلغاء تفعيل حسابات قديمة ثانية.";
      throw new Error(errMsg);
    }

    // Add to authorized emails in state first so fast visual transition is displayed
    const emailToInsert = email.trim().toLowerCase();
    const currentList = authorizedEmails.filter(e => e.toLowerCase() !== emailToInsert);
    const newList = [...currentList, emailToInsert];
    setAuthorizedEmails(newList);

    // Save to Firestore settings document
    try {
      const filtered = newList.filter(e => !isMasterAdminEmail(e));
      await setDoc(doc(db, 'settings', 'authorized_emails'), {
        allowedEmails: filtered
      });
    } catch (error) {
      console.error("Failed to add authorized email to DB: ", error);
      throw error;
    }
  };

  const handleRemoveAuthorizedEmail = async (email: string) => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;

    const emailToRemove = email.trim().toLowerCase();
    const newList = authorizedEmails.filter(e => e.toLowerCase() !== emailToRemove);
    setAuthorizedEmails(newList);

    // Save to Firestore settings document
    try {
      const filtered = newList.filter(e => !isMasterAdminEmail(e));
      await setDoc(doc(db, 'settings', 'authorized_emails'), {
        allowedEmails: filtered
      });
    } catch (error) {
      console.error("Failed to remove authorized email from DB: ", error);
      throw error;
    }
  };

  const handleAddManualUser = async (username: string, password: string) => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;

    // Check limit on combined manual + authorized emails
    const activeManualCount = manualUsers.filter(mu => !authorizedEmails.map(ae => ae.split('@')[0]).includes(mu.username)).length;
    const activeAuthorizedCount = authorizedEmails.filter(email => {
      const lower = email.toLowerCase();
      return !isMasterAdminEmail(email) && !lower.includes('gmail.com');
    }).length;

    if (activeManualCount + activeAuthorizedCount >= 6) {
      const errMsg = "تنبيه أمني: لقد تم تجاوز الحد الأقصى المسموح به لمشغلي التطبيق وموظفي الاستقبال (6 مستخدمين كحد أقصى). يرجى مراجعة إدارة المرقد لإلغاء تفعيل حسابات قديمة ثانية.";
      throw new Error(errMsg);
    }

    const lowerUsername = username.trim().toLowerCase();
    const isAlreadyManual = manualUsers.some(u => u.username.toLowerCase().trim() === lowerUsername);
    if (isAlreadyManual) {
      throw new Error("اسم المستخدم هذا مضاف بالفعل.");
    }

    const newUser = { username: lowerUsername, password: password.trim() };
    const updatedUsers = [...manualUsers.filter(u => u.username.toLowerCase() !== lowerUsername), newUser];
    setManualUsers(updatedUsers);
    localStorage.setItem('manualUsers', JSON.stringify(updatedUsers));

    try {
      await setDoc(doc(db, 'settings', 'manual_users'), {
        users: updatedUsers
      });
    } catch (err) {
      console.warn("Could not save manual user to DB, stored locally:", err);
    }
  };

  const handleRemoveManualUser = async (username: string) => {
    if (!firebaseUser || firebaseUser.isAnonymous) return;

    const lowerUsername = username.trim().toLowerCase();
    const updatedUsers = manualUsers.filter(u => u.username.toLowerCase().trim() !== lowerUsername);
    setManualUsers(updatedUsers);
    localStorage.setItem('manualUsers', JSON.stringify(updatedUsers));

    try {
      await setDoc(doc(db, 'settings', 'manual_users'), {
        users: updatedUsers
      });
    } catch (err) {
      console.warn("Could not remove manual user from DB:", err);
    }
  };

  const handleUpdateManualUsers = async (updatedUsers: { username: string; password: string }[]) => {
    setManualUsers(updatedUsers);
    localStorage.setItem('manualUsers', JSON.stringify(updatedUsers));

    try {
      await setDoc(doc(db, 'settings', 'manual_users'), {
        users: updatedUsers
      });
    } catch (err) {
      console.warn("Could not update manual users list inside DB:", err);
    }
  };

  // Watch and apply dark theme (force light mode)
  useEffect(() => {
    const root = window.document.documentElement;
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
    localStorage.setItem('theme', 'light');
  }, []);

  // Smooth scroll to top on tab changes or starting guest edit for seamless fluid UX
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [activeTab, editingGuest]);

  const activePageTitle = useMemo(() => {
    switch (activeTab) {
      case 'rooms': return 'مخطط وحالة الغرف';
      case 'registry': return 'سجل النزلاء والحركة';
      case 'form': return 'تسجيل نزيل جديد';
      case 'settings': return 'إعدادات النظام والتحكم';
      case 'notes': return 'المحادثات والتوصيات';
      case 'accounting': return 'الحسابات والمالية';
      case 'profiles': return 'ملفات المستخدمين';
      case 'bookings': return 'الحجوزات الإلكترونية';
      default: return 'لوحة التحكم';
    }
  }, [activeTab]);

  const [colorTheme, setColorTheme] = useState<'emerald' | 'royal' | 'constantine' | 'oran-blue' | 'tlemcen-gold'>('emerald');

  const [zelligeOpacity, setZelligeOpacity] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('zelligeOpacity');
      return saved ? parseInt(saved, 10) : 55;
    }
    return 55;
  });

  const [buttonSize, setButtonSize] = useState<number>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('buttonSize');
      return saved ? parseFloat(saved) : 1.0;
    }
    return 1.0;
  });

  const [buttonSpacing, setButtonSpacing] = useState<'compact' | 'normal' | 'relaxed'>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('buttonSpacing') as 'compact' | 'normal' | 'relaxed') || 'normal';
    }
    return 'normal';
  });

  const [buttonAlignment, setButtonAlignment] = useState<'right' | 'left' | 'justified'>(() => {
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('buttonAlignment') as 'right' | 'left' | 'justified') || 'right';
    }
    return 'right';
  });

  // Watch and apply custom coloring theme
  useEffect(() => {
    const root = window.document.documentElement;
    root.setAttribute('data-color-theme', colorTheme);
    localStorage.setItem('colorTheme', colorTheme);
  }, [colorTheme]);

  // Persist sliders values
  useEffect(() => {
    localStorage.setItem('zelligeOpacity', String(zelligeOpacity));
  }, [zelligeOpacity]);

  useEffect(() => {
    localStorage.setItem('buttonSize', String(buttonSize));
  }, [buttonSize]);

  useEffect(() => {
    localStorage.setItem('buttonSpacing', buttonSpacing);
  }, [buttonSpacing]);

  useEffect(() => {
    localStorage.setItem('buttonAlignment', buttonAlignment);
  }, [buttonAlignment]);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [isHeaderHidden, setIsHeaderHidden] = useState(() => {
    if (typeof window !== 'undefined') {
      return window.innerWidth < 1024;
    }
    return false;
  });

  // Global cursor input focus watcher for immediate hiding of top logo brand
  useEffect(() => {
    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
        setIsInputFocused(true);
      }
    };

    const handleFocusOut = () => {
      setTimeout(() => {
        const active = document.activeElement;
        if (!active || !['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName)) {
          setIsInputFocused(false);
        }
      }, 50);
    };

    window.addEventListener('focusin', handleFocusIn);
    window.addEventListener('focusout', handleFocusOut);
    return () => {
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  // Reset data entry indicator when tab changes
  useEffect(() => {
    if (activeTab !== 'form') {
      setIsEnteringData(false);
    }
  }, [activeTab]);

  // Firestore & local state writing proxies
  const isRealUser = firebaseUser && 
                     !firebaseUser.uid.startsWith('local_receptionist_') && 
                     !firebaseUser.uid.startsWith('police_bypass_') &&
                     !isLocalDbOnly;

  const triggerNotification = async (type: NotificationType, title: string, content: string) => {
    const newNotify: AppNotification = {
      id: generateId(),
      type,
      title,
      content,
      timestamp: Date.now(),
      confirmedBy: []
    };
    
    setNotifications(prev => {
      const updated = [newNotify, ...prev];
      localStorage.setItem("hotel-palms-notifications", JSON.stringify(updated));
      return updated;
    });

    if (isRealUser) {
      try {
        await setDoc(doc(db, 'notifications', newNotify.id), newNotify);
      } catch (err) {
        console.warn("Failed to write notification to Firestore:", err);
      }
    }
  };

  const handleConfirmNotification = async (id: string) => {
    const username = firebaseUser?.email?.split('@')[0] || (role === 'police' ? 'الشرطة_الوطنية' : 'receptionist');
    
    setNotifications(prev => {
      const updated = prev.map(n => {
        if (n.id === id) {
          const confirmedBy = n.confirmedBy.includes(username) ? n.confirmedBy : [...n.confirmedBy, username];
          return { ...n, confirmedBy };
        }
        return n;
      });
      localStorage.setItem("hotel-palms-notifications", JSON.stringify(updated));
      return updated;
    });

    if (isRealUser) {
      try {
        const notif = notifications.find(n => n.id === id) || { confirmedBy: [] as string[] };
        const updatedConfirmedBy = notif.confirmedBy.includes(username) ? notif.confirmedBy : [...notif.confirmedBy, username];
        await updateDoc(doc(db, 'notifications', id), {
          confirmedBy: updatedConfirmedBy
        });
      } catch (err) {
        console.warn("Failed to update notification confirmedBy in Firestore:", err);
      }
    }
  };

  const handleConfirmMultipleNotifications = async (ids: string[]) => {
    const username = firebaseUser?.email?.split('@')[0] || (role === 'police' ? 'الشرطة_الوطنية' : 'receptionist');
    
    setNotifications(prev => {
      const updated = prev.map(n => {
        if (ids.includes(n.id)) {
          const confirmedBy = n.confirmedBy.includes(username) ? n.confirmedBy : [...n.confirmedBy, username];
          return { ...n, confirmedBy };
        }
        return n;
      });
      localStorage.setItem("hotel-palms-notifications", JSON.stringify(updated));
      return updated;
    });

    if (isRealUser) {
      try {
        await Promise.all(ids.map(async (id) => {
          const notif = notifications.find(n => n.id === id) || { confirmedBy: [] as string[] };
          const updatedConfirmedBy = notif.confirmedBy.includes(username) ? notif.confirmedBy : [...notif.confirmedBy, username];
          await updateDoc(doc(db, 'notifications', id), {
            confirmedBy: updatedConfirmedBy
          });
        }));
      } catch (err) {
        console.warn("Failed to update multiple notifications in Firestore:", err);
      }
    }
  };

  const handleAddGuest = async (newGuest: Guest) => {
    if (role === 'receptionist') {
      // Ensure paidDays, isPaid, and checkOutDate are fully linked/bound
      const selectedPeriods = newGuest.selectedPeriods;
      const hasPeriods = selectedPeriods && Object.values(selectedPeriods).some(count => count > 0);
      if (hasPeriods) {
        const checkInDate = newGuest.checkInDate || getLocalDateString();
        const checkInTime = newGuest.checkInTime || '08:00';
        const filledPeriods = getFilledPeriods(checkInTime, selectedPeriods, hotelSettings?.rentalPeriods);
        newGuest.selectedPeriods = filledPeriods;
        
        const periodCheckout = calculatePeriodCheckout(checkInDate, checkInTime, filledPeriods, hotelSettings?.rentalPeriods);
        newGuest.checkOutDate = periodCheckout.checkOutDate;
        newGuest.expectedCheckOutDate = periodCheckout.checkOutDate;
        
        const expectedCost = calculateGuestTotalCost(newGuest, hotelSettings).totalCost;
        const now = Date.now();
        newGuest.paidAmount = expectedCost;
        newGuest.isPaid = (now < periodCheckout.expectedMillis);
      } else {
        const checkInDate = newGuest.checkInDate || getLocalDateString();
        newGuest.checkOutDate = newGuest.checkOutDate || checkInDate;
        const expectedCost = calculateGuestTotalCost(newGuest, hotelSettings).totalCost;
        const paidAmount = typeof newGuest.paidAmount === 'number' ? newGuest.paidAmount : 0;
        newGuest.paidAmount = paidAmount;
        newGuest.isPaid = (paidAmount >= expectedCost && expectedCost > 0);
        newGuest.paidDays = paidAmount > 0 ? (newGuest.paidDays ?? 1) : 0;
      }

      const isRoomBasis = false;
      let nextGuests: Guest[] = [];

      setGuests(prev => {
        let updated = [...prev, newGuest];

        if (isRoomBasis) {
          const referenceGuest = newGuest;
          const keysToSync: Array<keyof Guest> = [
            'checkInDate', 'checkInTime', 'checkOutDate', 'isLateCheckout',
            'baseRate', 'paidAmount', 'paymentHistory', 'roomRateType',
            'pricingMode', 'discountAmount', 'extraBreakfast', 'extraParking',
            'extraDinner', 'extraLaundry', 'checkoutConfirmed', 'actualCheckOutDate'
          ];
          updated = updated.map(g => {
            if (g.roomNumber === newGuest.roomNumber && !(g.checkOutDate && g.checkoutConfirmed) && g.id !== newGuest.id) {
              const updatedFields: Partial<Guest> = {};
              keysToSync.forEach(key => {
                if (referenceGuest[key] !== undefined) {
                  (updatedFields as any)[key] = referenceGuest[key];
                }
              });
              return { ...g, ...updatedFields };
            }
            return g;
          });
        }

        nextGuests = updated;
        saveGuests(nextGuests);
        return nextGuests;
      });
      
      // Auto transition room status to 'occupied'
      await handleUpdateRoomStatus(newGuest.roomNumber, 'occupied');

      triggerNotification(
        'new_guest',
        'دخول نزيل جديد',
        `تم تسجيل دخول نزيل جديد في الغرفة رقم ${newGuest.roomNumber}: ${newGuest.firstNameAr} ${newGuest.lastNameAr}`
      );

      if (isRealUser) {
        try {
          await setDoc(doc(db, 'guests', newGuest.id), newGuest);
          if (isRoomBasis) {
            const otherActiveRoomGuests = guests.filter(g => g.roomNumber === newGuest.roomNumber && !(g.checkOutDate && g.checkoutConfirmed) && g.id !== newGuest.id);
            for (const og of otherActiveRoomGuests) {
              const keysToSync: Array<keyof Guest> = [
                'checkInDate', 'checkInTime', 'checkOutDate', 'isLateCheckout',
                'baseRate', 'paidAmount', 'paymentHistory', 'roomRateType',
                'pricingMode', 'discountAmount', 'extraBreakfast', 'extraParking',
                'extraDinner', 'extraLaundry', 'checkoutConfirmed', 'actualCheckOutDate'
              ];
              const syncFields: Partial<Guest> = {};
              keysToSync.forEach(key => {
                if (newGuest[key] !== undefined) {
                  (syncFields as any)[key] = newGuest[key];
                }
              });
              await setDoc(doc(db, 'guests', og.id), { ...og, ...syncFields });
            }
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `guests/${newGuest.id}`);
        }
      }
    }
  };

  const handleUpdateGuest = async (guestId: string, fieldsToUpdate: Partial<Guest>) => {
    if (role === 'receptionist') {
      const targetGuest = guests.find(g => g.id === guestId);
      const guestName = targetGuest ? `${targetGuest.firstNameAr} ${targetGuest.lastNameAr}` : "نزيل";
      const roomNum = targetGuest ? targetGuest.roomNumber : "";

      // Ensure paidDays, isPaid, and checkOutDate are fully linked/bound
      if (targetGuest) {
        const selectedPeriods = fieldsToUpdate.selectedPeriods !== undefined ? fieldsToUpdate.selectedPeriods : targetGuest.selectedPeriods;
        const hasPeriods = selectedPeriods && Object.values(selectedPeriods).some((count: any) => count > 0);
        
        if (hasPeriods) {
          const checkInDate = fieldsToUpdate.checkInDate || targetGuest.checkInDate || getLocalDateString();
          const checkInTime = fieldsToUpdate.checkInTime || targetGuest.checkInTime || '08:00';
          
          // Use selectedPeriods directly as is without overriding via getFilledPeriods to prevent frozen buttons
          fieldsToUpdate.selectedPeriods = selectedPeriods;
          
          const periodCheckout = calculatePeriodCheckout(checkInDate, checkInTime, selectedPeriods, hotelSettings?.rentalPeriods);
          fieldsToUpdate.checkOutDate = periodCheckout.checkOutDate;
          fieldsToUpdate.expectedCheckOutDate = periodCheckout.checkOutDate;
          
          const expectedCost = calculateGuestTotalCost({ ...targetGuest, ...fieldsToUpdate, selectedPeriods }, hotelSettings).totalCost;
          const now = Date.now();
          
          if (fieldsToUpdate.isPaid !== undefined) {
            if (fieldsToUpdate.isPaid) {
              fieldsToUpdate.paidAmount = expectedCost;
            } else {
              fieldsToUpdate.paidAmount = 0;
            }
          } else {
            // Registering/updating periods in the period counter automatically sets paidAmount and isPaid
            if (now < periodCheckout.expectedMillis) {
              fieldsToUpdate.paidAmount = expectedCost;
              fieldsToUpdate.isPaid = true;
            } else {
              fieldsToUpdate.isPaid = false;
            }
          }
        } else if (fieldsToUpdate.selectedPeriods !== undefined) {
          // If the periods have been completely cleared (all counts are 0)
          fieldsToUpdate.selectedPeriods = {};
          fieldsToUpdate.paidAmount = 0;
          fieldsToUpdate.isPaid = false;
          fieldsToUpdate.paidDays = 0;
          const pricingMode = fieldsToUpdate.pricingMode || targetGuest.pricingMode || hotelSettings?.globalPricingMode || 'daily';
          if (pricingMode === 'daily') {
            const checkInDate = fieldsToUpdate.checkInDate || targetGuest.checkInDate || getLocalDateString();
            const required = getRequiredPaidNights(checkInDate, hotelSettings, targetGuest.checkInTime);
            const baseRate = fieldsToUpdate.baseRate || targetGuest.baseRate || hotelSettings?.defaultRatePerNight || 0;
            const paidAmount = typeof fieldsToUpdate.paidAmount === 'number' ? fieldsToUpdate.paidAmount : (typeof targetGuest.paidAmount === 'number' ? targetGuest.paidAmount : 0);
            
            const computedNights = calculateNights(checkInDate, fieldsToUpdate.checkOutDate || targetGuest.checkOutDate || checkInDate, fieldsToUpdate.isLateCheckout !== undefined ? fieldsToUpdate.isLateCheckout : targetGuest.isLateCheckout, hotelSettings, targetGuest.checkInTime);
            const computedPaidDays = baseRate > 0 ? Math.floor(paidAmount / baseRate) : computedNights;
            
            fieldsToUpdate.paidDays = Math.min(computedNights, Math.max(0, computedPaidDays));
            fieldsToUpdate.isPaid = fieldsToUpdate.paidDays >= required;
          }
        } else {
          // Standard logic when guest doesn't have periods and is not setting them
          const pricingMode = fieldsToUpdate.pricingMode || targetGuest.pricingMode || hotelSettings?.globalPricingMode || 'daily';
          if (pricingMode === 'daily') {
            const checkInDate = fieldsToUpdate.checkInDate || targetGuest.checkInDate || getLocalDateString();
            const required = getRequiredPaidNights(checkInDate, hotelSettings, targetGuest.checkInTime);

            if (fieldsToUpdate.paidDays !== undefined) {
              const paidNights = fieldsToUpdate.paidDays;
              const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, targetGuest.checkInTime);
              fieldsToUpdate.checkOutDate = paidNights > 0 ? addDaysToDateString(adjustedCheckIn, paidNights) : (targetGuest.isIndefiniteStay || fieldsToUpdate.isIndefiniteStay ? "" : checkInDate);
              fieldsToUpdate.isPaid = paidNights >= required;
            } else if (fieldsToUpdate.checkOutDate !== undefined && fieldsToUpdate.checkOutDate !== '') {
              const checkOutDate = fieldsToUpdate.checkOutDate;
              const computedNights = calculateNights(checkInDate, checkOutDate, fieldsToUpdate.isLateCheckout !== undefined ? fieldsToUpdate.isLateCheckout : targetGuest.isLateCheckout, hotelSettings, targetGuest.checkInTime);
              const baseRate = fieldsToUpdate.baseRate || targetGuest.baseRate || hotelSettings?.defaultRatePerNight || 0;
              const paidAmount = typeof fieldsToUpdate.paidAmount === 'number' ? fieldsToUpdate.paidAmount : (typeof targetGuest.paidAmount === 'number' ? targetGuest.paidAmount : 0);
              const computedPaidDays = baseRate > 0 ? Math.floor(paidAmount / baseRate) : computedNights;
              fieldsToUpdate.paidDays = Math.min(computedNights, Math.max(0, computedPaidDays));
              fieldsToUpdate.isPaid = fieldsToUpdate.paidDays >= required;
            } else if (fieldsToUpdate.isPaid !== undefined) {
              const currentPaidDays = targetGuest.paidDays ?? 0;
              if (fieldsToUpdate.isPaid) {
                const paidNights = Math.max(required, currentPaidDays);
                fieldsToUpdate.paidDays = paidNights;
                const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, targetGuest.checkInTime);
                fieldsToUpdate.checkOutDate = addDaysToDateString(adjustedCheckIn, paidNights);
                // Sync paidAmount with the expected cost for paidNights
                const baseRate = targetGuest.baseRate || hotelSettings?.defaultRatePerNight || 0;
                fieldsToUpdate.paidAmount = paidNights * baseRate;
              } else {
                const paidNights = Math.max(0, required - 1);
                fieldsToUpdate.paidDays = paidNights;
                fieldsToUpdate.checkOutDate = addDaysToDateString(checkInDate, paidNights);
                const baseRate = targetGuest.baseRate || hotelSettings?.defaultRatePerNight || 0;
                fieldsToUpdate.paidAmount = paidNights * baseRate;
              }
            } else if (fieldsToUpdate.checkInDate !== undefined) {
              const paidNights = targetGuest.paidDays ?? 0;
              fieldsToUpdate.checkOutDate = paidNights > 0 ? addDaysToDateString(checkInDate, paidNights) : (targetGuest.isIndefiniteStay || fieldsToUpdate.isIndefiniteStay ? "" : checkInDate);
              fieldsToUpdate.isPaid = paidNights >= required;
            }
          } else {
            // Hourly mode
            if (fieldsToUpdate.paidDays !== undefined) {
              fieldsToUpdate.isPaid = fieldsToUpdate.paidDays >= 0;
            } else if (fieldsToUpdate.isPaid !== undefined) {
              const currentPaidDays = targetGuest.paidDays ?? 0;
              if (fieldsToUpdate.isPaid && currentPaidDays < 0) {
                fieldsToUpdate.paidDays = 0;
              } else if (!fieldsToUpdate.isPaid && currentPaidDays >= 0) {
                fieldsToUpdate.paidDays = -1;
              }
            }
          }
        }
      }

      if (fieldsToUpdate.checkoutConfirmed === true) {
        triggerNotification(
          'guest_checkout',
          'خروج ومغادرة نزيل',
          `تم تأكيد مغادرة النزيل ${guestName} وإخلاء الغرفة رقم ${roomNum}`
        );

        // Auto transition old room to 'dirty' if there are no more active guests left
        if (roomNum) {
          const remainingGuests = guests.filter(g => 
            g.roomNumber === roomNum && 
            g.id !== guestId && 
            !(g.checkOutDate && g.checkoutConfirmed)
          );
          if (remainingGuests.length === 0) {
            await handleUpdateRoomStatus(roomNum, 'dirty');
          }
        }
      } else {
        triggerNotification(
          'new_guest',
          'تعديل في سجل نزيل',
          `قام موظف الاستقبال بتعديل بيانات النزيل ${guestName} بالغرفة رقم ${roomNum}`
        );
      }

      // Handle room change / movement
      if (fieldsToUpdate.roomNumber && roomNum && fieldsToUpdate.roomNumber !== roomNum) {
        // New room is now occupied
        await handleUpdateRoomStatus(fieldsToUpdate.roomNumber, 'occupied');
        // Old room is marked as 'dirty' if now vacant
        const remainingInOld = guests.filter(g => 
          g.roomNumber === roomNum && 
          g.id !== guestId && 
          !(g.checkOutDate && g.checkoutConfirmed)
        );
        if (remainingInOld.length === 0) {
          await handleUpdateRoomStatus(roomNum, 'dirty');
        }
      }

      // Determine if room rate type is 'room' (unified pricing)
      const isRoomBasis = (fieldsToUpdate.roomRateType || (targetGuest && targetGuest.roomRateType)) === 'room';

      let nextGuests: Guest[] = [];
      setGuests(prev => {
        let updated = prev.map(g => 
          g.id === guestId ? { ...g, ...fieldsToUpdate } : g
        );
        
        if (isRoomBasis) {
          const referenceGuest = updated.find(g => g.id === guestId)!;
          const keysToSync: Array<keyof Guest> = [
            'checkInDate', 'checkInTime', 'checkOutDate', 'isLateCheckout',
            'baseRate', 'paidAmount', 'paymentHistory', 'roomRateType',
            'pricingMode', 'discountAmount', 'extraBreakfast', 'extraParking',
            'extraDinner', 'extraLaundry', 'checkoutConfirmed', 'actualCheckOutDate'
          ];
          updated = updated.map(g => {
            if (g.roomNumber === roomNum && !(g.checkOutDate && g.checkoutConfirmed) && g.id !== guestId) {
              const updatedFields: Partial<Guest> = {};
              keysToSync.forEach(key => {
                if (referenceGuest[key] !== undefined) {
                  (updatedFields as any)[key] = referenceGuest[key];
                }
              });
              return { ...g, ...updatedFields };
            }
            return g;
          });
        }
        
        nextGuests = updated;
        saveGuests(nextGuests);
        return nextGuests;
      });

      if (isRealUser) {
        try {
          await updateDoc(doc(db, 'guests', guestId), fieldsToUpdate);
          if (isRoomBasis) {
            const referenceGuest = nextGuests.find(g => g.id === guestId)!;
            const otherActiveRoomGuests = guests.filter(g => g.roomNumber === roomNum && !(g.checkOutDate && g.checkoutConfirmed) && g.id !== guestId);
            for (const og of otherActiveRoomGuests) {
              const keysToSync: Array<keyof Guest> = [
                'checkInDate', 'checkInTime', 'checkOutDate', 'isLateCheckout',
                'baseRate', 'paidAmount', 'paymentHistory', 'roomRateType',
                'pricingMode', 'discountAmount', 'extraBreakfast', 'extraParking',
                'extraDinner', 'extraLaundry', 'checkoutConfirmed', 'actualCheckOutDate'
              ];
              const syncFields: Partial<Guest> = {};
              keysToSync.forEach(key => {
                if (referenceGuest[key] !== undefined) {
                  (syncFields as any)[key] = referenceGuest[key];
                }
              });
              await updateDoc(doc(db, 'guests', og.id), syncFields);
            }
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `guests/${guestId}`);
        }
      }
    }
  };

  const handleFullUpdateGuest = async (updatedGuest: Guest) => {
    if (role === 'receptionist') {
      // Ensure paidDays, isPaid, and checkOutDate are fully linked/bound
      const pricingMode = updatedGuest.pricingMode || hotelSettings?.globalPricingMode || 'daily';
      if (pricingMode === 'daily') {
        const checkInDate = updatedGuest.checkInDate || getLocalDateString();
        const required = getRequiredPaidNights(checkInDate, hotelSettings, updatedGuest.checkInTime);

        if (updatedGuest.paidDays !== undefined) {
          const paidNights = updatedGuest.paidDays;
          const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, updatedGuest.checkInTime);
          updatedGuest.checkOutDate = paidNights > 0 ? addDaysToDateString(adjustedCheckIn, paidNights) : (updatedGuest.isIndefiniteStay ? "" : checkInDate);
          updatedGuest.isPaid = paidNights >= required;
        } else if (updatedGuest.checkOutDate !== undefined && updatedGuest.checkOutDate !== '') {
          const checkOutDate = updatedGuest.checkOutDate;
          const computedNights = calculateNights(checkInDate, checkOutDate, updatedGuest.isLateCheckout, hotelSettings, updatedGuest.checkInTime);
          const baseRate = updatedGuest.baseRate || hotelSettings?.defaultRatePerNight || 0;
          const paidAmount = typeof updatedGuest.paidAmount === 'number' ? updatedGuest.paidAmount : 0;
          const computedPaidDays = baseRate > 0 ? Math.floor(paidAmount / baseRate) : computedNights;
          updatedGuest.paidDays = Math.min(computedNights, Math.max(0, computedPaidDays));
          updatedGuest.isPaid = updatedGuest.paidDays >= required;
        } else if (updatedGuest.isPaid !== undefined) {
          const currentPaidDays = updatedGuest.paidDays ?? 0;
          if (updatedGuest.isPaid) {
            const paidNights = Math.max(required, currentPaidDays);
            updatedGuest.paidDays = paidNights;
            const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, updatedGuest.checkInTime);
            updatedGuest.checkOutDate = addDaysToDateString(adjustedCheckIn, paidNights);
          } else {
            const paidNights = Math.max(0, required - 1);
            updatedGuest.paidDays = paidNights;
            const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, updatedGuest.checkInTime);
            updatedGuest.checkOutDate = addDaysToDateString(adjustedCheckIn, paidNights);
          }
        }
      } else {
        // Hourly mode
        if (updatedGuest.paidDays !== undefined) {
          updatedGuest.isPaid = updatedGuest.paidDays >= 0;
        } else if (updatedGuest.isPaid !== undefined) {
          const currentPaidDays = updatedGuest.paidDays ?? 0;
          if (updatedGuest.isPaid && currentPaidDays < 0) {
            updatedGuest.paidDays = 0;
          } else if (!updatedGuest.isPaid && currentPaidDays >= 0) {
            updatedGuest.paidDays = -1;
          }
        }
      }

      const targetGuest = guests.find(g => g.id === updatedGuest.id);
      const oldRoomNum = targetGuest ? targetGuest.roomNumber : "";
      const newRoomNum = updatedGuest.roomNumber;

      // Handle room changes
      if (oldRoomNum && newRoomNum && oldRoomNum !== newRoomNum) {
        await handleUpdateRoomStatus(newRoomNum, 'occupied');
        const remainingInOld = guests.filter(g => 
          g.roomNumber === oldRoomNum && 
          g.id !== updatedGuest.id && 
          !(g.checkOutDate && g.checkoutConfirmed)
        );
        if (remainingInOld.length === 0) {
          await handleUpdateRoomStatus(oldRoomNum, 'dirty');
        }
      } else {
        if (updatedGuest.checkOutDate && updatedGuest.checkoutConfirmed) {
          const remaining = guests.filter(g => 
            g.roomNumber === newRoomNum && 
            g.id !== updatedGuest.id && 
            !(g.checkOutDate && g.checkoutConfirmed)
          );
          if (remaining.length === 0) {
            await handleUpdateRoomStatus(newRoomNum, 'dirty');
          }
        } else {
          await handleUpdateRoomStatus(newRoomNum, 'occupied');
        }
      }

      triggerNotification(
        'new_guest',
        'تعديل كامل لسجل نزيل',
        `تم تعديل كافة تفاصيل ملف النزيل ${updatedGuest.firstNameAr} ${updatedGuest.lastNameAr} في الغرفة رقم ${updatedGuest.roomNumber}`
      );

      const isRoomBasis = false;
      let nextGuests: Guest[] = [];

      setGuests(prev => {
        let updated = prev.map(g => 
          g.id === updatedGuest.id ? updatedGuest : g
        );

        if (isRoomBasis) {
          const referenceGuest = updatedGuest;
          const keysToSync: Array<keyof Guest> = [
            'checkInDate', 'checkInTime', 'checkOutDate', 'isLateCheckout',
            'baseRate', 'paidAmount', 'paymentHistory', 'roomRateType',
            'pricingMode', 'discountAmount', 'extraBreakfast', 'extraParking',
            'extraDinner', 'extraLaundry', 'checkoutConfirmed', 'actualCheckOutDate'
          ];
          updated = updated.map(g => {
            if (g.roomNumber === newRoomNum && !(g.checkOutDate && g.checkoutConfirmed) && g.id !== updatedGuest.id) {
              const updatedFields: Partial<Guest> = {};
              keysToSync.forEach(key => {
                if (referenceGuest[key] !== undefined) {
                  (updatedFields as any)[key] = referenceGuest[key];
                }
              });
              return { ...g, ...updatedFields };
            }
            return g;
          });
        }

        nextGuests = updated;
        saveGuests(nextGuests);
        return nextGuests;
      });

      setEditingGuest(null);
      setActiveTab('registry');

      if (isRealUser) {
        try {
          await setDoc(doc(db, 'guests', updatedGuest.id), updatedGuest);
          if (isRoomBasis) {
            const otherActiveRoomGuests = guests.filter(g => g.roomNumber === newRoomNum && !(g.checkOutDate && g.checkoutConfirmed) && g.id !== updatedGuest.id);
            for (const og of otherActiveRoomGuests) {
              const keysToSync: Array<keyof Guest> = [
                'checkInDate', 'checkInTime', 'checkOutDate', 'isLateCheckout',
                'baseRate', 'paidAmount', 'paymentHistory', 'roomRateType',
                'pricingMode', 'discountAmount', 'extraBreakfast', 'extraParking',
                'extraDinner', 'extraLaundry', 'checkoutConfirmed', 'actualCheckOutDate'
              ];
              const syncFields: Partial<Guest> = {};
              keysToSync.forEach(key => {
                if (updatedGuest[key] !== undefined) {
                  (syncFields as any)[key] = updatedGuest[key];
                }
              });
              await setDoc(doc(db, 'guests', og.id), { ...og, ...syncFields });
            }
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `guests/${updatedGuest.id}`);
        }
      }
    }
  };

  const handleEditFullGuest = (guest: Guest) => {
    setEditingGuest(guest);
    setActiveTab('form');
  };

  const handleDeleteGuest = async (guestId: string) => {
    if (role === 'receptionist') {
      const targetGuest = guests.find(g => g.id === guestId);
      const roomNum = targetGuest ? targetGuest.roomNumber : "";

      setGuests(prev => {
        const next = prev.filter(g => g.id !== guestId);
        saveGuests(next);
        return next;
      });

      if (roomNum) {
        const remainingGuests = guests.filter(g => 
          g.roomNumber === roomNum && 
          g.id !== guestId && 
          !(g.checkOutDate && g.checkoutConfirmed)
        );
        if (remainingGuests.length === 0) {
          await handleUpdateRoomStatus(roomNum, 'available');
        }
      }

      if (isRealUser) {
        try {
          await deleteDoc(doc(db, 'guests', guestId));
        } catch (error) {
          handleFirestoreError(error, OperationType.WRITE, `guests/${guestId}`);
        }
      }
    }
  };

  const handleAddNote = async (content: string, priority: NotePriority, channel?: 'all' | 'internal') => {
    if (!role) return;
    const username = firebaseUser?.email?.split('@')[0] || 'receptionist';
    const resolvedChannel = 'internal';
    const newNote: AppNote = {
      id: generateId(),
      content,
      priority,
      senderRole: 'receptionist',
      timestamp: Date.now(),
      readBy: [username],
      senderUsername: username,
      channel: resolvedChannel
    };
    setNotes(prev => {
      const next = [newNote, ...prev];
      saveNotes(next);
      return next;
    });

    triggerNotification(
      'new_note',
      priority === 'danger' ? 'ملاحظة داخلية حرجة طارئة' : (priority === 'important' ? 'ملاحظة داخلية هامة جديدة' : 'ملاحظة ورسالة داخلية جديدة'),
      content
    );

    if (isRealUser) {
      try {
        await setDoc(doc(db, 'notes', newNote.id), newNote);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `notes/${newNote.id}`);
      }
    }
  };

  const handleMarkNoteAsRead = async (noteId: string) => {
    if (!role) return;
    const username = firebaseUser?.email?.split('@')[0] || 'receptionist';
    const note = notes.find(n => n.id === noteId);
    if (!note || note.readBy.includes(username)) return;

    const updatedReadBy = [...note.readBy, username];
    setNotes(prev => {
      const next = prev.map(n => {
        if (n.id === noteId) {
          return { ...n, readBy: updatedReadBy };
        }
        return n;
      });
      saveNotes(next);
      return next;
    });

    if (isRealUser) {
      try {
        await updateDoc(doc(db, 'notes', noteId), {
          readBy: updatedReadBy
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `notes/${noteId}`);
      }
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    setNotes(prev => {
      const next = prev.filter(n => n.id !== noteId);
      saveNotes(next);
      return next;
    });
    if (isRealUser) {
      try {
        await deleteDoc(doc(db, 'notes', noteId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `notes/${noteId}`);
      }
    }
  };

  const handleEditNote = async (noteId: string, content: string, priority: NotePriority) => {
    setNotes(prev => {
      const next = prev.map(n => {
        if (n.id === noteId) {
          return { ...n, content, priority };
        }
        return n;
      });
      saveNotes(next);
      return next;
    });
    if (isRealUser) {
      try {
        await updateDoc(doc(db, 'notes', noteId), {
          content,
          priority
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `notes/${noteId}`);
      }
    }
  };



  const handleClearNotes = async (channel: 'all' | 'internal' | 'both') => {
    const notesToDelete = notes.filter(n => {
      if (channel === 'both') return true;
      const noteChan = n.channel || 'all';
      return noteChan === channel;
    });
    
    const notesToKeep = notes.filter(n => {
      if (channel === 'both') return false;
      const noteChan = n.channel || 'all';
      return noteChan !== channel;
    });

    setNotes(notesToKeep);
    saveNotes(notesToKeep);

    if (isRealUser) {
      try {
        const promises = notesToDelete.map(n => deleteDoc(doc(db, 'notes', n.id)));
        await Promise.all(promises);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `notes_bulk_clear`);
      }
    }
  };

  const handleUpdateRoomStatus = async (roomId: string, status: RoomStatusValue) => {
    setRoomStatuses(prev => {
      const updated = { ...prev, [roomId]: status };
      saveRoomStatuses(updated);
      return updated;
    });
    if (isRealUser) {
      const roomUpdate: RoomStatus = {
        roomId,
        status,
        lastUpdated: Date.now()
      };
      try {
        await setDoc(doc(db, 'rooms', roomId), roomUpdate);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `rooms/${roomId}`);
      }
    }
  };

  const handleCancelBooking = async (bookingId: string, roomNumber: string) => {
    setBookings(prev => {
      const updated = prev.map(b => b.id === bookingId ? { ...b, status: 'cancelled' as const } : b);
      saveBookings(updated);
      return updated;
    });
    await handleUpdateRoomStatus(roomNumber, 'available');
    if (isRealUser) {
      try {
        await updateDoc(doc(db, 'bookings', bookingId), { status: 'cancelled' });
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `bookings/${bookingId}`);
      }
    }
  };

  const handleConvertBookingToGuest = (booking: RoomBooking) => {
    setBookings(prev => {
      const updated = prev.map(b => b.id === booking.id ? { ...b, status: 'checked_in' as const } : b);
      saveBookings(updated);
      return updated;
    });
    if (isRealUser) {
      updateDoc(doc(db, 'bookings', booking.id), { status: 'checked_in' }).catch((error) => {
        handleFirestoreError(error, OperationType.WRITE, `bookings/${booking.id}`);
      });
    }
    setSelectedRoomGlobal(booking.roomNumber);
    setGuestPrefillData({
      firstNameAr: booking.guestName,
      phoneNumber: booking.phoneNumber,
      checkInDate: booking.checkInDate,
      checkOutDate: booking.checkOutDate,
      notes: booking.notes || ''
    });
    setEditingGuest(null);
    setActiveTab('form');
  };

  const handleLogout = () => {
    setRole(null);
    setPrintingGuest(null);
    setEditingGuest(null);
    setIsEnteringData(false);
    handleSignOut();
  };

  // --------------------------------------------------
  // STAFF GENERAL NOTES & RESERVATIONS REMINDERS LOGIC
  // --------------------------------------------------
  const handleAddReminder = (title: string, content: string, alertAt?: string) => {
    const newReminder: StaffReminder = {
      id: generateId(),
      title,
      content,
      timestamp: Date.now(),
      alertAt,
      isTriggered: false,
      createdBy: currentUsername
    };
    const updated = [newReminder, ...reminders];
    setReminders(updated);
    saveStaffReminders(updated);
    triggerNotification(
      'reminder_alert',
      `تسجيل تنبيه حجز جديد ⏰`,
      `تم إعداد تنبيه حجز وجدولته بعنوان "${title}": ${content}`
    );
  };

  const handleDeleteReminder = (id: string) => {
    const updated = reminders.filter(r => r.id !== id);
    setReminders(updated);
    saveStaffReminders(updated);
  };

  const handleEditReminder = (id: string, title: string, content: string, alertAt?: string) => {
    const updated = reminders.map(r => r.id === id ? { ...r, title, content, alertAt, isTriggered: false } : r);
    setReminders(updated);
    saveStaffReminders(updated);
  };

  // Beep sound function: synthesizes beautiful notification sound
  const playBuzzerSound = () => {
    if (hotelSettings?.enableSoundEffects === false) return;
    try {
      const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContextClass) return;
      const ctx = new AudioContextClass();
      
      const playFreq = (freq: number, start: number, duration: number) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.3, start + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
        osc.start(start);
        osc.stop(start + duration);
      };

      const now = ctx.currentTime;
      playFreq(800, now, 0.15);
      playFreq(800, now + 0.22, 0.15);
      playFreq(1100, now + 0.44, 0.35);
    } catch (_) {}
  };

  // Live interval ticker checking for un-triggered reminders whose date and time is overdue
  useEffect(() => {
    const interval = setInterval(() => {
      const now = new Date();
      let triggeredAny = false;

      const updatedReminders = reminders.map(r => {
        if (r.alertAt && !r.isTriggered) {
          const alertDate = new Date(r.alertAt);
          if (now >= alertDate) {
            triggeredAny = true;
            const updated = { ...r, isTriggered: true };
            setActiveAlarmReminder(updated);
            playBuzzerSound();
            triggerNotification(
              'reminder_alert',
              'تنبيه حجز مستحق الآن! ⏰',
              `حان موعد التنبيه المجدول: ${r.title} - ${r.content}`
            );
            return updated;
          }
        }
        return r;
      });

      if (triggeredAny) {
        setReminders(updatedReminders);
        saveStaffReminders(updatedReminders);
      }

      // Check for overdue guests whose rental period has expired
      const nowTime = Date.now();
      guests.forEach(g => {
        if (!g.checkoutConfirmed) {
          let checkInStart = 0;
          if (g.checkInDate && g.checkInTime) {
            try {
              const dParts = g.checkInDate.split('-');
              const tParts = g.checkInTime.split(':');
              if (dParts.length === 3 && tParts.length >= 2) {
                const yr = parseInt(dParts[0], 10);
                const mo = parseInt(dParts[1], 10) - 1;
                const dy = parseInt(dParts[2], 10);
                const hr = parseInt(tParts[0], 10);
                const mn = parseInt(tParts[1], 10);
                checkInStart = new Date(yr, mo, dy, hr, mn, 0, 0).getTime();
              } else {
                checkInStart = new Date(`${g.checkInDate}T${g.checkInTime}`).getTime();
              }
            } catch {
              checkInStart = 0;
            }
          }
          if (!checkInStart || isNaN(checkInStart)) {
            const ts = g.timestamp;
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

          const pricingMode = hotelSettings?.globalPricingMode || g.pricingMode || 'daily';
          let expectedCheckOutMillis = checkInStart;

          const selectedPeriods = g.selectedPeriods || {};
          const hasPeriodsSelected = Object.values(selectedPeriods).some((count: any) => count > 0);

          if (hasPeriodsSelected) {
            const checkInDate = g.checkInDate || getLocalDateString();
            const checkInTime = g.checkInTime || '08:00';
            const filledPeriods = getFilledPeriods(checkInTime, selectedPeriods, hotelSettings?.rentalPeriods);
            const periodCheckout = calculatePeriodCheckout(checkInDate, checkInTime, filledPeriods, hotelSettings?.rentalPeriods);
            expectedCheckOutMillis = periodCheckout.expectedMillis;
          } else if (pricingMode === 'hourly') {
            const hourlyRate = g.baseRate || hotelSettings?.hourlyRate || 500;
            const paidAmount = typeof g.paidAmount === 'number' ? g.paidAmount : 0;
            const totalHours = hourlyRate > 0 ? Math.max(1, Math.floor(paidAmount / hourlyRate)) : ((g.stayDurationHours || 3) + (g.extraPaidHours || 0));
            expectedCheckOutMillis = checkInStart + (totalHours * 60 * 60 * 1000);
          } else {
            // Daily mode
            const checkInDate = g.checkInDate || getLocalDateString();
            const checkOutDate = g.checkOutDate || checkInDate;
            const bookedNights = calculateNights(checkInDate, checkOutDate, g.isLateCheckout, hotelSettings, g.checkInTime);
            const totalPaidNights = typeof g.paidDays === 'number' ? g.paidDays : bookedNights;
            const adjustedCheckIn = getAdjustedCheckInDate(checkInDate, g.checkInTime);
            const finalCheckOutDate = totalPaidNights > 0 ? addDaysToDateString(adjustedCheckIn, totalPaidNights) : checkInDate;
            const [endH, endM] = (hotelSettings?.defaultCheckOutTime || "12:00").split(':').map(Number);
            try {
              const parts = finalCheckOutDate.split('-');
              let outDate: Date;
              if (parts.length === 3) {
                outDate = new Date(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10));
              } else {
                outDate = new Date(finalCheckOutDate);
              }
              outDate.setHours(isNaN(endH) ? 12 : endH, isNaN(endM) ? 0 : endM, 0, 0);
              expectedCheckOutMillis = outDate.getTime();
            } catch {
              const inDate = new Date(checkInStart);
              const outDate = new Date(inDate);
              outDate.setDate(inDate.getDate() + totalPaidNights);
              outDate.setHours(isNaN(endH) ? 12 : endH, isNaN(endM) ? 0 : endM, 0, 0);
              expectedCheckOutMillis = outDate.getTime();
            }
          }

          if (nowTime >= expectedCheckOutMillis) {
            // Overdue! Verify if we already have a notification for this guest stay
            const notifKey = `overdue_guest_${g.id}_${expectedCheckOutMillis}`;
            const alreadyNotified = notifiedOverdueKeysRef.current.has(notifKey) || notifications.some(n => n.id === notifKey || n.content.includes(g.id));
            if (!alreadyNotified) {
              notifiedOverdueKeysRef.current.add(notifKey);
              playBuzzerSound();
              
              // Audio announcement in Arabic
              if (typeof window !== 'undefined' && window.speechSynthesis && hotelSettings?.enableVoiceAlert !== false) {
                try {
                  const style = hotelSettings?.voiceAlertStyle || 'style1';
                  const genderConfig = hotelSettings?.voiceAlertGender || 'default';
                  
                  let speechText = '';
                  let selectedGender: 'male' | 'female' | 'default' = genderConfig;
                  
                  if (style === 'style1') {
                    speechText = `انتهت فترة اقامة النزيل ${g.firstNameAr || ''} ${g.lastNameAr || ''} في الغرفة رقم ${g.roomNumber}. يجب الدفع لتمديد فترة الاقامة او اخلاء الغرفة.`;
                  } else if (style === 'style2') {
                    speechText = `تنبيه هام: انتهت فترة إقامة النزيل ${g.firstNameAr || ''} ${g.lastNameAr || ''} في الغرفة رقم ${g.roomNumber}. يرجى التوجه للاستقبال لتسوية الدفع وتمديد الإقامة أو تسليم الغرفة.`;
                    if (selectedGender === 'default') {
                      selectedGender = 'female';
                    }
                  } else {
                    speechText = `نداء من الاستقبال: انتهت مدة حجز النزيل ${g.firstNameAr || ''} ${g.lastNameAr || ''} للغرفة رقم ${g.roomNumber}. يرجى دفع الرصيد المستحق لتمديد الإقامة أو إخلاء الغرفة.`;
                  }

                  const utterance = new SpeechSynthesisUtterance(speechText);
                  utterance.lang = 'ar-SA';
                  
                  // Retrieve available voices and find matches for Arabic and gender
                  const voices = window.speechSynthesis.getVoices();
                  const arabicVoices = voices.filter(v => v.lang.startsWith('ar') || v.lang.includes('ar'));
                  
                  if (arabicVoices.length > 0) {
                    if (selectedGender === 'female') {
                      const femaleVoice = arabicVoices.find(v => 
                        v.name.toLowerCase().includes('female') || 
                        v.name.toLowerCase().includes('leila') || 
                        v.name.toLowerCase().includes('hoda') || 
                        v.name.toLowerCase().includes('muna') || 
                        v.name.toLowerCase().includes('laila') || 
                        v.name.toLowerCase().includes('zira') ||
                        v.name.toLowerCase().includes('lila') ||
                        v.name.toLowerCase().includes('sana') ||
                        v.name.toLowerCase().includes('yasmin') ||
                        v.name.toLowerCase().includes('mary') ||
                        v.name.toLowerCase().includes('zeina')
                      ) || arabicVoices[0];
                      utterance.voice = femaleVoice;
                    } else if (selectedGender === 'male') {
                      const maleVoice = arabicVoices.find(v => 
                        v.name.toLowerCase().includes('male') || 
                        v.name.toLowerCase().includes('naeem') || 
                        v.name.toLowerCase().includes('tarik') || 
                        v.name.toLowerCase().includes('mehdi')
                      ) || arabicVoices[1] || arabicVoices[0];
                      utterance.voice = maleVoice;
                    } else {
                      const defaultArVoice = arabicVoices.find(v => v.default) || arabicVoices[0];
                      utterance.voice = defaultArVoice;
                    }
                  }
                  
                  window.speechSynthesis.speak(utterance);
                } catch (_) {}
              }

              triggerNotification(
                'reminder_alert',
                `تنبيه انتهاء الإقامة: غرفة ${g.roomNumber} 🚨`,
                `انتهت فترة الإقامة للنزيل ${g.firstNameAr} ${g.lastNameAr} في الغرفة ${g.roomNumber}. يجب عليه الدفع للتمديد أو تسجيل المغادرة فوراً. (الرقم التعريفي للنزيل: ${g.id})`
              ).catch(e => console.error("Error sending overdue notification:", e));
            }
          }
        }
      });
    }, 4000);

    return () => clearInterval(interval);
  }, [reminders, guests, notifications, hotelSettings]);


  // If loading Firebase authentication state, render a polished traditional loading indicator
  if (isAuthLoading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-[#070d19] flex items-center justify-center">
        <div className="glass-panel p-8 text-center max-w-sm space-y-4">
          <Sparkles className="w-12 h-12 text-amber-500 animate-spin mx-auto" />
          <p className="text-sm font-black text-slate-800 dark:text-white font-sans">تأمين الاتصال بسيرفرات النظام...</p>
        </div>
      </div>
    );
  }

  // App is open directly with bypassed security block
  if (printingGuest) {
    return <PrintableForm guest={printingGuest} hotelSettings={hotelSettings} onClose={() => setPrintingGuest(null)} />;
  }

  const unreadNotesCount = unreadNotes.length;

  return (
    <div 
      className={`min-h-screen bg-slate-50 dark:bg-[#070d19] relative flex flex-col items-center w-full overflow-x-hidden ${
        activeTab === 'notes' ? 'md:h-screen md:overflow-hidden' : ''
      }`}
    >
      {/* 🔮 Soft dark/light responsive glaze overlay for supreme readability above the zellige meshes */}
      <div className="absolute inset-0 bg-slate-50/80 dark:bg-[#050a12]/92 pointer-events-none z-0"></div>
      
      {/* 🌟 Ornate Dynamic Decorative Highlight Bar */}
      <div className="w-full h-1.5 bg-gradient-to-r from-amber-500 via-[#cca43b] to-amber-600 relative z-50 shadow-md"></div>
      {/* Dynamic Touch metrics scale, spacing, and order alignment modifiers with RTL support */}
      <style>{`
        /* Dynamic Button Active Feedback */
        button:active, .btn:active, .glass-btn-primary:active {
          transform: scale(0.98) !important;
        }

        /* Dynamic Button Spacing & Density scale gaps */
        .grid-gap-dynamic, .gap-dynamic {
          gap: ${buttonSpacing === 'compact' ? '0.35rem' : buttonSpacing === 'relaxed' ? '1.25rem' : '0.75rem'} !important;
        }
      `}</style>

      
      {role && (
        <>
          {/* 🏛️ Ornate Top Title Bar (شريط العنوان العلوي للمرقد) */}
          <div className="sticky top-0 left-0 right-0 min-h-16 h-auto py-2.5 sm:py-0 bg-white/95 dark:bg-[#0c101d]/95 backdrop-blur-md border-b border-slate-200/80 dark:border-slate-800/80 z-[80] flex flex-wrap items-center justify-between px-4 sm:px-6 select-none shadow-sm gap-2" dir="rtl">
            <div className="flex items-center gap-3">
              {/* Brand Logo & Name */}
              <div className="flex items-center gap-2 shrink-0">
                <BrandLogo variant="icon" className="w-12 h-12 shrink-0 scale-90" />
                <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate max-w-[150px] sm:max-w-none">
                  {hotelSettings?.hotelNameAr || 'مرقد الضيافة'}
                </span>
              </div>
              
              {/* Divider */}
              <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-2 sm:mx-3"></div>
              
              {/* Active Page Title (دمج عناوين الصفحات) */}
              <div className="flex items-center gap-1.5 animate-in fade-in slide-in-from-right-2 duration-300">
                <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse"></span>
                <span className="text-xs sm:text-sm font-black text-[#cca43b] dark:text-amber-400">
                  {activePageTitle}
                </span>
              </div>
            </div>

            {/* Left elements of header bar */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 justify-end">
              {/* 1. مخطط وحالة الغرف */}
              {activeTab === 'rooms' && (
                <>
                  {!hotelSettings?.hideParliamentLayout && (
                    <div className="flex bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-0.5 sm:p-1 rounded-xl items-center gap-0.5 sm:gap-1 shadow-inner">
                      <button
                        type="button"
                        onClick={() => handleSetViewModeGlobal('grid')}
                        className={`py-1 sm:py-1.5 px-2 sm:px-3 rounded-lg text-[10px] sm:text-[11px] font-black transition-all duration-200 cursor-pointer flex items-center gap-1 ${
                          viewMode === 'grid'
                            ? 'bg-[#cca43b] text-slate-950 shadow-sm'
                            : 'text-slate-650 dark:text-slate-400 hover:text-[#cca43b] dark:hover:text-white'
                        }`}
                        title="عرض شبكة الغرف"
                      >
                        <LayoutTemplate className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        <span className="hidden sm:inline">الشبكة</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSetViewModeGlobal('circular')}
                        className={`py-1 sm:py-1.5 px-2 sm:px-3 rounded-lg text-[10px] sm:text-[11px] font-black transition-all duration-200 cursor-pointer flex items-center gap-1 ${
                          viewMode === 'circular'
                            ? 'bg-[#cca43b] text-slate-950 shadow-sm'
                            : 'text-slate-650 dark:text-slate-400 hover:text-[#cca43b] dark:hover:text-white'
                        }`}
                        title="المخطط الدائري"
                      >
                        <span className="text-[10px] sm:text-xs font-sans leading-none">⭕</span>
                        <span className="hidden sm:inline">الدائري</span>
                      </button>
                    </div>
                  )}

                  {role === 'receptionist' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoomGlobal(null);
                        setEditingGuest(null);
                        setActiveTab('form');
                      }}
                      className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#cca43b] to-[#dfb145] text-slate-950 hover:from-amber-600 hover:to-amber-500 font-black text-[10px] sm:text-xs flex items-center gap-1 sm:gap-1.5 shadow-md hover:shadow-lg transition-all duration-200 active:scale-95 cursor-pointer border-b border-amber-600/50"
                      title="تسجيل نزيل جديد"
                    >
                      <UserPlus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      <span className="hidden sm:inline">تسجيل نزيل جديد</span>
                      <span className="inline sm:hidden">تسجيل</span>
                    </button>
                  )}
                </>
              )}

              {/* 2. سجل النزلاء */}
              {activeTab === 'registry' && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveTab('rooms')}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-[#0C1424] dark:hover:bg-slate-900 border border-slate-200 dark:border-[#cca43b]/40 dark:hover:border-[#cca43b] text-slate-700 dark:text-white font-extrabold px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl text-[10px] sm:text-xs flex items-center gap-1 sm:gap-1.5 shadow-sm cursor-pointer transition-all duration-300 whitespace-nowrap"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5 sm:hidden shrink-0 text-slate-500 dark:text-slate-400" />
                    <span className="hidden sm:inline">العودة لمخطط الغرف</span>
                    <span className="inline sm:hidden">مخطط الغرف</span>
                  </button>

                  {role === 'receptionist' && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedRoomGlobal(null);
                        setEditingGuest(null);
                        setActiveTab('form');
                      }}
                      className="px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#cca43b] to-[#dfb145] text-slate-950 hover:from-amber-600 hover:to-amber-500 font-black text-[10px] sm:text-xs flex items-center gap-1 sm:gap-1.5 shadow-md hover:shadow-lg transition-all duration-200 active:scale-95 cursor-pointer border-b border-amber-600/50 whitespace-nowrap"
                    >
                      <UserPlus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                      <span className="hidden sm:inline">تسجيل نزيل جديد</span>
                      <span className="inline sm:hidden">تسجيل</span>
                    </button>
                  )}
                </>
              )}

              {/* 3. إعدادات النظام */}
              {activeTab === 'settings' && (
                <div className="flex bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-0.5 sm:p-1 rounded-xl items-center gap-1 shadow-inner">
                  <button
                    type="button"
                    onClick={() => setSettingsSection('info')}
                    className={`py-1 sm:py-1.5 px-2.5 sm:px-4 rounded-lg text-[10px] sm:text-xs font-black transition-all duration-200 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      settingsSection === 'info'
                        ? 'bg-[#cca43b] text-slate-950 shadow-sm'
                        : 'text-slate-650 dark:text-slate-400 hover:text-[#cca43b] dark:hover:text-white'
                    }`}
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>البيانات واللوائح المرقدية</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSettingsSection('rooms_config')}
                    className={`py-1 sm:py-1.5 px-2.5 sm:px-4 rounded-lg text-[10px] sm:text-xs font-black transition-all duration-200 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      settingsSection === 'rooms_config'
                        ? 'bg-[#cca43b] text-slate-950 shadow-sm'
                        : 'text-slate-650 dark:text-slate-400 hover:text-[#cca43b] dark:hover:text-white'
                    }`}
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" />
                    <span>إدارة وتهيئة غرف المرقد</span>
                  </button>
                </div>
              )}

              {/* 4. صفحة استمارة التسجيل */}
              {activeTab === 'form' && (
                <>
                  {formHeaderActions && (
                    <div className="flex items-center gap-1 sm:gap-1.5 bg-slate-100 dark:bg-slate-950/35 p-1 rounded-xl border border-slate-200 dark:border-white/5 shadow-inner">
                      <button 
                        type="button"
                        onClick={() => formHeaderActions.onSave()}
                        className="flex items-center gap-1 bg-[#cca43b] hover:bg-[#b08b30] text-slate-950 font-black py-1.5 px-2.5 rounded-lg text-[9px] sm:text-[11px] cursor-pointer shadow transition-all duration-200 active:scale-95 whitespace-nowrap"
                        title="حفظ بيانات النزيل فقط"
                      >
                        <Save className="w-3 h-3 text-slate-950" />
                        <span className="hidden sm:inline">{editingGuest ? 'حفظ التعديلات' : 'حفظ النزيل فقط'}</span>
                        <span className="sm:hidden">حفظ</span>
                      </button>

                      <button 
                        type="button"
                        onClick={() => formHeaderActions.onSaveAndPrint()}
                        className="flex items-center gap-1 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-black py-1.5 px-2.5 rounded-lg text-[9px] sm:text-[11px] cursor-pointer shadow-lg transition-all duration-250 active:scale-95 border border-emerald-500/20 whitespace-nowrap"
                        title="حفظ وطباعة استمارة النزيل"
                      >
                        <Printer className="w-3 h-3 text-emerald-100" />
                        <span className="hidden sm:inline">حفظ وطباعة الاستمارة</span>
                        <span className="sm:hidden">حفظ وطباعة</span>
                      </button>

                      <button 
                        type="button"
                        onClick={() => formHeaderActions.onPreviewPrint()}
                        className="flex items-center gap-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-850 dark:hover:bg-slate-800 text-slate-900 dark:text-white font-black py-1.5 px-2.5 rounded-lg text-[9px] sm:text-[11px] cursor-pointer shadow border border-slate-300 dark:border-slate-700 transition-all duration-200 active:scale-95 whitespace-nowrap"
                        title="معاينة وطباعة الاستمارة مباشرة دون حفظ"
                      >
                        <Printer className="w-3 h-3 text-amber-600 dark:text-[#cca43b]" />
                        <span className="hidden sm:inline">معاينة وطباعة فقط</span>
                        <span className="sm:hidden">معاينة</span>
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setActiveTab('rooms')}
                    className="bg-slate-100 hover:bg-slate-200 dark:bg-[#0C1424] dark:hover:bg-slate-900 border border-slate-200 dark:border-[#cca43b]/40 text-slate-700 dark:text-white font-extrabold py-1.5 px-2.5 sm:px-3.5 rounded-xl text-[10px] sm:text-xs flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5 sm:hidden shrink-0 text-slate-500 dark:text-slate-400" />
                    <span className="hidden sm:inline">العودة لمخطط الغرف</span>
                    <span className="inline sm:hidden">مخطط الغرف</span>
                  </button>

                  <button 
                    type="button"
                    onClick={() => setActiveTab('registry')}
                    className="flex items-center gap-1 bg-[#cca43b]/15 hover:bg-[#cca43b]/25 text-amber-600 dark:text-amber-200 font-extrabold py-1.5 px-2.5 sm:px-3.5 rounded-xl transition-all duration-350 shadow-sm text-[10px] sm:text-xs cursor-pointer group border border-[#cca43b]/30 whitespace-nowrap"
                  >
                    <LayoutTemplate className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 group-hover:scale-110 transition-transform" />
                    <span>سجل النزلاء</span>
                  </button>

                  <button 
                    type="button"
                    onClick={() => setActiveTab('services')}
                    className="flex items-center gap-1 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-600 dark:text-emerald-300 font-extrabold py-1.5 px-2.5 sm:px-3.5 rounded-xl transition-all duration-350 shadow-sm text-[10px] sm:text-xs cursor-pointer group border border-emerald-500/30 whitespace-nowrap"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300 group-hover:scale-110 transition-transform" />
                    <span>الخدمات الاقتصادية</span>
                  </button>
                </>
              )}

              {/* Divider */}
              <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 sm:mx-1"></div>

              {/* Toggle Sidebar Button */}
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800/85 text-slate-700 dark:text-slate-300 hover:text-[#cca43b] dark:hover:text-amber-400 hover:bg-slate-200 dark:hover:bg-slate-800 active:scale-95 transition-all duration-200 cursor-pointer flex items-center justify-center group shadow-sm"
                title="القائمة الرئيسية"
              >
                <Menu className="w-4.5 h-4.5 sm:w-5 sm:h-5 transition-transform group-hover:rotate-90 duration-300" />
                {reminders.filter(r => !r.isTriggered && r.alertAt).length > 0 && (
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-red-500 animate-pulse"></span>
                )}
              </button>
            </div>
          </div>

          {/* 🚪 Premium Sidebar Navigation Overlay */}
          <AnimatePresence>
            {isSidebarOpen && (
              <div className="fixed inset-0 z-[100] flex justify-start" dir="rtl">
                {/* Backdrop blur click-away closer */}
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setIsSidebarOpen(false)}
                  className="absolute inset-0 bg-slate-950/60 backdrop-blur-xs cursor-pointer"
                />
                
                {/* Sidebar Panel */}
                <motion.div 
                  initial={{ x: '100%' }}
                  animate={{ x: 0 }}
                  exit={{ x: '100%' }}
                  transition={{ type: 'spring', damping: 25, stiffness: 220 }}
                  className="relative w-80 max-w-full bg-slate-950 border-l border-slate-800/90 h-full flex flex-col justify-between shadow-2xl z-10 font-sans"
                  dir="rtl"
                >
                  <div className="flex-1 overflow-y-auto p-6 space-y-6">
                    
                    {/* Sidebar Header */}
                    <div className="flex justify-between items-center border-b border-slate-800/60 pb-4">
                      <div className="flex items-center gap-2.5">
                        <BrandLogo variant="icon" />
                        <div className="flex flex-col text-right">
                          <span className="text-xs font-black text-white">{hotelSettings?.hotelNameAr || 'مرقد'}</span>
                          <span className="text-[8.5px] text-slate-400 font-bold">لوحة التحكم المرقدية</span>
                        </div>
                      </div>
                      <button 
                        onClick={() => setIsSidebarOpen(false)}
                        className="text-xs text-slate-400 hover:text-white bg-slate-900 border border-slate-800/80 w-8 h-8 rounded-full flex items-center justify-center cursor-pointer hover:bg-slate-800 transition-all active:scale-95 text-center font-bold"
                        title="إغلاق القائمة"
                      >
                        ×
                      </button>
                    </div>

                    {/* Navigation Categories */}
                    <div className="space-y-2.5">
                      <span className="text-[9px] font-black text-slate-500 uppercase tracking-wider block pr-1">
                        أقسام النظام الرئيسية
                      </span>
                      <nav className="space-y-1.5">
                        {/* 1. Room Map */}
                        {role !== 'police' && isPageEnabled('rooms') && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('rooms'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                              activeTab === 'rooms' 
                                ? 'text-white bg-emerald-50/10 border border-emerald-500/30 font-black shadow-inner shadow-emerald-500/5' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <LayoutTemplate className="w-4.5 h-4.5 text-emerald-400" />
                            <span className="text-[11px] font-black">مخطط وحالة الغرف</span>
                          </button>
                        )}

                        {/* 2. Guest Directory */}
                        {isPageEnabled('registry') && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('registry'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                              activeTab === 'registry' 
                                ? 'text-white bg-amber-500/10 border border-amber-500/30 font-black shadow-inner shadow-amber-500/5' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <Users className="w-4.5 h-4.5 text-amber-400" />
                            <span className="text-[11px] font-black">سجل النزلاء والحركة</span>
                          </button>
                        )}

                        {/* 2.4 Online Bookings */}
                        {role === 'receptionist' && isPageEnabled('bookings') && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('bookings'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                              activeTab === 'bookings'
                                ? 'text-white bg-sky-500/10 border border-sky-500/30 font-black shadow-inner shadow-sky-500/5'
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <Globe className="w-4.5 h-4.5 text-sky-400" />
                            <span className="text-[11px] font-black">الحجوزات الإلكترونية</span>
                            {bookings.filter(b => b.status === 'confirmed').length > 0 && (
                              <span className="mr-auto bg-sky-500 text-white text-[9px] font-black px-1.5 py-0.5 rounded-full">
                                {bookings.filter(b => b.status === 'confirmed').length}
                              </span>
                            )}
                          </button>
                        )}

                        {/* 2.45 Fridge */}
                        {role === 'receptionist' && isPageEnabled('fridge') && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('fridge'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                              activeTab === 'fridge'
                                ? 'text-white bg-sky-500/10 border border-sky-500/30 font-black shadow-inner shadow-sky-500/5'
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <Refrigerator className="w-4.5 h-4.5 text-sky-400" />
                            <span className="text-[11px] font-black">الثلاجة</span>
                          </button>
                        )}

                        {/* 2.5 Economic Services */}
                        {role === 'receptionist' && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('services'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                              activeTab === 'services' 
                                ? 'text-white bg-emerald-500/10 border border-emerald-500/30 font-black shadow-inner shadow-emerald-500/5' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <ShoppingBag className="w-4.5 h-4.5 text-emerald-400" />
                            <span className="text-[11px] font-black">الخدمات والمنتجات الاقتصادية</span>
                          </button>
                        )}

                        {/* 3. Add Guest Form */}
                        {role === 'receptionist' && isPageEnabled('form') && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('form'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer ${
                              activeTab === 'form' 
                                ? 'text-white bg-blue-500/10 border border-blue-500/30 font-black shadow-inner shadow-blue-500/5' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <UserCheck className="w-4.5 h-4.5 text-blue-400" />
                            <span className="text-[11px] font-black">تسجيل نزيل جديد</span>
                          </button>
                        )}

                        {/* 4. Settings Screen */}
                        {role === 'receptionist' && isPageEnabled('settings') && (
                          <button
                            type="button"
                            onClick={() => { setEditingGuest(null); setActiveTab('settings'); setIsSidebarOpen(false); }}
                            className={`w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer relative ${
                              activeTab === 'settings' 
                                ? 'text-white bg-amber-500/10 border border-[#cca43b]/30 font-black shadow-inner shadow-amber-500/5' 
                                : 'text-slate-400 hover:text-white hover:bg-white/5 border border-transparent'
                            }`}
                          >
                            <Settings className="w-4.5 h-4.5 text-[#cca43b]" />
                            <span className="text-[11px] font-black">إعدادات النظام والتحكم</span>
                            {reminders.filter(r => !r.isTriggered && r.alertAt).length > 0 && (
                              <span className="absolute left-4 top-1/2 -translate-y-1/2 flex h-2.5 w-2.5 items-center justify-center rounded-full bg-red-650 animate-pulse shadow"></span>
                            )}
                          </button>
                        )}

                        {/* 5. Reminders Modal quick launcher */}
                        {role === 'receptionist' && !hotelSettings?.hideStaffRemindersButton && (
                          <button
                            type="button"
                            onClick={() => { setIsRemindersOpen(true); setIsSidebarOpen(false); }}
                            className="w-full h-11 px-4 rounded-xl flex items-center gap-3 transition-all cursor-pointer text-amber-500 hover:text-amber-400 hover:bg-white/5 border border-transparent relative"
                          >
                            <Bell className="w-4.5 h-4.5 text-amber-500 animate-[pulse_2.5s_infinite]" />
                            <span className="text-[11px] font-black text-slate-350">المنبهات والمذكرات</span>
                          </button>
                        )}
                      </nav>
                    </div>



                  </div>

                  {/* Sidebar Footer Controls */}
                  <div className="p-6 border-t border-slate-800/60 bg-slate-900/40 text-center">
                    <p className="text-[7.5px] text-slate-500 font-bold">كل الحقوق محفوظة © {new Date().getFullYear()}</p>
                  </div>

                </motion.div>
              </div>
            )}
          </AnimatePresence>
        </>
      )}
      {/* Main Content Dashboard Layout */}
      <main className={`w-full flex-1 relative z-10 mx-auto flex flex-col pb-12 ${
        activeTab === 'rooms'
          ? 'pt-4 md:pt-6 px-1 sm:px-2 md:px-3 lg:px-4 max-w-full space-y-6'
          : activeTab === 'form'
            ? 'pt-4 md:pt-6 px-2 sm:px-4 max-w-full space-y-6'
            : 'pt-4 md:pt-6 px-4 max-w-7xl space-y-6'
      }`}>

        {/* Real-time Messenger Notification & Recommendations Bar */}
        {role && unreadNotes.length > 0 && activeTab !== 'notes' && (
          <motion.div
            initial={{ opacity: 0, y: -15 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-3xl border border-amber-300 dark:border-amber-500/35 bg-[#fcfaf2]/95 dark:bg-slate-900/90 backdrop-blur-md p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 shadow-xl dark:shadow-2xl relative overflow-hidden group select-none"
          >
            {/* Ambient golden glow animations in the border background */}
            <div className="absolute inset-0 bg-gradient-to-tr from-amber-500/5 via-transparent to-indigo-500/5 pointer-events-none"></div>

            <div className="flex items-start gap-3 w-full">
              {/* Pulsing indicator reflecting the priority of the latest message */}
              <div className="relative mt-1 shrink-0">
                <span className="absolute inline-flex h-4.5 w-4.5 rounded-full bg-red-500 opacity-65 animate-ping"></span>
                <span className="relative inline-flex rounded-full h-4 w-4 bg-red-600 border border-amber-300"></span>
              </div>
              
              <div className="text-right flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-black uppercase text-[#cca43b] dark:text-amber-400 px-2.5 py-0.5 rounded-full bg-amber-500/10 border border-[#cca43b]/20">
                    توصية وأشعار فوري جديد
                  </span>
                  <span className="text-[10px] text-slate-700 dark:text-slate-350 font-extrabold flex items-center gap-1 bg-slate-500/10 dark:bg-black/25 px-2 py-0.5 rounded-md">
                    • {unreadNotes.length} غير مقروءة
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-slate-900 dark:text-slate-100 font-bold mt-1 max-w-2xl leading-relaxed text-right">
                  {unreadNotes[0].priority === 'danger' ? '[هام جداً]: ' : '[توصية]: '}
                  {unreadNotes[0].content}
                </p>
                <div className="text-[10px] text-slate-650 dark:text-slate-400 font-medium mt-1 flex items-center justify-start gap-1 direction-rtl">
                  <span>المرسل:</span>
                  <span className="font-extrabold text-slate-800 dark:text-slate-300">
                    {unreadNotes[0].senderRole === 'police' ? 'الشرطة الوطنية' : 'موظف الاستقبال'}
                  </span>
                  {unreadNotes[0].senderUsername && (
                    <span className="text-slate-500 dark:text-slate-450">({unreadNotes[0].senderUsername})</span>
                  )}
                  <span className="mx-1">•</span>
                  <span className="text-slate-500 dark:text-slate-350">{new Date(unreadNotes[0].timestamp).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end">
              <button
                type="button"
                onClick={() => handleMarkNoteAsRead(unreadNotes[0].id)}
                className="rtl px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-500/20 hover:bg-emerald-100 dark:hover:bg-emerald-500/30 text-emerald-800 dark:text-emerald-350 hover:text-emerald-950 dark:hover:text-white border border-emerald-300 dark:border-emerald-500/40 text-[11px] font-black transition-all cursor-pointer hover:scale-103 active:scale-97 flex items-center gap-1"
              >
                ✓ قراءة 
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('notes')}
                className="rtl px-4 py-1.5 rounded-xl bg-amber-50 dark:bg-[#cca43b]/25 hover:bg-amber-100 dark:hover:bg-[#cca43b]/40 text-[#cca43b] dark:text-[#cca43b] dark:hover:text-white border border-[#cca43b]/50 text-[11px] font-black transition-all cursor-pointer hover:scale-103 active:scale-97 flex items-center gap-1"
              >
                تصفح المحادثة
              </button>
            </div>
          </motion.div>
        )}



        {/* Hub-specific Sub-Navigation Header Tracker */}
        {(() => {
          const category = ['registry', 'form'].includes(activeTab) 
            ? 'guests' 
            : ['accounting', 'settings'].includes(activeTab) 
              ? 'operations' 
              : 'rooms';

          if (category === 'rooms' || category === 'guests' || category === 'operations') return null;

          return (
            <motion.div 
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="mb-6 mx-auto max-w-7xl px-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-slate-200/60 dark:border-slate-800/80 bg-white/60 dark:bg-slate-950/40 p-3 rounded-2xl backdrop-blur-md shadow-sm select-none"
              dir="rtl"
            >
              <div className="flex items-center gap-2">
                <span className="text-sm">
                  
                </span>
                <span className="text-xs font-extrabold text-slate-800 dark:text-slate-200 font-sans tracking-tight">
                  العمليات الفنية والمالية والتحكم في النظام
                </span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#cca43b]/10 text-[#cca43b] border border-[#cca43b]/20 font-sans font-medium">
                  لوحة العمليات والتحكم
                </span>
              </div>

              {/* Advanced Slider System (شريط سحب ذكي تفاعلي) */}
              <div className="relative flex items-center justify-between bg-slate-100/50 dark:bg-slate-900/40 p-1.5 rounded-2xl border border-slate-250/50 dark:border-slate-800/60 w-full lg:w-auto overflow-hidden">
                
                {/* Right Arrow Trigger (scrollRight) */}
                <button
                  type="button"
                  onClick={() => {
                    if (subNavRef.current) {
                      subNavRef.current.scrollBy({ left: 180, behavior: 'smooth' });
                    }
                  }}
                  className="flex items-center justify-center w-7 h-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm text-slate-600 dark:text-slate-350 hover:text-[#cca43b] hover:border-[#cca43b]/40 cursor-pointer shrink-0 z-10 ml-2 transition-all hover:scale-110 active:scale-95"
                  title="تمرير لليمين"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>

                {/* Sub Nav Items Container (Middle element with drag capability) */}
                <div 
                  ref={subNavRef}
                  onMouseDown={handleSubNavMouseDown}
                  onMouseMove={handleSubNavMouseMove}
                  onMouseUp={handleSubNavMouseUpOrLeave}
                  onMouseLeave={handleSubNavMouseUpOrLeave}
                  className={`subnav-drag-scroll flex items-center gap-2 overflow-x-auto whitespace-nowrap py-1 px-3 mx-1 scroll-smooth select-none ${
                    subNavDrag.isDragging ? 'cursor-grabbing scale-[0.985] duration-150' : 'cursor-grab'
                  }`}
                  style={{
                    maxWidth: 'calc(100vw - 120px)',
                    scrollbarWidth: 'thin',
                    userSelect: 'none'
                  }}
                >

                  {category === 'operations' && role === 'receptionist' && (
                  <>
                    {isPageEnabled('settings') && (
                      <button
                        type="button"
                        onClick={() => setActiveTab('settings')}
                        className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer flex items-center gap-1.5 ${
                          activeTab === 'settings'
                            ? 'bg-[#cca43b]/10 text-[#cca43b] border border-[#cca43b]/30'
                            : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-white/5 border border-transparent'
                        }`}
                      >
                        <Sliders className="w-3.5 h-3.5 text-[#cca43b]" />
                        <span>إعدادات التطبيق للألوان</span>
                      </button>
                    )}


                  </>
                )}
              </div>

              {/* Left Arrow Trigger (scrollLeft) */}
              <button
                type="button"
                onClick={() => {
                  if (subNavRef.current) {
                    subNavRef.current.scrollBy({ left: -180, behavior: 'smooth' });
                  }
                }}
                className="flex items-center justify-center w-7 h-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm text-slate-600 dark:text-slate-350 hover:text-[#cca43b] hover:border-[#cca43b]/40 cursor-pointer shrink-0 z-10 mr-2 transition-all hover:scale-110 active:scale-95"
                title="تمرير لليسار"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

            </div>
          </motion.div>
        );
      })()}

        {activeTab === 'rooms' && role !== 'police' ? (
          <RoomMapView 
            guests={guests}
            roomStatuses={roomStatuses}
            onUpdateRoomStatus={handleUpdateRoomStatus}
            onNavigateToForm={() => { setEditingGuest(null); setActiveTab('form'); }}
            onSelectRoomGlobal={setSelectedRoomGlobal}
            role={role || 'receptionist'}
            hotelSettings={hotelSettings}
            onUpdateGuest={handleUpdateGuest}
            pageConfigs={pageConfigs}
            viewMode={viewMode}
            setViewMode={handleSetViewModeGlobal}
            showerUnits={showerUnits}
            onUpdateShowerUnits={handleUpdateShowerUnits}
            currentUsername={firebaseUser?.email?.split('@')[0] || 'receptionist'}
          />
        ) : activeTab === 'form' && role === 'receptionist' ? (
           <GuestForm 
            initialData={editingGuest}
            guests={guests}
            roomStatuses={roomStatuses}
            onUpdateRoomStatus={handleUpdateRoomStatus}
            onAddGuest={handleAddGuest} 
            onUpdateGuest={handleFullUpdateGuest}
            onNavigateToRegistry={() => setActiveTab('registry')}
            onNavigateToRooms={() => setActiveTab('rooms')}
            onFormActiveStateChange={setIsEnteringData}
            isRoomPanelOpen={isRoomPanelOpen}
            setIsRoomPanelOpen={setIsRoomPanelOpen}
            selectedRoomGlobal={selectedRoomGlobal}
            setSelectedRoomGlobal={setSelectedRoomGlobal}
            onPrintGuest={setPrintingGuest}
            pageConfigs={pageConfigs}
            hotelSettings={hotelSettings}
            onRegisterHeaderActions={setFormHeaderActions}
            prefill={guestPrefillData}
          />
        ) : activeTab === 'bookings' && role === 'receptionist' ? (
          <OnlineBookingsView
            bookings={bookings}
            onConvert={handleConvertBookingToGuest}
            onCancel={handleCancelBooking}
          />
        ) : activeTab === 'services' && role === 'receptionist' ? (
          <EconomicServicesView
            serviceItems={serviceItems}
            onUpdateServiceItems={handleUpdateServiceItems}
            serviceFacilities={serviceFacilities}
            onUpdateServiceFacilities={handleUpdateServiceFacilities}
            serviceOrders={serviceOrders}
            onAddServiceOrder={handleAddServiceOrder}
            guests={guests}
            onRecordFinanceIncome={handleRecordFinanceIncome}
            hotelSettings={hotelSettings}
            currentUsername={firebaseUser?.email?.split('@')[0] || 'receptionist'}
          />
        ) : activeTab === 'fridge' && role === 'receptionist' ? (
          <FridgeView
            serviceItems={serviceItems}
            onUpdateServiceItems={handleUpdateServiceItems}
            serviceOrders={serviceOrders}
            onAddServiceOrder={handleAddServiceOrder}
            guests={guests}
            onRecordFinanceIncome={handleRecordFinanceIncome}
            hotelSettings={hotelSettings}
            currentUsername={firebaseUser?.email?.split('@')[0] || 'receptionist'}
          />
        ) : activeTab === 'settings' && role === 'receptionist' ? (
           <SettingsScreen 
            onClose={() => setActiveTab('rooms')}
            receptionistPin={receptionistPin}
            policePin={policePin}
            onUpdateReceptionistPin={(newPin) => {
              setReceptionistPin(newPin);
              localStorage.setItem('receptionistPin', newPin);
            }}
            onUpdatePolicePin={(newPin) => {
              setPolicePin(newPin);
              localStorage.setItem('policePin', newPin);
            }}
            authorizedEmails={authorizedEmails}
            onAddAuthorizedEmail={handleAddAuthorizedEmail}
            onRemoveAuthorizedEmail={handleRemoveAuthorizedEmail}
            firebaseUser={firebaseUser}
            colorTheme={colorTheme}
            setColorTheme={setColorTheme}
            zelligeOpacity={zelligeOpacity}
            setZelligeOpacity={setZelligeOpacity}
            buttonSpacing={buttonSpacing}
            setButtonSpacing={setButtonSpacing}
            buttonAlignment={buttonAlignment}
            setButtonAlignment={setButtonAlignment}
            manualUsers={manualUsers}
            onUpdateManualUsers={handleUpdateManualUsers}
            hotelSettings={hotelSettings}
            onUpdateHotelSettings={handleUpdateHotelSettings}
            settingsSection={settingsSection}
            setSettingsSection={setSettingsSection}
          />
        ) : (
           <GuestRegistry 
            guests={guests} 
            role={role}
            roomStatuses={roomStatuses}
            onUpdateRoomStatus={handleUpdateRoomStatus}
            onNavigateToForm={() => { setEditingGuest(null); setActiveTab('form'); }}
            onNavigateToRooms={() => setActiveTab('rooms')}
            onPrintGuest={g => setPrintingGuest(g)}
            onUpdateGuest={handleUpdateGuest}
            onDeleteGuest={handleDeleteGuest}
            onEditFullGuest={handleEditFullGuest}
            hotelSettings={hotelSettings}
            pageConfigs={pageConfigs}
            profiles={profiles}
            currentUsername={firebaseUser?.email?.split('@')[0] || 'receptionist'}
          />
        )}
      </main>

      {/* Staff General Notes & Booking Alarms Modal */}
      {role === 'receptionist' && (
        <StaffRemindersModal
          isOpen={isRemindersOpen}
          onClose={() => setIsRemindersOpen(false)}
          reminders={reminders}
          onAddReminder={handleAddReminder}
          onDeleteReminder={handleDeleteReminder}
          onEditReminder={handleEditReminder}
          currentUsername={currentUsername}
          activeOverdueAlerts={activeOverdueAlerts}
          onDismissOverdueAlert={handleDismissOverdueAlert}
          onResetDismissedOverdueAlerts={handleResetDismissedOverdueAlerts}
          dismissedOverdueIdsCount={dismissedOverdueIds.length}
          onReviewGuest={(roomNumber) => {
            try {
              localStorage.setItem("hotel_palms_registry_search", roomNumber);
            } catch {
              // ignore
            }
            setActiveTab('registry');
            setIsRemindersOpen(false);
          }}
        />
      )}

      {/* Emergency Active Buzzer Alarm overlay popup */}
      <AnimatePresence>
        {activeAlarmReminder && (
          <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
            {/* Blurry dark backdrop with pulsing alarm red tint */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-red-950/80 backdrop-blur-md"
            />

            <motion.div
              initial={{ scale: 0.9, y: 30, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 20, opacity: 0 }}
              className="relative bg-white dark:bg-[#11172a] border-4 border-red-500 rounded-3xl p-6 md:p-8 shadow-[0_20px_50px_rgba(239,68,68,0.5)] max-w-lg w-full text-right font-sans z-10"
              dir="rtl"
            >
              {/* Pulsing indicator */}
              <div className="flex items-center justify-center gap-2.5 mb-4">
                <span className="relative flex h-5 w-5">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                  <span className="relative inline-flex rounded-full h-5 w-5 bg-red-600"></span>
                </span>
                <h3 className="font-extrabold text-lg text-red-500 animate-pulse">منبّه حجز مسبق طارئ لطاقم العمل!</h3>
              </div>

              <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl mb-5 space-y-2">
                <span className="font-black text-sm text-slate-800 dark:text-red-300 block">
                  {activeAlarmReminder.title}
                </span>
                <p className="text-xs text-slate-700 dark:text-slate-200 font-extrabold leading-relaxed">
                  {activeAlarmReminder.content}
                </p>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 block pt-1.5 border-t border-red-500/10">
                  منشئ المنبه: {activeAlarmReminder.createdBy} • مجدول في: {activeAlarmReminder.alertAt ? new Date(activeAlarmReminder.alertAt).toLocaleTimeString('ar-DZ') : ''}
                </span>
              </div>

              {/* Acknowledge button */}
              <div className="flex justify-center">
                <button
                  onClick={() => {
                    setActiveAlarmReminder(null);
                  }}
                  className="px-6 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white font-black text-sm cursor-pointer shadow-[0_4px_15px_rgba(239,68,68,0.4)] active:scale-95 transition-all text-center w-full"
                >
                  ✓ تأكيد استلام التنبيه وتولية المهمة
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* DIRECT DARK MODE TOGGLE FOR MOBILE USERS AT TOP RIGHT - DELETED */}


      {/* Global High-Fidelity Alert Dialog or Toast System */}
      <AnimatePresence>
        {globalAlert && (
          <div className="fixed top-6 left-0 right-0 mx-auto z-[200] px-4 max-w-sm w-full pointer-events-none" dir="rtl">
            <motion.div
              drag
              dragMomentum={false}
              dragElastic={0.1}
              initial={{ y: -50, scale: 0.9, opacity: 0 }}
              animate={{ y: 0, scale: 1, opacity: 1 }}
              exit={{ y: -30, scale: 0.95, opacity: 0 }}
              className="pointer-events-auto glass-panel p-5 relative border-2 border-amber-500/85 bg-slate-950/98 text-center flex flex-col gap-3 shadow-[0_10px_30px_rgba(204,164,59,0.35)] rounded-2xl cursor-grab active:cursor-grabbing"
            >
              <div className="mx-auto w-12 h-12 rounded-xl flex items-center justify-center bg-amber-500/10 border border-[#cca43b]/40 shrink-0 animate-bounce">
                {globalAlert.type === 'success' ? (
                  <Check className="w-6 h-6 text-emerald-500" />
                ) : (
                  <Bell className="w-6 h-6 text-rose-500" />
                )}
              </div>
              
              <div>
                <h3 className="text-sm font-black text-white text-shiny-gold">تنبيه النظام (قابل للسحب ✥)</h3>
                <p className="text-slate-200 text-xs font-bold leading-relaxed mt-2" style={{ whiteSpace: 'pre-line' }}>
                  {globalAlert.message}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setGlobalAlert(null)}
                className="mt-2 w-full bg-gradient-to-r from-[#cca43b] to-[#dfb145] text-slate-950 py-2.5 px-4 rounded-xl font-black text-xs transition-all duration-300 transform active:scale-97 cursor-pointer hover:brightness-110"
              >
                حسناً، فهمت
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
