import { Guest, AppNote, Invoice, StaffReminder, HotelSettings, AppNotification, UserProfile, RoomStatusValue, FinanceTransaction, ServiceItem, ServiceFacilityUnit, ServiceOrder, RoomBooking } from "./types";

const DB_NAME = "hotel_palms_local_db";
const DB_VERSION = 5;

export const getLocalStorageItem = (key: string): string | null => {
  if (typeof window === 'undefined') return null;
  let newVal: string | null = null;
  try {
    newVal = localStorage.getItem(key);
    if (newVal !== null) return newVal;
  } catch (e) {
    console.warn(`[Local DB] localStorage.getItem failed for key: ${key}`, e);
  }
  
  let oldKey = '';
  if (key === "hotel_palms_page_configs") {
    oldKey = "ajad_page_configs";
  } else if (key === "hotel_palms_use_local_db_only") {
    oldKey = "adjad_use_local_db_only";
  } else if (key === "hotel_palms_collapsed_notifications") {
    oldKey = "ajad-collapsed-notifications";
  } else if (key.startsWith("hotel-palms-")) {
    oldKey = key.replace("hotel-palms-", "ajad-");
  } else if (key.startsWith("hotel_palms_")) {
    oldKey = key.replace("hotel_palms_", "adjad_");
  }
  
  if (oldKey) {
    try {
      const oldVal = localStorage.getItem(oldKey);
      if (oldVal !== null) {
        try {
          localStorage.setItem(key, oldVal);
        } catch (e) {
          // ignore
        }
        return oldVal;
      }
    } catch (e) {
      console.warn(`[Local DB] localStorage.getItem failed for oldKey: ${oldKey}`, e);
    }
  }
  return null;
};

/**
 * Initializes the IndexedDB database for Hotel Palms.
 * Creates explicit object stores for each distinct module.
 */
export const initIndexedDB = (): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      reject(new Error("IndexedDB is not supported on this device/browser."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;
      const stores = [
        "guests",
        "notes",
        "invoices",
        "room_statuses",
        "reminders",
        "hotel_settings",
        "notifications",
        "profiles",
        "finance_transactions",
        "service_items",
        "service_facilities",
        "service_orders",
        "showers",
        "shower_units",
        "bookings"
      ];

      stores.forEach(store => {
        if (!db.objectStoreNames.contains(store)) {
          db.createObjectStore(store);
        }
      });
    };

    request.onsuccess = (event) => {
      resolve((event.target as IDBOpenDBRequest).result);
    };

    request.onerror = (event) => {
      reject((event.target as IDBOpenDBRequest).error);
    };
  });
};

/**
 * Persistently locks device storage to guarantee browser doesn't purge data 
 * when the personal computer is low on disk space or during disk cleanups.
 * Highly requested feature for dedicated private workstation PCs.
 */
export const requestPersistentStorage = async (): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.persist) {
    try {
      const isPersisted = await navigator.storage.persist();
      console.log(`[Local DB] Storage persistence locked: ${isPersisted}`);
      return isPersisted;
    } catch (e) {
      console.error("[Local DB] Failed to request storage persistence:", e);
      return false;
    }
  }
  return false;
};

/**
 * Helper to write payload into IndexedDB asynchronously.
 */
export const saveToIndexedDB = <T>(storeName: string, key: string, data: T): Promise<void> => {
  return new Promise((resolve, reject) => {
    initIndexedDB().then(db => {
      try {
        if (!db.objectStoreNames.contains(storeName)) {
          console.warn(`[Local DB] Object store "${storeName}" not found in current IndexedDB schema. Backup skipped.`);
          resolve();
          return;
        }
        const transaction = db.transaction(storeName, "readwrite");
        const store = transaction.objectStore(storeName);
        const request = store.put(data, key);

        request.onsuccess = () => {
          resolve();
        };

        request.onerror = () => {
          reject(request.error);
        };
      } catch (e) {
        reject(e);
      }
    }).catch(reject);
  });
};

/**
 * Helper to fetch payload from IndexedDB asynchronously.
 */
export const loadFromIndexedDB = <T>(storeName: string, key: string, fallback: T): Promise<T> => {
  return new Promise((resolve) => {
    initIndexedDB().then(db => {
      try {
        if (!db.objectStoreNames.contains(storeName)) {
          resolve(fallback);
          return;
        }
        const transaction = db.transaction(storeName, "readonly");
        const store = transaction.objectStore(storeName);
        const request = store.get(key);

        request.onsuccess = () => {
          if (request.result !== undefined) {
            resolve(request.result as T);
          } else {
            resolve(fallback);
          }
        };

        request.onerror = () => {
          resolve(fallback);
        };
      } catch (e) {
        resolve(fallback);
      }
    }).catch(() => {
      resolve(fallback);
    });
  });
};

