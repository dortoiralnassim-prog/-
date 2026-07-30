import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { doc, onSnapshot, runTransaction, collection } from 'firebase/firestore';
import { signInAnonymously } from 'firebase/auth';
import { db, auth, isPlaceholderConfig } from '../firebase';
import { HotelSettings, RoomStatusValue, RoomBooking, RoomStatus } from '../types';
import { generateId, loadHotelSettings, loadRoomStatuses, loadBookings, saveBookings, getLocalDateString, addDaysToDateString } from '../utils';
import { getHotelRooms, STATUS_CONFIGS } from './GuestForm';
import { BrandLogo } from './BrandLogo';
import InlineCalendarDatePicker from './InlineCalendarDatePicker';
import { CheckCircle2, Bed, Users, Phone, User as UserIcon, CalendarDays, StickyNote, ChevronLeft, Loader2, AlertTriangle } from 'lucide-react';

const PHONE_REGEX = /^[0-9+ ]{8,20}$/;

export default function PublicBookingPage() {
  const [hotelSettings, setHotelSettings] = useState<HotelSettings>(() => loadHotelSettings());
  const [roomStatuses, setRoomStatuses] = useState<Record<string, RoomStatusValue>>(() => loadRoomStatuses());

  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [guestName, setGuestName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [numberOfGuests, setNumberOfGuests] = useState(1);
  const [checkInDate, setCheckInDate] = useState(() => getLocalDateString());
  const [checkOutDate, setCheckOutDate] = useState(() => addDaysToDateString(getLocalDateString(), 1));
  const [openDatePicker, setOpenDatePicker] = useState<'in' | 'out' | null>(null);
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<RoomBooking | null>(null);

  // Anonymous sign-in solely to satisfy read rules on settings/hotel_info; the booking
  // flow itself still works locally (offline/placeholder-config mode) if this fails.
  useEffect(() => {
    if (!isPlaceholderConfig) {
      signInAnonymously(auth).catch(() => {});
    }
  }, []);

  useEffect(() => {
    if (isPlaceholderConfig) return;
    const unsubSettings = onSnapshot(doc(db, 'settings', 'hotel_info'), (snap) => {
      if (snap.exists()) setHotelSettings(snap.data() as HotelSettings);
    }, () => {});
    const unsubRooms = onSnapshot(collection(db, 'rooms'), (snapshot) => {
      const records: Record<string, RoomStatusValue> = {};
      snapshot.forEach((docSnap) => {
        const room = docSnap.data() as RoomStatus;
        records[room.roomId] = room.status;
      });
      setRoomStatuses(records);
    }, () => {});
    return () => {
      unsubSettings();
      unsubRooms();
    };
  }, []);

  // In local-only mode, reflect changes made by the staff app running in another tab.
  useEffect(() => {
    const handleStorage = () => {
      setHotelSettings(loadHotelSettings());
      setRoomStatuses(loadRoomStatuses());
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const availableRooms = useMemo(() => {
    return getHotelRooms(hotelSettings).filter(r => {
      const status = roomStatuses[r.id];
      return !status || status === 'available';
    });
  }, [hotelSettings, roomStatuses]);

  const validationError = (): string | null => {
    if (!selectedRoomId) return 'الرجاء اختيار غرفة أولاً.';
    if (guestName.trim().length < 2) return 'الرجاء إدخال الاسم الكامل.';
    if (!PHONE_REGEX.test(phoneNumber.trim())) return 'الرجاء إدخال رقم هاتف صحيح.';
    if (numberOfGuests < 1 || numberOfGuests > 20) return 'عدد الأشخاص غير صحيح.';
    if (!checkInDate || !checkOutDate) return 'الرجاء تحديد تاريخي الدخول والخروج.';
    if (checkOutDate <= checkInDate) return 'يجب أن يكون تاريخ الخروج بعد تاريخ الدخول.';
    return null;
  };

  const handleSubmit = async () => {
    const validation = validationError();
    if (validation) {
      setErrorMessage(validation);
      return;
    }
    setErrorMessage(null);
    setIsSubmitting(true);

    const roomId = selectedRoomId as string;
    const booking: RoomBooking = {
      id: generateId(),
      roomNumber: roomId,
      guestName: guestName.trim(),
      phoneNumber: phoneNumber.trim(),
      numberOfGuests,
      checkInDate,
      checkOutDate,
      notes: notes.trim() || undefined,
      status: 'confirmed',
      createdAt: Date.now(),
      source: 'public_website',
    };

    const saveLocally = () => {
      const freshStatuses = loadRoomStatuses();
      if (freshStatuses[roomId] && freshStatuses[roomId] !== 'available') {
        setRoomStatuses(freshStatuses);
        throw new Error('ROOM_TAKEN');
      }
      const nextStatuses = { ...freshStatuses, [roomId]: 'reserved' as RoomStatusValue };
      localStorage.setItem('hotel-palms-room-statuses', JSON.stringify(nextStatuses));
      setRoomStatuses(nextStatuses);
      saveBookings([booking, ...loadBookings()]);
    };

    try {
      if (isPlaceholderConfig) {
        saveLocally();
      } else {
        await runTransaction(db, async (tx) => {
          const roomRef = doc(db, 'rooms', roomId);
          const roomSnap = await tx.get(roomRef);
          const currentStatus = roomSnap.exists() ? (roomSnap.data() as RoomStatus).status : 'available';
          if (currentStatus !== 'available') {
            throw new Error('ROOM_TAKEN');
          }
          tx.set(doc(db, 'bookings', booking.id), booking);
          tx.set(roomRef, { roomId, status: 'reserved', lastUpdated: Date.now() });
        });
        saveBookings([booking, ...loadBookings()]);
      }
      setConfirmedBooking(booking);
    } catch (error: any) {
      if (error instanceof Error && error.message === 'ROOM_TAKEN') {
        setErrorMessage('عذراً، تم حجز هذه الغرفة للتو من قبل زائر آخر. الرجاء اختيار غرفة أخرى.');
        setSelectedRoomId(null);
      } else {
        // Connectivity failure against a real Firebase project: fall back to the local queue,
        // consistent with how the rest of this app treats offline writes.
        try {
          saveLocally();
          setConfirmedBooking(booking);
        } catch (fallbackError) {
          setErrorMessage('تعذر إتمام الحجز حالياً. الرجاء المحاولة مرة أخرى.');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const hotelNameAr = hotelSettings.hotelNameAr || 'دار الضيافة';
  const hotelPhone = hotelSettings.hotelPhone;

  if (confirmedBooking) {
    return (
      <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl shadow-xl border border-emerald-200 dark:border-emerald-900/50 p-8 text-center"
        >
          <CheckCircle2 className="w-16 h-16 text-emerald-500 mx-auto mb-4" />
          <h1 className="text-xl font-black text-slate-900 dark:text-white mb-2">تم تأكيد حجزكم بنجاح</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">سيتواصل معكم فريق الاستقبال عند الحاجة لتأكيد أي تفاصيل إضافية.</p>
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 text-right space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-slate-500">الغرفة</span><span className="font-bold">{confirmedBooking.roomNumber}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">تاريخ الدخول</span><span className="font-bold">{confirmedBooking.checkInDate}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">تاريخ الخروج</span><span className="font-bold">{confirmedBooking.checkOutDate}</span></div>
            <div className="flex justify-between"><span className="text-slate-500">عدد الأشخاص</span><span className="font-bold">{confirmedBooking.numberOfGuests}</span></div>
          </div>
          {hotelPhone && (
            <p className="text-xs text-slate-400 mt-4">للاستفسار: <span dir="ltr">{hotelPhone}</span></p>
          )}
          <a href="/" className="inline-block mt-6 text-xs font-bold text-emerald-700 dark:text-emerald-400 hover:underline">العودة إلى الصفحة الرئيسية</a>
        </motion.div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-4 sm:px-8">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <BrandLogo hotelNameAr={hotelNameAr} hotelNameEn={hotelSettings.hotelNameEn} />
          <a href="/" className="text-[11px] font-bold text-slate-400 hover:text-emerald-600 flex items-center gap-1">
            نظام الموظفين
            <ChevronLeft className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 py-8 sm:px-8">
        <div className="mb-8 text-center">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-900 dark:text-white mb-2">احجز غرفتك إلكترونياً</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{hotelSettings.hotelSubtitle || 'حجز فوري لغرف دار الضيافة قرب المرقد'}</p>
        </div>

        {errorMessage && (
          <div className="mb-6 flex items-center gap-2 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 text-rose-700 dark:text-rose-300 text-sm font-bold rounded-xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        <section className="mb-8">
          <h2 className="text-sm font-black text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
            <Bed className="w-4 h-4" /> اختر غرفة متاحة ({availableRooms.length})
          </h2>
          {availableRooms.length === 0 ? (
            <div className="text-sm text-slate-400 bg-white dark:bg-slate-900 rounded-2xl p-6 text-center border border-slate-200 dark:border-slate-800">
              لا توجد غرف متاحة حالياً، الرجاء المحاولة لاحقاً.
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {availableRooms.map(room => {
                const isSelected = selectedRoomId === room.id;
                const cfg = STATUS_CONFIGS.available;
                return (
                  <button
                    type="button"
                    key={room.id}
                    onClick={() => setSelectedRoomId(room.id)}
                    className={`text-right rounded-2xl border-2 p-3 transition-all ${isSelected ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 shadow-md' : `${cfg.border} ${cfg.bg} hover:border-emerald-400`}`}
                  >
                    <div className="text-lg font-black text-slate-900 dark:text-white">{room.id}</div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400">{room.floorName}</div>
                    <div className="text-[10px] font-bold text-emerald-700 dark:text-emerald-400 mt-1">{room.type}</div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-8 space-y-5">
          <h2 className="text-sm font-black text-slate-700 dark:text-slate-300">بياناتكم</h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <label className="block">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mb-1"><UserIcon className="w-3.5 h-3.5" /> الاسم الكامل</span>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="مثال: أحمد بن علي"
              />
            </label>
            <label className="block">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mb-1"><Phone className="w-3.5 h-3.5" /> رقم الهاتف</span>
              <input
                type="tel"
                dir="ltr"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                placeholder="0550000000"
              />
            </label>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <label className="block">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mb-1"><Users className="w-3.5 h-3.5" /> عدد الأشخاص</span>
              <input
                type="number"
                min={1}
                max={20}
                value={numberOfGuests}
                onChange={(e) => setNumberOfGuests(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </label>

            <div className="block relative">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mb-1"><CalendarDays className="w-3.5 h-3.5" /> تاريخ الدخول</span>
              <button type="button" onClick={() => setOpenDatePicker(openDatePicker === 'in' ? null : 'in')} className="w-full text-right rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm">
                {checkInDate}
              </button>
              <AnimatePresence>
                {openDatePicker === 'in' && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute z-20 mt-2">
                    <InlineCalendarDatePicker
                      value={checkInDate}
                      onChange={(val) => { setCheckInDate(val); setOpenDatePicker(null); }}
                      onCancel={() => setOpenDatePicker(null)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            <div className="block relative">
              <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mb-1"><CalendarDays className="w-3.5 h-3.5" /> تاريخ الخروج</span>
              <button type="button" onClick={() => setOpenDatePicker(openDatePicker === 'out' ? null : 'out')} className="w-full text-right rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm">
                {checkOutDate}
              </button>
              <AnimatePresence>
                {openDatePicker === 'out' && (
                  <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute z-20 mt-2">
                    <InlineCalendarDatePicker
                      value={checkOutDate}
                      onChange={(val) => { setCheckOutDate(val); setOpenDatePicker(null); }}
                      onCancel={() => setOpenDatePicker(null)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-bold text-slate-500 flex items-center gap-1.5 mb-1"><StickyNote className="w-3.5 h-3.5" /> ملاحظات (اختياري)</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </label>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="w-full flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-black rounded-xl py-3.5 text-sm transition-colors"
          >
            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            تأكيد الحجز الآن
          </button>
        </section>
      </main>
    </div>
  );
}
