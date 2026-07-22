import React, { useState, useMemo, useEffect } from 'react';
import { StaffReminder } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { X, Bell, Trash2, Clock, Sparkles, Plus, Calendar, AlertCircle, Pencil, Check, AlertTriangle, Phone, Minimize2, EyeOff } from 'lucide-react';

interface SplitDateTimePickerProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
}

function SplitDateTimePicker({ label, value, onChange }: SplitDateTimePickerProps) {
  const parsed = useMemo(() => {
    if (!value) return { day: '', month: '', year: '', hour: '', minute: '' };
    const parts = value.split('T');
    if (parts.length === 2) {
      const dateParts = parts[0].split('-');
      const timeParts = parts[1].split(':');
      if (dateParts.length === 3 && timeParts.length >= 2) {
        return {
          year: dateParts[0],
          month: dateParts[1],
          day: dateParts[2],
          hour: timeParts[0],
          minute: timeParts[1]
        };
      }
    }
    return { day: '', month: '', year: '', hour: '', minute: '' };
  }, [value]);

  const [localDay, setLocalDay] = useState(parsed.day || '');
  const [localMonth, setLocalMonth] = useState(parsed.month || '');
  const [localYear, setLocalYear] = useState(parsed.year || '');
  const [localHour, setLocalHour] = useState(parsed.hour || '');
  const [localMinute, setLocalMinute] = useState(parsed.minute || '');

  useEffect(() => {
    if (!value) {
      setLocalDay('');
      setLocalMonth('');
      setLocalYear('');
      setLocalHour('');
      setLocalMinute('');
      return;
    }
    const parts = value.split('T');
    if (parts.length === 2) {
      const dateParts = parts[0].split('-');
      const timeParts = parts[1].split(':');
      if (dateParts.length === 3 && timeParts.length >= 2) {
        setLocalDay(dateParts[2] || '');
        setLocalMonth(dateParts[1] || '');
        setLocalYear(dateParts[0] || '');
        setLocalHour(timeParts[0] || '');
        setLocalMinute(timeParts[1] || '');
      }
    }
  }, [value]);

  const days = useMemo(() => Array.from({ length: 31 }, (_, i) => String(i + 1).padStart(2, '0')), []);
  const months = useMemo(() => [
    { value: '01', label: '01 - جانفي' },
    { value: '02', label: '02 - فيفري' },
    { value: '03', label: '03 - مارس' },
    { value: '04', label: '04 - أفريل' },
    { value: '05', label: '05 - ماي' },
    { value: '06', label: '06 - جوان' },
    { value: '07', label: '07 - جويلية' },
    { value: '08', label: '08 - أوت' },
    { value: '09', label: '09 - سبتمبر' },
    { value: '10', label: '10 - أكتوبر' },
    { value: '11', label: '11 - نوفمبر' },
    { value: '12', label: '12 - ديسمبر' }
  ], []);

  const years = useMemo(() => {
    const currentYear = new Date().getFullYear();
    return Array.from({ length: 10 }, (_, i) => String(currentYear + i));
  }, []);

  const hours = useMemo(() => Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0')), []);
  const minutes = useMemo(() => Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0')), []);

  const handlePartChange = (part: 'day' | 'month' | 'year' | 'hour' | 'minute', partVal: string) => {
    let d = localDay;
    let m = localMonth;
    let y = localYear;
    let h = localHour;
    let min = localMinute;

    if (part === 'day') { d = partVal; setLocalDay(partVal); }
    else if (part === 'month') { m = partVal; setLocalMonth(partVal); }
    else if (part === 'year') { y = partVal; setLocalYear(partVal); }
    else if (part === 'hour') { h = partVal; setLocalHour(partVal); }
    else if (part === 'minute') { min = partVal; setLocalMinute(partVal); }

    if (d && m && y) {
      const paddedDay = d.padStart(2, '0');
      const paddedMonth = m.padStart(2, '0');
      const paddedHour = (h || '00').padStart(2, '0');
      const paddedMinute = (min || '00').padStart(2, '0');
      onChange(`${y}-${paddedMonth}-${paddedDay}T${paddedHour}:${paddedMinute}`);
    } else {
      onChange('');
    }
  };

  return (
    <div className="space-y-1.5 font-sans col-span-1 md:col-span-2">
      <label className="text-[10px] font-black text-slate-400 block flex items-center gap-1 select-none">
        <Clock className="w-3.5 h-3.5 text-[#cca43b]" />
        {label}
      </label>
      <div className="grid grid-cols-5 gap-1.5" dir="rtl">
        {/* اليوم */}
        <div className="relative">
          <select
            value={localDay}
            onChange={(e) => handlePartChange('day', e.target.value)}
            className="w-full pl-6 pr-2.5 py-2.5 border-2 border-slate-300 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-amber-500/10 focus:border-[#cca43b] outline-none transition-all bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px] font-bold appearance-none cursor-pointer"
          >
            <option value="">اليوم</option>
            {days.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-[8px]">▼</div>
        </div>

        {/* الشهر */}
        <div className="relative">
          <select
            value={localMonth}
            onChange={(e) => handlePartChange('month', e.target.value)}
            className="w-full pl-6 pr-1.5 py-2.5 border-2 border-slate-300 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-amber-500/10 focus:border-[#cca43b] outline-none transition-all bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[10px] font-bold appearance-none cursor-pointer"
          >
            <option value="">الشهر</option>
            {months.map(m => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <div className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-slate-500 text-[8px]">▼</div>
        </div>

        {/* السنة */}
        <div className="relative">
          <select
            value={localYear}
            onChange={(e) => handlePartChange('year', e.target.value)}
            className="w-full pl-6 pr-2.5 py-2.5 border-2 border-slate-300 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-amber-500/10 focus:border-[#cca43b] outline-none transition-all bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px] font-bold appearance-none cursor-pointer"
          >
            <option value="">السنة</option>
            {years.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
          <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-[8px]">▼</div>
        </div>

        {/* الساعة */}
        <div className="relative">
          <select
            value={localHour}
            onChange={(e) => handlePartChange('hour', e.target.value)}
            className="w-full pl-6 pr-2.5 py-2.5 border-2 border-slate-300 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-amber-500/10 focus:border-[#cca43b] outline-none transition-all bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px] font-bold appearance-none cursor-pointer"
          >
            <option value="">ساعة</option>
            {hours.map(h => (
              <option key={h} value={h}>{h}</option>
            ))}
          </select>
          <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-[8px]">▼</div>
        </div>

        {/* الدقيقة */}
        <div className="relative">
          <select
            value={localMinute}
            onChange={(e) => handlePartChange('minute', e.target.value)}
            className="w-full pl-6 pr-2.5 py-2.5 border-2 border-slate-300 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-amber-500/10 focus:border-[#cca43b] outline-none transition-all bg-white dark:bg-slate-950 text-slate-900 dark:text-white text-[11px] font-bold appearance-none cursor-pointer"
          >
            <option value="">دقيقة</option>
            {minutes.map(m => (
              <option key={m} value={m}>{m}</option>
            ))}
          </select>
          <div className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-slate-500 text-[8px]">▼</div>
        </div>
      </div>
    </div>
  );
}

interface StaffRemindersModalProps {
  isOpen: boolean;
  onClose: () => void;
  reminders: StaffReminder[];
  onAddReminder: (title: string, content: string, alertAt?: string) => void;
  onDeleteReminder: (id: string) => void;
  onEditReminder?: (id: string, title: string, content: string, alertAt?: string) => void;
  currentUsername: string;
  activeOverdueAlerts?: any[];
  onDismissOverdueAlert?: (id: string) => void;
  onReviewGuest?: (roomNumber: string) => void;
  onResetDismissedOverdueAlerts?: () => void;
  dismissedOverdueIdsCount?: number;
}

export default function StaffRemindersModal({
  isOpen,
  onClose,
  reminders,
  onAddReminder,
  onDeleteReminder,
  onEditReminder,
  currentUsername,
  activeOverdueAlerts = [],
  onDismissOverdueAlert,
  onReviewGuest,
  onResetDismissedOverdueAlerts,
  dismissedOverdueIdsCount = 0
}: StaffRemindersModalProps) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [alertAt, setAlertAt] = useState('');
  const [isMinimized, setIsMinimized] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState<'reminders' | 'overdue'>('reminders');
  const [formError, setFormError] = useState<string | null>(null);
  const [editFormError, setEditFormError] = useState<string | null>(null);

  // Helper to format delay time
  const formatDelayTime = (minutes: number) => {
    if (minutes < 60) return `${minutes} دقيقة`;
    const hours = Math.floor(minutes / 60);
    const remainingMinutes = minutes % 60;
    if (hours < 24) {
      return `${hours} ساعة ${remainingMinutes > 0 ? `و ${remainingMinutes} د` : ''}`;
    }
    const days = Math.floor(hours / 24);
    const remainingHours = hours % 24;
    return `${days} يوم ${remainingHours > 0 ? `و ${remainingHours} س` : ''}`;
  };

  // Editing state
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editAlertAt, setEditAlertAt] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Detect desktop screen width for touch gesture safety
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsDesktop(window.innerWidth >= 768);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Clear errors when values change to future datetimes
  useEffect(() => {
    if (alertAt) {
      const alertTime = new Date(alertAt).getTime();
      if (alertTime > Date.now()) {
        setFormError(null);
      }
    } else {
      setFormError(null);
    }
  }, [alertAt]);

  useEffect(() => {
    if (editAlertAt) {
      const alertTime = new Date(editAlertAt).getTime();
      if (alertTime > Date.now()) {
        setEditFormError(null);
      }
    } else {
      setEditFormError(null);
    }
  }, [editAlertAt]);

  // Validate form and submit
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;

    if (alertAt) {
      const alertTime = new Date(alertAt).getTime();
      const now = Date.now();
      if (alertTime <= now) {
        setFormError('تنبيه هام: يجب أن يكون وقت وتاريخ التنبيه المجدول في المستقبل، وليس في الماضي أو الوقت الحالي!');
        return;
      }
    }

    setFormError(null);
    onAddReminder(
      title.trim() || 'مذكرة مهمة',
      content.trim(),
      alertAt || undefined
    );

    // Reset Form
    setTitle('');
    setContent('');
    setAlertAt('');
  };

  const handleSaveEdit = (id: string) => {
    if (!editContent.trim()) return;

    if (editAlertAt) {
      const alertTime = new Date(editAlertAt).getTime();
      const now = Date.now();
      if (alertTime <= now) {
        setEditFormError('تنبيه هام: يجب أن يكون وقت وتاريخ التنبيه المجدول في المستقبل، وليس في الماضي أو الوقت الحالي!');
        return;
      }
    }

    setEditFormError(null);
    if (onEditReminder) {
      onEditReminder(
        id,
        editTitle.trim() || 'مذكرة مهمة',
        editContent.trim(),
        editAlertAt || undefined
      );
    }
    setEditingReminderId(null);
  };

  // Sort reminders chronologically relative to creation time
  const sortedReminders = useMemo(() => {
    return [...reminders].sort((a, b) => b.timestamp - a.timestamp);
  }, [reminders]);

  if (!isOpen) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 md:right-auto z-[120] md:w-[650px] max-w-full select-none" style={{ direction: 'rtl' }}>
      {/* Content wrapper panel */}
      <motion.div
        drag={isDesktop}
        dragMomentum={false}
        initial={{ opacity: 0, scale: 0.9, y: 50 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 50 }}
        transition={{ duration: 0.25, type: 'spring', damping: 25 }}
        className="relative bg-white/80 dark:bg-[#0c101d]/80 backdrop-blur-lg border-2 border-[#cca43b] rounded-3xl shadow-2xl w-full flex flex-col font-sans text-right overflow-hidden select-none"
        dir="rtl"
      >
        {/* Header decoration bar */}
        <div className="h-1.5 w-full bg-gradient-to-r from-amber-500 via-[#cca43b] to-indigo-600"></div>

        {/* Modal Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center bg-slate-50 dark:bg-[#111624] cursor-grab active:cursor-grabbing select-none">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#cca43b]/10 border border-[#cca43b]/40 flex items-center justify-center text-amber-500">
              <Bell className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <h3 className="font-extrabold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-2">
                دفتر المذكرات ومنبهات الحجوزات
                <span className="text-[9px] px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">منبهات الرزنامة الذكية</span>
              </h3>
              <p className="text-[10px] text-slate-400">اسحب النافذة بحرية أو انقر لتصغيرها</p>
            </div>
          </div>
          <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setIsMinimized(!isMinimized)}
              className="px-2 py-1 text-[10px] font-black rounded-lg bg-indigo-500/10 text-indigo-500 dark:text-indigo-400 border border-indigo-550/20 hover:bg-indigo-500/20 cursor-pointer transition-all"
              title={isMinimized ? "تكبير" : "تصغير"}
            >
              {isMinimized ? "إظهار النافذة" : "طي النافذة"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Layout body */}
        {!isMinimized && (
          <>
            {/* Navigation Tabs */}
            <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#111624]">
              <button
                type="button"
                onClick={() => setActiveModalTab('reminders')}
                className={`flex-1 py-3 text-xs font-black transition-all border-b-2 text-center flex items-center justify-center gap-2 cursor-pointer ${
                  activeModalTab === 'reminders'
                    ? 'border-[#cca43b] text-[#cca43b] bg-white dark:bg-[#0c101d]'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-white bg-transparent'
                }`}
              >
                <Bell className="w-4 h-4 shrink-0 text-amber-500" />
                المذكرات والمنبهات الجارية ({reminders.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveModalTab('overdue')}
                className={`flex-1 py-3 text-xs font-black transition-all border-b-2 text-center flex items-center justify-center gap-2 cursor-pointer ${
                  activeModalTab === 'overdue'
                    ? 'border-[#cca43b] text-[#cca43b] bg-white dark:bg-[#0c101d]'
                    : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-white bg-transparent'
                }`}
              >
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" />
                تنبيهات نهاية فترة الإقامة
                {activeOverdueAlerts.length > 0 && (
                  <span className="bg-rose-500 text-white font-black text-[9px] px-1.5 py-0.5 rounded-full animate-pulse shrink-0">
                    {activeOverdueAlerts.length}
                  </span>
                )}
              </button>
            </div>

            <div className="bg-amber-500/5 dark:bg-amber-500/10 p-2 text-center text-[10px] font-extrabold text-[#0b3c5d] dark:text-[#cca43b] border-b border-[#cca43b]/10 flex items-center justify-center gap-1.5 select-none">
              <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              <span>
                {activeModalTab === 'reminders' 
                  ? 'يمكنك كتابة ملاحظات حجوزاتك، تفعيل المُنبهات، وتحريك النافذة لأي ركن على الشاشة لتسهيل العمل دون غلق الصفحات.'
                  : 'تنبيهات تلقائية ذكية للغرف التي انتهى توقيتها المدفوع ويجب الخروج أو تمديد الإقامة فوراً.'}
              </span>
            </div>

            <div className="p-5 overflow-y-auto max-h-[50vh] space-y-6">
              {activeModalTab === 'reminders' ? (
                <>
                  {/* A. Create Note & Triggerable Alarm Form */}
                  {!editingReminderId && (
                    <form onSubmit={handleSubmit} className="bg-slate-50 dark:bg-[#111727]/40 p-4.5 rounded-2xl border border-slate-200/60 dark:border-slate-800 space-y-4">
                      <h4 className="font-extrabold text-xs text-[#cca43b] flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                        إضافة تذكير أو منبه حجز مسبق جديد
                      </h4>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {/* Title Input */}
                        <div className="space-y-1.5 md:col-span-1">
                          <label className="text-[10px] font-black text-slate-400 block pb-[3px]">عنوان التذكير السريع:</label>
                          <input
                            type="text"
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                            placeholder="مثال: حجز مؤكد للغرفة 14 غداً"
                            className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-xs outline-none focus:border-[#cca43b] text-slate-700 dark:text-slate-100 placeholder-slate-400/70"
                          />
                        </div>

                        {/* Alarm Clock Split Picker */}
                        <SplitDateTimePicker
                          label="تفعيل المنبه لوقت محدد (اختياري):"
                          value={alertAt}
                          onChange={(val) => setAlertAt(val)}
                        />
                      </div>

                      {/* Note Text area */}
                      <div className="space-y-1.5">
                        <label className="text-[10px] font-black text-slate-400 block">تفاصيل التذكير أو التعليمات:</label>
                        <textarea
                          value={content}
                          onChange={(e) => setContent(e.target.value)}
                          placeholder="اكتب التنبيه أو ملاحظات الحجز والتعليمات للوردية..."
                          rows={2}
                          className="w-full px-3 py-2 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-semibold text-xs outline-none focus:border-[#cca43b] text-slate-700 dark:text-slate-100 leading-relaxed"
                          required
                        />
                      </div>

                      {/* Submit Action */}
                      {formError && (
                        <div className="p-3 bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold flex items-center gap-2 select-none animate-in fade-in slide-in-from-top-1 duration-200">
                          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                          <span>{formError}</span>
                        </div>
                      )}

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          className="px-5 py-2.5 rounded-xl bg-[#cca43b] hover:bg-amber-600 text-slate-950 font-black text-xs cursor-pointer flex items-center gap-1.5 shadow-md active:scale-97 transition-all"
                        >
                          <Plus className="w-4 h-4 text-slate-950" />
                          أضف الملاحظة لدفتر العمل
                        </button>
                      </div>
                    </form>
                  )}

                  {/* B. Active Reminders Stream */}
                  <div className="space-y-3">
                    <h4 className="font-extrabold text-xs text-slate-400 block">قائمة المذكرات والمنبهات النشطة:</h4>
                    
                    {sortedReminders.length === 0 ? (
                      <div className="py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center text-center p-4">
                        <AlertCircle className="w-8 h-8 text-slate-400 mb-2" />
                        <span className="font-extrabold text-[#cca43b] text-xs">دفتر التذكيرات فارغ تماماً</span>
                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 max-w-xs">لا توجد ملاحظات أو منبهات مجدولة حالياً. استخدم النموذج أعلاه لجدولة المذكرات.</p>
                      </div>
                    ) : (
                      <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
                        {sortedReminders.map((reminder) => {
                          const isEditingThis = editingReminderId === reminder.id;
                          const hasAlert = !!reminder.alertAt;
                          const friendlyTime = hasAlert ? new Date(reminder.alertAt!).toLocaleString('ar-DZ', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          }) : '';

                          return (
                            <div
                              key={reminder.id}
                              className={`p-4 rounded-2xl border transition-all flex flex-col gap-4 ${
                                isEditingThis 
                                  ? 'border-[#cca43b] bg-slate-50 dark:bg-[#111727]/80'
                                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#121625] hover:border-[#cca43b]/40'
                              }`}
                            >
                              {isEditingThis ? (
                                /* Editing view */
                                <div className="space-y-3 w-full text-right" onClick={(e) => e.stopPropagation()}>
                                  <div className="flex items-center gap-2 border-b border-dashed border-slate-200 dark:border-slate-800 pb-2 mb-2">
                                    <span className="text-xs font-black text-[#cca43b]">تعديل مذكرة العمل:</span>
                                  </div>

                                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                    <div className="space-y-1">
                                      <label className="text-[9px] font-black text-slate-400 block">العنوان:</label>
                                      <input
                                        type="text"
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-bold text-xs outline-none focus:border-[#cca43b] text-slate-700 dark:text-slate-100"
                                      />
                                    </div>
                                    
                                    <SplitDateTimePicker
                                      label="جـدول المنبه وتعديل تاريخ ووقت التذكير:"
                                      value={editAlertAt}
                                      onChange={(val) => setEditAlertAt(val)}
                                    />
                                  </div>

                                  <div className="space-y-1">
                                    <label className="text-[9px] font-black text-slate-400 block">التفاصيل والتعليمات للوردية:</label>
                                    <textarea
                                      value={editContent}
                                      onChange={(e) => setEditContent(e.target.value)}
                                      rows={2}
                                      className="w-full px-3 py-1.5 bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl font-semibold text-xs outline-none focus:border-[#cca43b] text-slate-700 dark:text-slate-100 leading-relaxed"
                                      required
                                    />
                                  </div>

                                  {editFormError && (
                                    <div className="p-3 bg-red-500/10 border border-red-500/25 text-red-600 dark:text-red-400 rounded-xl text-xs font-bold flex items-center gap-2 select-none animate-in fade-in slide-in-from-top-1 duration-200">
                                      <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                                      <span>{editFormError}</span>
                                    </div>
                                  )}

                                  <div className="flex justify-end gap-2 pt-2">
                                    <button
                                      type="button"
                                      onClick={() => setEditingReminderId(null)}
                                      className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-350 font-bold text-[11px] cursor-pointer"
                                    >
                                      إلغاء التعديل
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleSaveEdit(reminder.id)}
                                      className="px-4 py-1.5 rounded-lg bg-[#cca43b] text-slate-950 font-extrabold text-[11px] cursor-pointer flex items-center gap-1"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      حفظ التغييرات
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                /* Read view */
                                <div className="flex items-start justify-between gap-4 w-full" onClick={(e) => e.stopPropagation()}>
                                  <div className="space-y-1.5 flex-1 text-right">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-extrabold text-xs text-slate-800 dark:text-slate-100">
                                        {reminder.title}
                                      </span>
                                      <span className="text-[8px] px-2 py-0.2 rounded-md bg-white/10 dark:bg-black/20 text-slate-400 border border-slate-200/50 dark:border-slate-800">
                                        من: {reminder.createdBy}
                                      </span>
                                      
                                      {/* Alert Badge state indicator */}
                                      {hasAlert && (
                                        <span className={`text-[8.5px] font-black px-2 py-0.5 rounded-lg border flex items-center gap-1 ${
                                          reminder.isTriggered
                                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                            : 'bg-[#cca43b]/10 text-amber-500 border-[#cca43b]/20 animate-pulse'
                                        }`}>
                                          <Clock className="w-2.5 h-2.5" />
                                          {friendlyTime} {reminder.isTriggered ? '(تم التنبيه والاطلاع)' : '(في الانتظار)'}
                                        </span>
                                      )}
                                    </div>

                                    <p className="text-xs text-slate-600 dark:text-slate-300 font-medium leading-relaxed">
                                      {reminder.content}
                                    </p>

                                    <span className="text-[8px] text-slate-450 dark:text-slate-500 block">
                                      تاريخ الإنشاء: {new Date(reminder.timestamp).toLocaleTimeString('ar-DZ', { hour: '2-digit', minute: '2-digit' })}
                                    </span>
                                  </div>

                                  {/* Action Buttons list */}
                                  <div className="flex flex-row items-center gap-1.5 shrink-0 select-none align-middle self-center">
                                    {/* Pencil Editing Trigger */}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingReminderId(reminder.id);
                                        setEditTitle(reminder.title || '');
                                        setEditContent(reminder.content || '');
                                        setEditAlertAt(reminder.alertAt || '');
                                      }}
                                      className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-400 hover:text-amber-500 hover:bg-amber-500/10 border border-slate-200 dark:border-slate-850 hover:border-amber-550/30 cursor-pointer active:scale-95 transition-all"
                                      title="تعديل الملاحظة"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>

                                    {/* Trash Delete button */}
                                    {confirmDeleteId === reminder.id ? (
                                      <div className="flex items-center gap-1 bg-rose-500/10 border border-rose-500/20 px-1.5 py-1 rounded-xl animate-pulse">
                                        <button
                                          type="button"
                                          onClick={() => {
                                            onDeleteReminder(reminder.id);
                                            setConfirmDeleteId(null);
                                          }}
                                          className="text-[9px] font-black text-rose-600 hover:text-rose-700 bg-rose-500/15 hover:bg-rose-500/25 px-2 py-1 rounded-lg cursor-pointer"
                                        >
                                          نعم، احذف
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setConfirmDeleteId(null)}
                                          className="text-[9px] font-black text-slate-500 hover:text-slate-650 bg-slate-100 hover:bg-slate-200 px-2 py-1 rounded-lg cursor-pointer"
                                        >
                                          تراجع
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(reminder.id)}
                                        className="p-2 rounded-xl bg-slate-50 dark:bg-slate-950 text-slate-400 hover:text-red-500 hover:bg-rose-500/10 border border-slate-200 dark:border-slate-850 hover:border-red-550/30 cursor-pointer active:scale-95 transition-all"
                                        title="حذف المذكرة"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                /* Overdue alerts Tab */
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="font-extrabold text-xs text-rose-500 flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4" />
                      تنبيهات نهاية فترة الإقامة النشطة:
                    </h4>
                    {dismissedOverdueIdsCount > 0 && onResetDismissedOverdueAlerts && (
                      <button
                        type="button"
                        onClick={onResetDismissedOverdueAlerts}
                        className="px-2.5 py-1 text-[9.5px] font-bold text-[#cca43b] hover:text-amber-400 bg-[#cca43b]/10 hover:bg-[#cca43b]/20 border border-[#cca43b]/20 rounded-lg cursor-pointer transition-all"
                      >
                        استعادة التنبيهات المخفية مؤقتاً ({dismissedOverdueIdsCount})
                      </button>
                    )}
                  </div>

                  {activeOverdueAlerts.length === 0 ? (
                    <div className="py-12 border-2 border-dashed border-slate-200 dark:border-slate-800 rounded-2xl flex flex-col items-center justify-center text-center p-4">
                      <Check className="w-8 h-8 text-emerald-500 mb-2" />
                      <span className="font-extrabold text-[#024d38] dark:text-emerald-400 text-xs">لا توجد تنبيهات نهاية إقامة معلّقة</span>
                      <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 max-w-xs">جميع فترات إقامة النزلاء النشطين سارية ومنتظمة حالياً.</p>
                    </div>
                  ) : (
                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-1">
                      {activeOverdueAlerts.map((alert) => (
                        <div
                          key={alert.id}
                          className="p-4 rounded-2xl border border-red-200 dark:border-red-900/30 bg-red-50/20 dark:bg-red-950/15 hover:border-red-400 dark:hover:border-red-500/30 transition-all flex flex-col gap-3.5 relative"
                        >
                          <div className="flex flex-col md:flex-row items-start justify-between gap-4 w-full">
                            <div className="space-y-1.5 flex-1 text-right">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-xs text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                                  <AlertTriangle className="w-3.5 h-3.5 text-rose-500 animate-pulse shrink-0" />
                                  {alert.guestName}
                                </span>
                                <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-850 text-slate-700 dark:text-slate-300">
                                  الغرفة {alert.roomNumber}
                                </span>
                                <span className="text-[8.5px] font-black px-2 py-0.5 rounded-lg bg-rose-500/10 text-rose-500 border border-rose-500/20 animate-pulse">
                                  تأخير: {formatDelayTime(alert.delayMinutes)}
                                </span>
                              </div>
                              <p className="text-xs text-slate-600 dark:text-slate-300 font-bold leading-relaxed pt-1">
                                انتهت فترة الإقامة المدفوعة ({alert.paidNightsCount} {alert.pricingMode === 'hourly' ? 'ساعة' : 'ليلة'}).
                              </p>
                              
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-[10px] text-slate-500 dark:text-slate-400 pt-1.5 bg-white/50 dark:bg-slate-900/40 p-2 rounded-xl border border-slate-200/50 dark:border-slate-800">
                                <div>الدخول: <span className="font-bold text-slate-700 dark:text-slate-200">{alert.checkInDate} {alert.checkInTime}</span></div>
                                <div>تاريخ الخروج الافتراضي: <span className="font-bold text-slate-700 dark:text-slate-200">{alert.checkOutDate}</span></div>
                                {alert.phoneNumber && alert.phoneNumber !== 'غير مسجل' && (
                                  <div className="flex items-center gap-1">
                                    <Phone className="w-3 h-3 text-slate-400" />
                                    الهاتف: <span className="font-bold text-slate-700 dark:text-slate-200" dir="ltr">{alert.phoneNumber}</span>
                                  </div>
                                )}
                              </div>
                            </div>
                            
                            <div className="flex flex-row md:flex-col items-center gap-2 w-full md:w-auto shrink-0 select-none justify-end">
                              {onReviewGuest && (
                                <button
                                  type="button"
                                  onClick={() => onReviewGuest(alert.roomNumber)}
                                  className="flex-1 md:flex-none px-4 py-2 rounded-xl bg-[#cca43b] hover:bg-amber-600 text-slate-950 font-black text-[11px] cursor-pointer shadow-sm active:scale-95 transition-all text-center"
                                >
                                  مراجعة الملف
                                </button>
                              )}
                              {onDismissOverdueAlert && (
                                <button
                                  type="button"
                                  onClick={() => onDismissOverdueAlert(alert.id)}
                                  className="flex-1 md:flex-none px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-500 hover:text-rose-500 hover:bg-rose-500/10 border border-slate-200 dark:border-slate-850 cursor-pointer text-[11px] font-bold text-center active:scale-95 transition-all"
                                >
                                  إخفاء مؤقت
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-550/5 dark:bg-slate-950/20 text-center select-none text-[10px] text-slate-400 font-bold">
              هذه لوحة الملاحظات الداخلية والمنبهات لتبسيط عمليات الاستقبال والحجوزات المعلقة للفترات الحالية والمقبلة.
            </div>
          </>
        )}
      </motion.div>
    </div>
  );
}