/**
 * Triggers dual local-syncing (saving to both localStorage for sync-latency 
 * and persistent IndexedDB to secure against cache wipes).
 */
export const persistLocalDatabase = async (
  key: string,
  storeName: string,
  data: any
) => {
  // 1. Save to fast-access localStorage
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (e) {
    console.warn(`[Local DB] LocalStorage full or blocked. Syncing continues via IndexedDB.`, e);
  }

  // 2. Core secure IndexedDB background backup
  try {
    await saveToIndexedDB(storeName, "all_records", data);
  } catch (e) {
    console.error(`[Local DB] Key "${storeName}" failed IndexedDB transactional save:`, e);
  }
};

/**
 * Emergency deep database loading. If localStorage keys are missing/wiped,
 * it pulls from IndexedDB and matches them back, preventing data loss.
 */
export const getOrRestoreCollection = async <T>(
  localKey: string,
  storeName: string,
  currentRAMValue: T,
  setRAMState: (val: T) => void
): Promise<T> => {
  // First, check if RAM value is already loaded
  if (Array.isArray(currentRAMValue) && currentRAMValue.length > 0) {
    return currentRAMValue;
  }
  if (!Array.isArray(currentRAMValue) && currentRAMValue && Object.keys(currentRAMValue).length > 0) {
    return currentRAMValue;
  }

  // Check LocalStorage
  const lsData = getLocalStorageItem(localKey);
  if (lsData) {
    try {
      const parsed = JSON.parse(lsData) as T;
      // Mirror to IndexedDB in case they are out of sync
      saveToIndexedDB(storeName, "all_records", parsed).catch(() => {});
      return parsed;
    } catch {
      // Wiped or corrupted localStorage, fall through to IndexedDB
    }
  }

  // Fallback and read from secure IndexedDB disk table
  const restored = await loadFromIndexedDB<T>(storeName, "all_records", currentRAMValue);
  
  if (restored) {
    // Check if we actually recovered missing data
    const isValuedArr = Array.isArray(restored) && restored.length > 0;
    const isValuedObj = !Array.isArray(restored) && restored && Object.keys(restored).length > 0;
    
    if (isValuedArr || isValuedObj) {
      console.log(`✨ [Local DB] Successfully recovered lost dataset for "${storeName}" from persistent computer database!`);
      // Restore back to LocalStorage to repair the cache
      localStorage.setItem(localKey, JSON.stringify(restored));
      setRAMState(restored);
    }
  }

  return restored;
};

/**
 * Whole Database JSON Export Schema
 */
export interface CompleteDatabaseBackup {
  exportDate: string;
  guests: Guest[];
  notes: AppNote[];
  bookings?: RoomBooking[];
  roomStatuses: Record<string, RoomStatusValue>;
  reminders: StaffReminder[];
  hotelSettings: HotelSettings | null;
  notifications: AppNotification[];
  profiles: UserProfile[];
  invoices: Invoice[];
  financeTransactions?: FinanceTransaction[];
  serviceItems?: ServiceItem[];
  serviceFacilities?: ServiceFacilityUnit[];
  serviceOrders?: ServiceOrder[];
  systemSecret: string;
  
  // Custom Visual Themes & Layout configurations
  theme?: string;
  colorTheme?: 'emerald' | 'royal' | 'constantine' | 'oran-blue';
  zelligeOpacity?: number;
  buttonSize?: number;
  buttonSpacing?: 'compact' | 'normal' | 'relaxed';
  buttonAlignment?: 'right' | 'left' | 'justified';
  
  // Security locks & operational PIN credentials
  receptionistPin?: string;
  manualUsers?: { username: string; password: string }[];
}

const safeParseJSON = <T>(val: string | null, fallback: T): T => {
  if (!val) return fallback;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
};

/**
 * Forms the full JSON backup object, downloadable directly.
 */
