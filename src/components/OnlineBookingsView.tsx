import React from 'react';
import { RoomBooking } from '../types';
import { Phone, Users, CalendarDays, UserPlus, XCircle, Globe } from 'lucide-react';

interface OnlineBookingsViewProps {
  bookings: RoomBooking[];
  onConvert: (booking: RoomBooking) => void;
  onCancel: (bookingId: string, roomNumber: string) => void;
}

const STATUS_LABELS: Record<RoomBooking['status'], { label: string; className: string }> = {
  confirmed: { label: 'بانتظار تسجيل الوصول', className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300' },
  checked_in: { label: 'تم تسجيل الوصول', className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300' },
  cancelled: { label: 'ملغى', className: 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400' },
};

export default function OnlineBookingsView({ bookings, onConvert, onCancel }: OnlineBookingsViewProps) {
  const sorted = [...bookings].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div dir="rtl" className="p-4 sm:p-6">
      <h2 className="text-lg font-black text-slate-800 dark:text-slate-100 flex items-center gap-2 mb-4">
        <Globe className="w-5 h-5 text-emerald-600" />
        الحجوزات الإلكترونية ({sorted.length})
      </h2>

      {sorted.length === 0 ? (
        <div className="text-sm text-slate-400 bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-slate-200 dark:border-slate-800">
          لا توجد حجوزات إلكترونية حتى الآن.
        </div>
      ) : (
        <div className="grid gap-3">
          {sorted.map(booking => {
            const statusMeta = STATUS_LABELS[booking.status];
            return (
              <div key={booking.id} className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                <div className="flex-1 grid grid-cols-2 sm:grid-cols-5 gap-2 sm:gap-4 text-sm">
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold">الغرفة</div>
                    <div className="font-black text-slate-800 dark:text-slate-100">{booking.roomNumber}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold">الاسم</div>
                    <div className="font-bold text-slate-700 dark:text-slate-200">{booking.guestName}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold flex items-center gap-1"><Phone className="w-3 h-3" /> الهاتف</div>
                    <a href={`tel:${booking.phoneNumber}`} dir="ltr" className="font-bold text-emerald-700 dark:text-emerald-400 hover:underline">{booking.phoneNumber}</a>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold flex items-center gap-1"><Users className="w-3 h-3" /> الأشخاص</div>
                    <div className="font-bold text-slate-700 dark:text-slate-200">{booking.numberOfGuests}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-400 font-bold flex items-center gap-1"><CalendarDays className="w-3 h-3" /> التواريخ</div>
                    <div className="font-bold text-slate-700 dark:text-slate-200 text-xs">{booking.checkInDate} → {booking.checkOutDate}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className={`text-[10px] font-black px-2 py-1 rounded-lg ${statusMeta.className}`}>{statusMeta.label}</span>
                  {booking.status === 'confirmed' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onConvert(booking)}
                        className="flex items-center gap-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3 py-2 rounded-xl"
                      >
                        <UserPlus className="w-3.5 h-3.5" /> تحويل إلى نزيل
                      </button>
                      <button
                        type="button"
                        onClick={() => onCancel(booking.id, booking.roomNumber)}
                        className="flex items-center gap-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 text-xs font-bold px-3 py-2 rounded-xl"
                      >
                        <XCircle className="w-3.5 h-3.5" /> إلغاء الحجز
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