export const generateDatabaseBackupPayload = async (invoicesList: Invoice[] = []): Promise<CompleteDatabaseBackup> => {
  // Retrieve everything securely using compliant wrappers
  const guests = safeParseJSON(getLocalStorageItem("hotel-palms-guests"), []);
  const notes = safeParseJSON(getLocalStorageItem("hotel-palms-notes"), []);
  const bookings = safeParseJSON(getLocalStorageItem("hotel-palms-bookings"), []);
  const roomStatuses = safeParseJSON(getLocalStorageItem("hotel-palms-room-statuses"), {});
  const reminders = safeParseJSON(getLocalStorageItem("hotel-palms-staff-reminders"), []);
  const hotelSettings = safeParseJSON(getLocalStorageItem("hotel-palms-hotel-settings"), null);
  const notifications = safeParseJSON(getLocalStorageItem("hotel-palms-notifications"), []);
  const profiles = safeParseJSON(getLocalStorageItem("local_staff_profiles"), []);
  const localInvoices = safeParseJSON(getLocalStorageItem("hotel_palms_invoices"), []);
  const localTransactions = safeParseJSON(getLocalStorageItem("hotel_palms_finance_transactions"), []);
  const localServiceItems = safeParseJSON(getLocalStorageItem("hotel_palms_service_items"), []);
  const localServiceFacilities = safeParseJSON(getLocalStorageItem("hotel_palms_service_facilities"), []);
  const localServiceOrders = safeParseJSON(getLocalStorageItem("hotel_palms_service_orders"), []);

  // Visual layout & theme configurations
  const theme = localStorage.getItem("theme") || "light";
  const colorTheme = localStorage.getItem("colorTheme") as any || "emerald";
  const zelligeOpacity = Number(localStorage.getItem("zelligeOpacity") || "40");
  const buttonSize = Number(localStorage.getItem("buttonSize") || "1.0");
  const buttonSpacing = localStorage.getItem("buttonSpacing") as any || "normal";
  const buttonAlignment = localStorage.getItem("buttonAlignment") as any || "right";

  // System credentials
  const receptionistPin = localStorage.getItem("receptionistPin") || "1234";
  const manualUsers = safeParseJSON(localStorage.getItem("manualUsers"), []);
  
  // Double-check with IndexedDB
  const idxGuests = await loadFromIndexedDB<Guest[]>("guests", "all_records", []);
  const idxNotes = await loadFromIndexedDB<AppNote[]>("notes", "all_records", []);
  const idxBookings = await loadFromIndexedDB<RoomBooking[]>("bookings", "all_records", []);
  const idxRoomStatuses = await loadFromIndexedDB<Record<string, RoomStatusValue>>("room_statuses", "all_records", {});
  const idxReminders = await loadFromIndexedDB<StaffReminder[]>("reminders", "all_records", []);
  const idxSettings = await loadFromIndexedDB<HotelSettings | null>("hotel_settings", "all_records", null);
  const idxNotifs = await loadFromIndexedDB<AppNotification[]>("notifications", "all_records", []);
  const idxProfiles = await loadFromIndexedDB<UserProfile[]>("profiles", "all_records", []);
  const idxInvoices = await loadFromIndexedDB<Invoice[]>("invoices", "all_records", []);
  const idxTransactions = await loadFromIndexedDB<FinanceTransaction[]>("finance_transactions", "all_records", []);
  const idxServiceItems = await loadFromIndexedDB<ServiceItem[]>("service_items", "all_records", []);
  const idxServiceFacilities = await loadFromIndexedDB<ServiceFacilityUnit[]>("service_facilities", "all_records", []);
  const idxServiceOrders = await loadFromIndexedDB<ServiceOrder[]>("service_orders", "all_records", []);

  return {
    exportDate: new Date().toISOString(),
    guests: guests.length > 0 ? guests : idxGuests,
    notes: notes.length > 0 ? notes : idxNotes,
    bookings: bookings.length > 0 ? bookings : idxBookings,
    roomStatuses: Object.keys(roomStatuses).length > 0 ? roomStatuses : idxRoomStatuses,
    reminders: reminders.length > 0 ? reminders : idxReminders,
    hotelSettings: hotelSettings || idxSettings,
    notifications: notifications.length > 0 ? notifications : idxNotifs,
    profiles: profiles.length > 0 ? profiles : idxProfiles,
    invoices: invoicesList.length > 0 ? invoicesList : (localInvoices.length > 0 ? localInvoices : idxInvoices),
    financeTransactions: localTransactions.length > 0 ? localTransactions : idxTransactions,
    serviceItems: localServiceItems.length > 0 ? localServiceItems : idxServiceItems,
    serviceFacilities: localServiceFacilities.length > 0 ? localServiceFacilities : idxServiceFacilities,
    serviceOrders: localServiceOrders.length > 0 ? localServiceOrders : idxServiceOrders,
    systemSecret: "hotel_premium_secure_9922_5",
    
    // Custom visual options packed
    theme,
    colorTheme,
    zelligeOpacity,
    buttonSize,
    buttonSpacing,
    buttonAlignment,
    
    // Credentials
    receptionistPin,
    manualUsers
  };
};


