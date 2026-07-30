import React, { useState, useMemo, useEffect } from 'react';
import { Guest, RoomStatusValue, HotelSettings } from '../types';
import { calculateNights, formatDateDMY, getLocalDateString, getAdjustedCheckInDate } from '../utils';
import { 
  Sparkles, 
  User, 
  Users, 
  Crown, 
  CheckCircle2, 
  Calendar, 
  AlertCircle,
  Clock,
  Settings,
  Flame,
  MousePointerClick,
  Briefcase,
  HelpCircle,
  Gem,
  CheckCircle,
  Bed,
  Layers,
  MapPin,
  Hotel
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import InlineCalendarDatePicker from './InlineCalendarDatePicker';
import { STATUS_CONFIGS, getEffectiveRoomStatus, getHotelRooms } from './GuestForm';

interface ParliamentRoomsViewProps {
  guests: Guest[];
  roomStatuses: Record<string, RoomStatusValue>;
  onUpdateRoomStatus: (roomId: string, status: RoomStatusValue) => void;
  onNavigateToForm: () => void;
  onSelectRoomGlobal: (roomId: string | null) => void;
  role: 'receptionist' | 'police';
  hotelSettings: HotelSettings;
  onUpdateGuest?: (guestId: string, fieldsToUpdate: Partial<Guest>) => Promise<void>;
  pageConfigs?: any;
}

interface ParliamentSeat {
  id: string;
  roomNumber: string;
  rowNumber: number;
  rowName: string;
  classification: string;
  floorName: string;
  x: number;
  y: number;
  angle: number;
  zoneColor: {
    bg: string;
    text: string;
    border: string;
    accent: string;
    glow: string;
    lightBg: string;
    badge: string;
  };
}

export default function ParliamentRoomsView({
  guests,
  roomStatuses,
  onUpdateRoomStatus,
  onNavigateToForm,
  onSelectRoomGlobal,
  role,
  hotelSettings,
  onUpdateGuest,
  pageConfigs
}: ParliamentRoomsViewProps) {
  const [selectedSeat, setSelectedSeat] = useState<ParliamentSeat | null>(null);
  const [customCheckoutDates, setCustomCheckoutDates] = useState<Record<string, string>>({});
  const [filterType, setFilterType] = useState<'all' | 'single' | 'double' | 'suite'>('all');
  const [showDeskInfo, setShowDeskInfo] = useState<boolean>(false);
  const [zoomScale, setZoomScale] = useState<number>(1.0);
  const [autoScale, setAutoScale] = useState<number>(0.5);
  const [isDesktop, setIsDesktop] = useState<boolean>(true);

  const containerRef = React.useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = React.useState(false);
  const [dragStart, setDragStart] = React.useState({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Left click only
    if (!containerRef.current) return;
    setIsDragging(true);
    setDragStart({
      x: e.clientX,
      y: e.clientY,
      scrollLeft: containerRef.current.scrollLeft,
      scrollTop: containerRef.current.scrollTop
    });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !containerRef.current) return;
    e.preventDefault();
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    containerRef.current.scrollLeft = dragStart.scrollLeft - dx;
    containerRef.current.scrollTop = dragStart.scrollTop - dy;
  };

  const handleMouseUpOrLeave = () => {
    setIsDragging(false);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (!containerRef.current || e.touches.length === 0) return;
    setIsDragging(true);
    setDragStart({
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      scrollLeft: containerRef.current.scrollLeft,
      scrollTop: containerRef.current.scrollTop
    });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isDragging || !containerRef.current || e.touches.length === 0) return;
    const dx = e.touches[0].clientX - dragStart.x;
    const dy = e.touches[0].clientY - dragStart.y;
    containerRef.current.scrollLeft = dragStart.scrollLeft - dx;
    containerRef.current.scrollTop = dragStart.scrollTop - dy;
  };

  React.useEffect(() => {
    const checkScale = () => {
      const width = window.innerWidth;
      const desktop = width >= 1024;
      setIsDesktop(desktop);
      
      // Compute a dynamic scale that makes the 1300px wide canvas fit perfectly in the available container width.
      const sideMargin = desktop ? 360 : 40; // Sidebar + margins
      const availableWidth = Math.max(280, width - sideMargin);
      
      const targetWidth = 1300;
      let scale = availableWidth / targetWidth;
      
      if (!desktop) {
        // On mobile/tablets, scale beautifully and keep it readable. Minimal scale 0.24, Max 0.8
        scale = Math.max(0.24, Math.min(0.8, scale));
      } else {
        // On desktop, scale accurately between 0.65 and 1.4 depending on monitor width
        scale = Math.max(0.65, Math.min(1.4, scale));
      }
      
      setAutoScale(scale);
      setZoomScale(scale);
    };
    checkScale();
    window.addEventListener('resize', checkScale);
    return () => window.removeEventListener('resize', checkScale);
  }, []);

  // Soft centering effect specifically designed for smooth cross-browser RTL panned elements
  React.useEffect(() => {
    const timer = setTimeout(() => {
      if (containerRef.current) {
        const container = containerRef.current;
        const scrollWidth = container.scrollWidth;
        const clientWidth = container.clientWidth;
        const targetScroll = (scrollWidth - clientWidth) / 2;
        
        try {
          container.scrollLeft = -targetScroll; // RTL browsers standard negative scale
        } catch (e) {}
        try {
          if (container.scrollLeft === 0) {
            container.scrollLeft = targetScroll; // LTR standard & webkit RTL fallbacks
          }
        } catch (e) {}
        try {
          // Keep vertical scroll pinned to bottom so the reception desk is immediately visible
          container.scrollTop = container.scrollHeight - container.clientHeight;
        } catch (e) {}
      }
    }, 150);
    return () => clearTimeout(timer);
  }, [zoomScale]);

  // Center of the semicircle coordinates within the container height/width
  const X_center = 650;  // Position of reception desk (horizontally centered in 1300px canvas)
  const Y_center = 630;  // Position near bottom to make it open downwards in 740px height canvas

  // Get active rooms list
  const activeRooms = useMemo(() => {
    return getHotelRooms(hotelSettings);
  }, [hotelSettings]);

  // Dynamic layout calculations based on existing active room types
  const availableClassifications = useMemo(() => {
    const types = Array.from(new Set(activeRooms.map((r: any) => r.type))).filter(Boolean) as string[];
    const typeOrder = ['جناح', 'غرفة ممتازة', 'غرفة فردية', 'غرفة زوجية', 'غرفة ثلاثية', 'غرفة رباعية', 'غرفة خماسية', 'غرفة سداسية', 'غرفة عائلية'];
    types.sort((a, b) => {
      const idxA = typeOrder.indexOf(a);
      const idxB = typeOrder.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.localeCompare(b);
    });
    return types;
  }, [activeRooms]);

  const N_classes = availableClassifications.length;
  const startRadius = 160;
  const endRadius = 480;
  const stepRadius = N_classes > 1 ? (endRadius - startRadius) / (N_classes - 1) : 0;

  // Maximum outer radius guide length
  const R_outer = N_classes > 0 ? (startRadius + stepRadius * (N_classes - 1)) : 380;

  // Color theme provider based on room classification
  const getZoneColorTheme = (type: string) => {
    switch (type) {
      case 'غرفة فردية':
        return {
          bg: 'bg-indigo-950/40 dark:bg-indigo-950/30',
          text: 'text-indigo-400',
          border: 'border-indigo-500/20',
          accent: 'bg-indigo-505',
          glow: 'shadow-[0_0_15px_rgba(99,102,241,0.18)]',
          lightBg: 'bg-indigo-50 dark:bg-indigo-950/20 hover:bg-indigo-100/50',
          badge: 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20'
        };
      case 'غرفة عائلية':
        return {
          bg: 'bg-rose-950/40 dark:bg-rose-950/30',
          text: 'text-rose-400',
          border: 'border-rose-500/20',
          accent: 'bg-rose-500',
          glow: 'shadow-[0_0_15px_rgba(244,63,94,0.18)]',
          lightBg: 'bg-rose-50 dark:bg-rose-950/20 hover:bg-rose-100/50',
          badge: 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border border-rose-500/20'
        };
      case 'غرفة زوجية':
        return {
          bg: 'bg-emerald-950/40 dark:bg-emerald-950/30',
          text: 'text-emerald-400',
          border: 'border-emerald-500/20',
          accent: 'bg-emerald-505',
          glow: 'shadow-[0_0_15px_rgba(16,185,129,0.18)]',
          lightBg: 'bg-emerald-50 dark:bg-emerald-950/20 hover:bg-emerald-100/50',
          badge: 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
        };
      case 'غرفة ثلاثية':
        return {
          bg: 'bg-teal-950/40 dark:bg-teal-950/30',
          text: 'text-teal-400',
          border: 'border-teal-500/20',
          accent: 'bg-teal-505',
          glow: 'shadow-[0_0_15px_rgba(20,184,166,0.18)]',
          lightBg: 'bg-teal-50 dark:bg-teal-950/20 hover:bg-teal-100/50',
          badge: 'bg-teal-500/10 text-teal-600 dark:text-teal-450 border border-teal-500/20'
        };
      case 'غرفة رباعية':
        return {
          bg: 'bg-purple-950/40 dark:bg-purple-950/30',
          text: 'text-purple-400',
          border: 'border-purple-500/20',
          accent: 'bg-purple-505',
          glow: 'shadow-[0_0_15px_rgba(168,85,247,0.18)]',
          lightBg: 'bg-purple-50 dark:bg-purple-950/20 hover:bg-purple-100/50',
          badge: 'bg-purple-500/10 text-purple-600 dark:text-purple-400 border border-purple-500/20'
        };
      case 'غرفة خماسية':
        return {
          bg: 'bg-pink-950/40 dark:bg-pink-950/30',
          text: 'text-pink-400',
          border: 'border-pink-500/20',
          accent: 'bg-pink-505',
          glow: 'shadow-[0_0_15px_rgba(236,72,153,0.18)]',
          lightBg: 'bg-pink-50 dark:bg-pink-950/20 hover:bg-pink-100/50',
          badge: 'bg-pink-500/10 text-pink-600 dark:text-pink-400 border border-pink-500/20'
        };
      case 'غرفة سداسية':
        return {
          bg: 'bg-sky-950/40 dark:bg-sky-950/30',
          text: 'text-sky-400',
          border: 'border-sky-505/30',
          accent: 'bg-sky-505',
          glow: 'shadow-[0_0_15px_rgba(14,165,233,0.18)]',
          lightBg: 'bg-sky-50 dark:bg-sky-950/20 hover:bg-sky-100/50',
          badge: 'bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20'
        };
      case 'غرفة ممتازة':
        return {
          bg: 'bg-orange-950/40 dark:bg-orange-950/30',
          text: 'text-orange-400',
          border: 'border-orange-500/20',
          accent: 'bg-orange-505',
          glow: 'shadow-[0_0_15px_rgba(249,115,22,0.18)]',
          lightBg: 'bg-orange-50 dark:bg-orange-950/15 hover:bg-orange-100/50',
          badge: 'bg-orange-500/10 text-orange-600 dark:text-orange-450 border border-orange-500/20'
        };
      case 'جناح':
      default:
        return {
          bg: 'bg-amber-955/45 dark:bg-amber-955/30',
          text: 'text-[#cca43b]',
          border: 'border-[#cca43b]/40',
          accent: 'bg-[#cca43b]',
          glow: 'shadow-[0_0_20px_rgba(204,164,59,0.25)]',
          lightBg: 'bg-amber-50 dark:bg-amber-955/20 hover:bg-amber-100/50',
          badge: 'bg-amber-500/10 text-[#cca43b] border border-[#cca43b]/20'
        };
    }
  };

  // Map configured rooms into polar coordinates symmetrically based on counts across concentric rings
  const circularSeats = useMemo<ParliamentSeat[]>(() => {
    const seatsList: ParliamentSeat[] = [];

    // Distribute rooms for each classification on its dedicated semicircle radius
    availableClassifications.forEach((type, j) => {
      // Find all rooms of this type
      const roomsOfType = activeRooms.filter((r: any) => r.type === type);
      const radius = N_classes > 1 ? startRadius + stepRadius * j : 300;

      // Dynamic angle padding and layout:
      const L = roomsOfType.length;
      const startAngle = -172;
      const spanAngle = 164;

      roomsOfType.forEach((room: any, i: number) => {
        const angleDeg = L <= 1 ? -90 : startAngle + (spanAngle / (L - 1)) * i;
        const angleRad = (angleDeg * Math.PI) / 180;

        seatsList.push({
          id: room.id,
          roomNumber: room.id,
          rowNumber: j + 1,
          rowName: `الحلقة ${j + 1} — ${type}`,
          classification: room.type,
          floorName: room.floorName || 'الطابق الأول',
          x: X_center + radius * Math.cos(angleRad),
          y: Y_center + radius * Math.sin(angleRad),
          angle: angleDeg + 90,
          zoneColor: getZoneColorTheme(room.type)
        });
      });
    });

    return seatsList;
  }, [activeRooms, availableClassifications, N_classes, stepRadius]);

  // Map guests currently checked in
  const activeGuestsByRoom = useMemo(() => {
    const map: Record<string, Guest[]> = {};
    activeRooms.forEach((r: any) => {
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
  }, [guests, activeRooms]);

  // Initialize custom checkout dates when seat modal is opened
  useEffect(() => {
    if (selectedSeat) {
      const guestsInRoom = activeGuestsByRoom[selectedSeat.roomNumber] || [];
      const newDates: Record<string, string> = {};
      guestsInRoom.forEach(g => {
        newDates[g.id] = g.checkOutDate || getLocalDateString();
      });
      setCustomCheckoutDates(prev => ({ ...prev, ...newDates }));
    }
  }, [selectedSeat, activeGuestsByRoom]);

  // Determine filtering
  const filteredSeats = useMemo(() => {
    return circularSeats.map(seat => {
      let isVisible = true;
      if (filterType === 'single') isVisible = seat.classification === 'غرفة فردية' || seat.classification === 'غرفة زوجية';
      else if (filterType === 'suite') isVisible = seat.classification === 'غرفة ممتازة' || seat.classification === 'جناح';
      else if (filterType === 'family') isVisible = ['غرفة ثلاثية', 'غرفة رباعية', 'غرفة خماسية', 'غرفة سداسية', 'غرفة عائلية'].includes(seat.classification);

      return {
        ...seat,
        isHighlighted: isVisible
      };
    });
  }, [circularSeats, filterType]);

  // Stats calculation
  const totalSeatsCount = circularSeats.length;
  const doubleCount = circularSeats.filter(s => s.classification === 'غرفة فردية' || s.classification === 'غرفة زوجية').length;
  const suitesCount = circularSeats.filter(s => s.classification === 'غرفة ممتازة' || s.classification === 'جناح').length;
  const familyCount = circularSeats.filter(s => ['غرفة ثلاثية', 'غرفة رباعية', 'غرفة خماسية', 'غرفة سداسية', 'غرفة عائلية'].includes(s.classification)).length;

  const currentOccupancy = useMemo(() => {
    let count = 0;
    activeRooms.forEach((r: any) => {
      if ((activeGuestsByRoom[r.id]?.length || 0) > 0) {
        count++;
      }
    });
    return count;
  }, [activeGuestsByRoom, activeRooms]);

  const handleRegisterOnSeat = (roomId: string) => {
    if (role !== 'receptionist') return;
    onSelectRoomGlobal(roomId);
    onNavigateToForm();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 animate-in fade-in duration-500 text-right select-none" dir="rtl">
      
      {/* interactive filter bar - compact design to avoid page title redundancy */}
      <div className="bg-white dark:bg-[#0c101d] border border-slate-200 dark:border-slate-850 p-4 rounded-3xl shadow-sm flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h3 className="font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <span className="w-2.5 h-2.5 bg-[#cca43b] rounded-full"></span>
            تصفية المخطط الدائري التفاعلي
          </h3>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all active:scale-95 ${
              filterType === 'all'
                ? 'bg-[#cca43b] border-[#cca43b] text-slate-950 shadow-md font-black'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200/50'
            }`}
          >
            عرض كامل الغرف ({totalSeatsCount})
          </button>
          <button
            onClick={() => setFilterType('double')}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all active:scale-95 flex items-center gap-1 ${
              filterType === 'double'
                ? 'bg-emerald-600 border-emerald-500 text-white shadow-md font-black'
                : 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/30 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-100/50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>فردية وزوجية ({doubleCount})</span>
          </button>
          <button
            onClick={() => setFilterType('family')}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all active:scale-95 flex items-center gap-1 ${
              filterType === 'family'
                ? 'bg-indigo-600 border-[#cca43b]/40 text-white shadow-md font-black'
                : 'bg-indigo-50 dark:bg-indigo-950/20 border-indigo-200 dark:border-indigo-800/30 text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100/50'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>العائلية ({familyCount})</span>
          </button>
          <button
            onClick={() => setFilterType('suite')}
            className={`px-3 py-1.5 rounded-xl border text-[11px] font-extrabold cursor-pointer transition-all active:scale-95 flex items-center gap-1 ${
              filterType === 'suite'
                ? 'bg-[#cca43b] border-[#cca43b] text-slate-950 shadow-md font-black'
                : 'bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800/30 text-[#cca43b] dark:text-amber-450 hover:bg-amber-100/50'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>أجنحة وممتازة ({suitesCount})</span>
          </button>
        </div>
      </div>

      <div className="w-full">
        
        {/* PARLIAMENT VISUAL CIRCULAR ARENA (Takes up full screen width on desktop/Windows/any device) */}
        <div className="w-full bg-white dark:bg-[#0b0e1a] border border-slate-200 dark:border-slate-850 p-4 sm:p-6 rounded-3xl shadow-xl flex flex-col justify-between relative overflow-hidden space-y-6 min-h-[580px]">
          
          {/* Semicircle Title Overlay with Scale Control */}
          <div className="flex flex-col xl:flex-row xl:items-center justify-between border-b border-slate-150 dark:border-slate-850 pb-3 gap-3 z-10">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-extrabold">
              <div className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>مخطط الغرف الدائري</span>
              </div>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-800">|</span>
              <span className="text-[10px] text-amber-600 dark:text-amber-450 font-bold bg-amber-500/5 dark:bg-amber-500/10 px-2 py-0.5 rounded-md border border-amber-500/10">المركز: مكتب الاستقبال الرئيسي</span>
            </div>
            
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-black text-slate-400">تكبير المخطط:</span>
              
              {/* Tactical decrement/increment buttons */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-900 rounded-lg p-0.5 border border-slate-200/50 dark:border-slate-800">
                <button
                  type="button"
                  title="تصغير"
                  onClick={() => setZoomScale(p => Math.max(0.20, Math.round((p - 0.05) * 100) / 100))}
                  className="px-2 py-1 text-xs font-black rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-750 dark:text-slate-350 cursor-pointer"
                >
                  -
                </button>
                <span className="px-2 text-[10px] font-mono font-black text-slate-700 dark:text-slate-300 min-w-[36px] text-center">
                  {Math.round(zoomScale * 100)}%
                </span>
                <button
                  type="button"
                  title="تكبير"
                  onClick={() => setZoomScale(p => Math.min(1.50, Math.round((p + 0.05) * 100) / 100))}
                  className="px-2 py-1 text-xs font-black rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-750 dark:text-slate-350 cursor-pointer"
                >
                  +
                </button>
              </div>

              {/* Presets and Auto responsive fit button */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 rounded-lg p-0.5 border border-slate-200/50 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setZoomScale(autoScale)}
                  className={`px-2 py-0.5 text-[9px] font-black rounded transition-all cursor-pointer ${
                    Math.abs(zoomScale - autoScale) < 0.02
                      ? 'bg-[#cca43b] text-slate-950 font-black'
                      : 'text-slate-500 dark:text-slate-450 hover:text-slate-800 dark:hover:text-amber-400'
                  }`}
                  title="ملاءمة تلقائية لشاشة الهاتف"
                >
                  ملاءمة الشاشة
                </button>
                
                {[0.24, 0.35, 0.55, 0.80, 1.0].map((sc) => (
                  <button
                    key={sc}
                    type="button"
                    onClick={() => setZoomScale(sc)}
                    className={`px-1.5 py-0.5 text-[9px] font-black rounded transition-all cursor-pointer ${
                      Math.abs(zoomScale - sc) < 0.02
                        ? 'bg-[#cca43b] text-slate-950 font-black'
                        : 'text-slate-500 dark:text-slate-450 hover:text-slate-800 dark:hover:text-amber-400'
                    }`}
                  >
                    {Math.round(sc * 100)}%
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* DRAGGABLE & SCROLLABLE HOTEL ARENA WORKSPACE FOR COMPLETE PHONE ACCESS */}
          <div 
            ref={containerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleMouseUpOrLeave}
            className="w-full flex justify-start overflow-auto scrollbar-thin cursor-grab active:cursor-grabbing items-end py-4 transition-all duration-300 border border-slate-200 dark:border-slate-800 rounded-3xl bg-slate-50/30 dark:bg-slate-950/30 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:20px_20px] relative"
            style={{
              height: `${Math.max(340, 755 * zoomScale)}px`
            }}
          >
            <div 
              className="relative bg-transparent rounded-3xl transition-all duration-350 shrink-0 mx-auto select-none"
              style={{
                width: `${1300 * zoomScale}px`,
                height: `${740 * zoomScale}px`
              }}
            >
              <div 
                className="relative bg-transparent rounded-2xl transition-all duration-300 shrink-0"
                style={{
                  width: '1300px',
                  height: '740px',
                  transform: `translate(-50%, 0) scale(${zoomScale})`,
                  transformOrigin: 'bottom center',
                  position: 'absolute',
                  bottom: 0,
                  left: '50%'
                }}
              >

              {/* Concentric Guides & Semicircular Architectural Tracks */}
              <div className="absolute inset-0 pointer-events-none opacity-[0.85] select-none">
                {/* Dynamically generated semicircle tracks for each classification */}
                {availableClassifications.map((type, j) => {
                  const radius = N_classes > 1 ? startRadius + stepRadius * j : 300;
                  const theme = getZoneColorTheme(type);
                  return (
                    <div 
                      key={type}
                      className={`absolute border-2 border-dashed border-b-0 rounded-t-full shadow-[0_0_15px_rgba(204,164,59,0.01)] ${theme.border}`}
                      style={{
                        width: `${radius * 2}px`,
                        height: `${radius}px`,
                        left: `${X_center - radius}px`,
                        top: `${Y_center - radius}px`
                      }}
                    />
                  );
                })}

                {/* Radar alignment radiating rays from center reception desk upwards and outwards */}
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-emerald-500/20 via-emerald-500/5 to-transparent rotate-[-180deg] origin-left" />
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-slate-400/15 to-transparent rotate-[-150deg] origin-left" />
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-indigo-500/20 via-indigo-500/5 to-transparent rotate-[-120deg] origin-left" />
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-amber-500/25 via-amber-500/5 to-transparent rotate-[-90deg] origin-left" />
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-indigo-500/20 via-indigo-500/5 to-transparent rotate-[-60deg] origin-left" />
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-slate-400/15 to-transparent rotate-[-30deg] origin-left" />
                <div style={{ top: `${Y_center}px`, left: `${X_center}px`, width: `${R_outer}px` }} className="absolute h-[1px] bg-gradient-to-r from-emerald-500/20 via-emerald-500/5 to-transparent rotate-[0deg] origin-left" />

                {/* Elegant architectural compass crosshair center indicators */}
                <div style={{ top: `${Y_center - 20}px`, left: `${X_center}px` }} className="absolute w-[1px] h-[40px] bg-amber-500/30" />
                <div style={{ top: `${Y_center}px`, left: `${X_center - 20}px` }} className="absolute w-[40px] h-[1px] bg-amber-500/30" />

                {/* Dynamic architectural legend cards stack on the left side of the canvas */}
                <div className="absolute top-[20px] left-[15px] flex flex-col gap-2 max-h-[460px] overflow-y-auto pointer-events-auto scrollbar-thin scrollbar-thumb-slate-300 dark:scrollbar-thumb-slate-800 pr-1.5 py-1">
                  {availableClassifications.map((type, j) => {
                    const theme = getZoneColorTheme(type);
                    const count = activeRooms.filter((r: any) => r.type === type).length;
                    return (
                      <div 
                        key={type} 
                        className="bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 p-2.5 rounded-xl shadow-md space-y-1 w-[142px] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-slate-300 dark:hover:border-slate-700"
                      >
                        <div className="flex items-center gap-1.5 text-[8px] font-black text-slate-500">
                          <span className={`w-1.5 h-1.5 rounded-full ${theme.accent}`} />
                          <span>الحلقة {j + 1}</span>
                        </div>
                        <h4 className="text-[10px] font-black text-slate-800 dark:text-slate-150 flex items-center justify-between">
                          <span>{type}</span>
                          <span className="text-[8px] px-1 bg-slate-100 dark:bg-slate-800 rounded font-bold text-slate-500 dark:text-slate-400">{count} غرف</span>
                        </h4>
                        <p className="text-[7.5px] text-slate-400 leading-tight">
                          {type === 'غرفة فردية' && 'غرف بسرير مريح للأفراد.'}
                          {type === 'غرفة زوجية' && 'غرف بسريرين متباعدين.'}
                          {type === 'غرفة ثلاثية' && 'غرف تسع لـ ٣ نزلاء.'}
                          {type === 'غرفة رباعية' && 'أسرّة فسيحة لـ ٤ نزلاء.'}
                          {type === 'غرفة عائلية' && 'غرف عائلية فسيحة ومجهزة بالكامل.'}
                          {type === 'غرفة خماسية' && 'غرفة عائلية لـ ٥ نزلاء.'}
                          {type === 'غرفة سداسية' && 'سويت جماعي لـ ٦ نزلاء.'}
                          {type === 'غرفة ممتازة' && 'غرفة ممتازة بتجهيز راقي.'}
                          {type === 'جناح' && 'جناح فخم بمرافق متكاملة.'}
                          {!['غرفة فردية', 'غرفة زوجية', 'غرفة ثلاثية', 'غرفة رباعية', 'غرفة عائلية', 'غرفة خماسية', 'غرفة سداسية', 'غرفة ممتازة', 'جناح'].includes(type) && 'إقامة مجهزة بكافة سبل الراحة.'}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 1. CENTER PIECE: THE RECEPTION DESK (مكتب الاستقبال) */}
              <motion.div
                style={{
                  position: 'absolute',
                  left: `${X_center - 45}px`, // Offset by half of width (90px)
                  top: `${Y_center - 45}px`,  // Offset by half of height (90px)
                }}
                className="z-30 w-[90px] h-[90px]"
                layout
              >
                <motion.div 
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.95 }}
                  onClick={() => setShowDeskInfo(!showDeskInfo)}
                  className="w-full h-full rounded-2xl bg-gradient-to-b from-slate-900 via-slate-950 to-slate-900 border-2 border-[#cca43b] p-2 flex flex-col items-center justify-center text-center shadow-[0_5px_15px_rgba(204,164,59,0.3)] cursor-pointer relative group overflow-hidden"
                >
                  <div className="absolute -inset-0.5 bg-gradient-to-r from-amber-500/25 to-amber-300/25 blur opacity-40 group-hover:opacity-70 transition-opacity"></div>
                  
                  {/* Glowing active receptionist indicator */}
                  <span className="absolute top-1.5 right-1.5 flex h-1.5 w-1.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-amber-500"></span>
                  </span>

                  <Briefcase className="w-5 h-5 text-amber-400 mb-1" />
                  
                  <span className="text-[10px] font-black text-slate-100 font-sans tracking-tight leading-none">مكتب</span>
                  <span className="text-[10px] font-black text-[#cca43b] mt-1 font-sans tracking-tight leading-none">الاستقبال</span>
                  
                  <div className="absolute -bottom-0.5 inset-x-0 h-1 bg-amber-500"></div>
                </motion.div>
                
                {/* Curved halo line representing counter open border */}
                <div className="absolute -inset-4 rounded-full border-2 border-dashed border-[#cca43b]/25 pointer-events-none animate-[spin_55s_linear_infinite]"></div>
              </motion.div>

              {/* 2. RENDER THE ROOM NODES WITH COLORED CONCENTRIC BORDERS & CLASSIFICATIONS */}
              <AnimatePresence mode="popLayout">
                {filteredSeats.map((seat) => {
                  const checkedInGuests = activeGuestsByRoom[seat.roomNumber] || [];
                  const count = checkedInGuests.length;
                  const roomStatus = getEffectiveRoomStatus(seat.roomNumber, count, roomStatuses);
                  const conf = STATUS_CONFIGS[roomStatus];
                  
                  const isSelected = selectedSeat?.roomNumber === seat.roomNumber;
                  const isHighlighted = seat.isHighlighted;

                  // Center adjustment offset math
                  const seatWidth = isDesktop ? 78 : 60;
                  const seatHeight = isDesktop ? 78 : 60;
                  const seatLeft = seat.x - (seatWidth / 2);
                  const seatTop = seat.y - (seatHeight / 2);

                  // Setup advanced high-contrast thematic colors for stunning visibility
                  const statusStyles: Record<RoomStatusValue, {
                    cardClass: string;
                    ringColor: string;
                    dotColor: string;
                    titleText: string;
                  }> = {
                    available: {
                      cardClass: "bg-emerald-50 text-emerald-900 border-emerald-400 shadow-[0_2px_6px_rgba(16,185,129,0.08)] dark:bg-emerald-950/40 dark:text-emerald-100 dark:border-emerald-600/45 dark:shadow-[0_2px_6px_rgba(16,185,129,0.12)]",
                      ringColor: "ring-emerald-400",
                      dotColor: "bg-emerald-400 shadow-[0_0_4px_rgba(16,185,129,0.3)]",
                      titleText: "text-emerald-700 dark:text-emerald-300"
                    },
                    occupied: {
                      cardClass: "bg-indigo-50 text-indigo-900 border-indigo-400 shadow-[0_2px_6px_rgba(99,102,241,0.08)] dark:bg-indigo-950/40 dark:text-indigo-100 dark:border-indigo-600/45 dark:shadow-[0_2px_6px_rgba(99,102,241,0.12)]",
                      ringColor: "ring-indigo-400",
                      dotColor: "bg-indigo-400 shadow-[0_0_4px_rgba(99,102,241,0.3)]",
                      titleText: "text-indigo-700 dark:text-indigo-300"
                    },
                    reserved: {
                      cardClass: "bg-amber-50 text-amber-900 border-amber-400 shadow-[0_2px_6px_rgba(204,164,59,0.08)] dark:bg-amber-950/40 dark:text-amber-100 dark:border-amber-600/45 dark:shadow-[0_2px_6px_rgba(204,164,59,0.12)]",
                      ringColor: "ring-amber-400",
                      dotColor: "bg-amber-400 shadow-[0_0_4px_rgba(204,164,59,0.3)]",
                      titleText: "text-amber-700 dark:text-amber-300"
                    },
                    dirty: {
                      cardClass: "bg-orange-50 text-orange-900 border-orange-400 shadow-[0_2px_6px_rgba(249,115,22,0.08)] dark:bg-orange-950/40 dark:text-orange-100 dark:border-orange-600/45 dark:shadow-[0_2px_6px_rgba(249,115,22,0.12)]",
                      ringColor: "ring-orange-400",
                      dotColor: "bg-orange-400 shadow-[0_0_4px_rgba(249,115,22,0.3)]",
                      titleText: "text-orange-700 dark:text-orange-300"
                    },
                    out_of_order: {
                      cardClass: "bg-rose-50 text-rose-900 border-rose-400 shadow-[0_2px_6px_rgba(239,68,68,0.08)] dark:bg-rose-950/40 dark:text-rose-100 dark:border-rose-600/45 dark:shadow-[0_2px_6px_rgba(239,68,68,0.12)]",
                      ringColor: "ring-rose-400",
                      dotColor: "bg-rose-400 shadow-[0_0_4px_rgba(239,68,68,0.3)]",
                      titleText: "text-rose-700 dark:text-rose-300"
                    }
                  };

                  const currentStyle = statusStyles[roomStatus];

                  // Setup category info
                  const isPremium = seat.classification === 'غرفة ممتازة';
                  const isDouble = seat.classification === 'غرفة زوجية';
                  const classTag = isPremium ? 'ممتازة' : isDouble ? 'زوجية' : 'فردية';

                  return (
                    <motion.div
                      key={seat.id}
                      style={{
                        position: 'absolute',
                        left: `${seatLeft}px`,
                        top: `${seatTop}px`,
                        width: `${seatWidth}px`,
                        height: `${seatHeight}px`,
                        transform: 'none', // Flat cards for ultimate readability and alignment
                      }}
                      initial={{ scale: 0.7, opacity: 0 }}
                      animate={{ 
                        scale: isHighlighted ? 1 : 0.85, 
                        opacity: isHighlighted ? 1 : 0.25,
                        filter: isHighlighted ? 'none' : 'grayscale(60%)',
                        pointerEvents: isHighlighted ? 'auto' : 'none',
                        zIndex: isSelected ? 40 : 20 
                      }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      transition={{ type: 'spring', stiffness: 350, damping: 20 }}
                      whileHover={{ 
                        scale: isHighlighted ? 1.15 : 0.85,
                        translateY: isHighlighted ? -4 : 0,
                        zIndex: 42,
                        transition: { duration: 0.12 }
                      }}
                      onClick={() => setSelectedSeat(seat)}
                      className={`relative overflow-hidden rounded-xl border-2 flex flex-col items-center justify-between ${
                        isDesktop ? 'pt-4 pb-2 px-1.5' : 'pt-3.5 pb-1.5 px-1'
                      } cursor-pointer select-none transition-all ${currentStyle.cardClass} ${
                        isSelected ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-slate-950 ring-[#cca43b] scale-105' : ''
                      }`}
                    >
                      {/* Classification top bar stripe */}
                      <div className={`absolute top-0 inset-x-0 ${isDesktop ? 'h-2' : 'h-1.5'} ${seat.zoneColor.accent}`} />

                      {/* Class icon header with rich text background */}
                      <span className={`font-black leading-none px-1 rounded-full ${
                        isDesktop ? 'text-[9.5px] py-0.5' : 'text-[8px]'
                      } ${seat.zoneColor.badge}`} title={seat.classification}>
                        {seat.classification.replace('غرفة ', '')}
                      </span>

                      {/* Room Number center display */}
                      <span className={`font-sans font-black block leading-none select-none tracking-tight my-1 ${
                        isDesktop ? 'text-sm' : 'text-xs'
                      }`}>
                        {seat.roomNumber}
                      </span>

                      {/* Guest name directly under room number */}
                      {pageConfigs?.rooms?.showOccupantNames !== false && count > 0 && (
                        <span
                          className={`font-bold leading-tight block truncate max-w-full px-0.5 ${isDesktop ? 'text-[7.5px]' : 'text-[6.5px]'} ${currentStyle.titleText}`}
                          title={checkedInGuests.map(g => `${g.firstNameAr} ${g.lastNameAr}`).join(' • ')}
                        >
                          {checkedInGuests.map(g => `${g.firstNameAr} ${g.lastNameAr}`).join(' • ')}
                        </span>
                      )}

                      {/* Status indicator bottom row */}
                      <div className="flex items-center justify-between gap-0.5 w-full mt-auto pt-1 border-t border-slate-100 dark:border-slate-800/60">
                        <span className={`${isDesktop ? 'w-2 h-2' : 'w-1.5 h-1.5'} rounded-full ${currentStyle.dotColor}`} title={conf.label} />
                        <span className={`font-black max-w-[45px] truncate leading-none ${
                          isDesktop ? 'text-[8.5px]' : 'text-[6.5px]'
                        } ${currentStyle.titleText}`}>
                          {conf.label}
                        </span>
                      </div>

                      {/* Dynamic Guest Count active badge */}
                      {count > 0 && (
                        <div className={`absolute flex bg-rose-600 dark:bg-rose-500 rounded-full items-center justify-center border border-white dark:border-slate-950 shadow-md ${
                          isDesktop ? 'top-2.5 -right-1 w-5 h-5' : 'top-2 -right-1 w-4.5 h-4.5'
                        }`}>
                          <span className={`text-white font-sans font-bold leading-none ${
                            isDesktop ? 'text-[9.5px]' : 'text-[8px]'
                          }`}>{count}</span>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </AnimatePresence>

              {/* FLOATING DIALOG IF DESK IS CLICKED */}
              <AnimatePresence>
                {showDeskInfo && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.9, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.9, y: 10 }}
                    className="absolute bg-slate-950/95 backdrop-blur-md border border-[#cca43b] p-4 rounded-2xl w-[270px] sm:top-[140px] sm:left-[135px] top-6 left-1/2 -translate-x-1/2 sm:translate-x-0 text-xs text-white shadow-2xl z-50 text-right space-y-2.5"
                  >
                    <div className="flex items-center gap-1.5 border-b border-slate-800 pb-2">
                      <Briefcase className="w-4 h-4 text-amber-400" />
                      <span className="font-extrabold text-[#cca43b]">التحكم والتحليل المرقد المركزي</span>
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex justify-between">
                        <span className="text-slate-400">إدارة الجرد والاستقبال:</span>
                        <span className="font-bold text-emerald-400">نشطة وآمنة</span>
                      </div>
                      <div className="flex justify-between font-bold">
                        <span className="text-slate-400">الغرف المؤجرة والمستغلة:</span>
                        <span>{currentOccupancy} من {totalSeatsCount}</span>
                      </div>
                      <div className="flex justify-between font-bold">
                        <span className="text-slate-400">نسبة الامتلاء الحالية:</span>
                        <span className="text-amber-400 font-sans">{totalSeatsCount > 0 ? Math.round((currentOccupancy / totalSeatsCount) * 100) : 0}%</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">النزلاء النشطون حالياً:</span>
                        <span className="font-bold text-indigo-400">
                          {guests.filter(g => g.roomNumber && !(g.checkOutDate && g.checkoutConfirmed)).length} نزيلاً
                        </span>
                      </div>
                    </div>
                    <p className="text-[9.5px] text-slate-400 leading-relaxed pt-1.5 border-t border-slate-800/80">
                      يقع مكتب الاستقبال في لب المركز الميداني لتسهيل متابعة النزلاء وضمان انسيابية السجل اليومي للمرقد.
                    </p>
                    <button 
                      onClick={() => setShowDeskInfo(false)}
                      className="w-full mt-1.5 py-1 text-[10px] text-center bg-[#cca43b]/10 hover:bg-[#cca43b]/25 text-[#cca43b] rounded-lg border border-[#cca43b]/30 cursor-pointer font-bold"
                    >
                      إغلاق نافذة التفاصيل
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

            </div>
          </div>
        </div>

          {/* Guidelines info */}
          <div className="text-center text-[10px] text-slate-450 dark:text-slate-500 font-bold border-t border-slate-150 dark:border-slate-850/80 pt-4 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <span className="flex items-center gap-1.5"><MousePointerClick className="w-3.5 h-3.5 text-[#cca43b]" /> انقر على أي غرفة مرقدية أو على مكتب استقبال المرقد لمزيد من الخيارات والإجراءات الفورية</span>
            <span>لوحة تحكم {hotelSettings?.hotelNameAr || 'مرقد'} © 2026</span>
          </div>
        </div>
      </div>

      {/* Dynamic Centered Modal for Room Details & Management when selected */}
      <AnimatePresence>
        {selectedSeat && (
          <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 z-[9999]" dir="rtl">
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 30 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 30 }}
              className="bg-white dark:bg-[#0c101d] border-2 border-[#cca43b] p-6 rounded-3xl shadow-2xl w-full max-w-5xl lg:max-w-6xl w-[95vw] h-[92vh] md:h-[85vh] text-right relative flex flex-col overflow-hidden text-slate-850 dark:text-white"
            >
              {/* Close button */}
              <button 
                onClick={() => setSelectedSeat(null)}
                className="absolute top-4 left-4 text-slate-400 hover:text-red-500 hover:bg-slate-100 dark:hover:bg-slate-900 p-1.5 rounded-full transition-transform cursor-pointer font-sans text-xs font-black z-10"
                title="إغلاق"
              >
                ✕
              </button>

              {/* Panel Title */}
              <div className="border-b border-slate-200 dark:border-slate-800 pb-3 pl-8 text-right shrink-0">
                <h3 className="font-extrabold text-base text-slate-805 dark:text-slate-100 flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#cca43b]" />
                  لوحة جرد وتفاصيل الغرفة {selectedSeat.roomNumber}
                </h3>
              </div>

              {/* Two-Column responsive Grid */}
              <div className="flex-1 overflow-hidden flex flex-col md:flex-row gap-6 min-h-0 py-4">
                
                {/* Right Column: Room Metadata & Status controls (Sidebar) */}
                <div className="w-full md:w-80 shrink-0 flex flex-col gap-4 border-l border-slate-150 dark:border-slate-850 pl-0 md:pl-6 overflow-y-auto pr-1 order-first md:order-last">
                  
                  {/* 1. ROOM CARD METADATA */}
                  <div className={`p-4 rounded-2xl border ${selectedSeat.zoneColor.bg} ${selectedSeat.zoneColor.border} relative overflow-hidden text-right shrink-0`}>
                    <div className="absolute top-0 left-0 bg-[#cca43b]/10 text-[#cca43b] border-r border-b border-[#cca43b]/30 px-3 py-1 rounded-bl-xl text-[10px] font-black">
                      {selectedSeat.classification}
                    </div>
                    
                    <div className="space-y-1">
                      <span className="text-[10px] font-black text-slate-500 dark:text-slate-400 block">{selectedSeat.rowName}</span>
                      <span className="text-xl sm:text-2xl font-black font-sans text-slate-850 dark:text-slate-100 block">غرفة {selectedSeat.roomNumber}</span>
                    </div>

                    <div className="mt-4 flex items-center justify-between text-xs pt-3 border-t border-slate-300/30">
                      <span className="text-slate-450 dark:text-slate-400 font-bold">التصنيف وإحصاء السعة:</span>
                      <span className="font-black text-slate-800 dark:text-white">
                        {selectedSeat.classification === 'غرفة ممتازة' ? 'أجنحة ممتازة (سريران ملكيان مميزان)' 
                         : selectedSeat.classification === 'غرفة زوجية' ? 'غرفة زوجية ثنائية (سريران مفصلان)' 
                         : 'غرفة فردية مريحة (سرير واحد)'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center justify-between text-xs">
                      <span className="text-slate-450 dark:text-slate-400 font-bold">موقع الغرفة:</span>
                      <span className="font-black text-[#cca43b] flex items-center gap-1 font-sans">
                        <MapPin className="w-3.5 h-3.5 text-amber-500" />
                        {selectedSeat.floorName}
                      </span>
                    </div>
                  </div>

                  {/* 3. MANAGE STATUS DIRECTLY IF RECEPTIONIST */}
                  <div className="space-y-2 p-4 rounded-2xl border border-slate-150 dark:border-slate-850 bg-slate-50/50 dark:bg-slate-900/20 text-right shrink-0">
                    <span className="text-[10px] font-black text-slate-400 block pb-1">ضبط وإدارة وتعديل حالة الغرفة الحية:</span>
                    
                    {(() => {
                      const checkedInGuests = activeGuestsByRoom[selectedSeat.roomNumber] || [];
                      const currentStatus = getEffectiveRoomStatus(selectedSeat.roomNumber, checkedInGuests.length, roomStatuses);
                      
                      return (
                        <div className="grid grid-cols-1 gap-2 text-xs">
                          {(['available', 'occupied', 'reserved', 'dirty', 'out_of_order'] as RoomStatusValue[]).map(st => {
                            const conf = STATUS_CONFIGS[st];
                            const isCurrent = currentStatus === st;
                            
                            // High-contrast clear styles for status selector buttons matching each status
                            let btnStyle = '';
                            if (st === 'available') {
                              btnStyle = isCurrent
                                ? 'bg-emerald-100 dark:bg-emerald-900/45 text-emerald-950 dark:text-emerald-50 border-2 border-emerald-500 dark:border-emerald-500/70 font-extrabold ring-2 ring-emerald-500/20'
                                : 'bg-emerald-50/95 hover:bg-emerald-100 dark:bg-emerald-950/35 dark:hover:bg-emerald-900/40 text-emerald-900 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-600/30';
                            } else if (st === 'occupied') {
                              btnStyle = isCurrent
                                ? 'bg-indigo-100 dark:bg-indigo-900/45 text-indigo-950 dark:text-indigo-50 border-2 border-indigo-500 dark:border-indigo-500/70 font-extrabold ring-2 ring-indigo-500/20'
                                : 'bg-indigo-50/95 hover:bg-indigo-100 dark:bg-indigo-950/35 dark:hover:bg-indigo-900/40 text-indigo-900 dark:text-indigo-200 border border-indigo-300 dark:border-indigo-600/30';
                            } else if (st === 'reserved') {
                              btnStyle = isCurrent
                                ? 'bg-amber-100 dark:bg-amber-900/45 text-amber-950 dark:text-amber-50 border-2 border-amber-500 dark:border-amber-500/70 font-extrabold ring-2 ring-amber-500/20'
                                : 'bg-amber-50/95 hover:bg-amber-100 dark:bg-amber-950/35 dark:hover:bg-amber-900/40 text-amber-950 dark:text-amber-200 border border-amber-300 dark:border-amber-600/30';
                            } else if (st === 'out_of_order') {
                              btnStyle = isCurrent
                                ? 'bg-rose-100 dark:bg-rose-900/45 text-rose-950 dark:text-rose-50 border-2 border-rose-500 dark:border-rose-500/70 font-extrabold ring-2 ring-rose-500/20'
                                : 'bg-rose-50/95 hover:bg-rose-100 dark:bg-rose-950/35 dark:hover:bg-rose-900/40 text-rose-900 dark:text-rose-200 border border-rose-300 dark:border-rose-600/30';
                            } else if (st === 'dirty') {
                              btnStyle = isCurrent
                                ? 'bg-orange-100 dark:bg-orange-900/45 text-orange-950 dark:text-orange-50 border-2 border-orange-500 dark:border-orange-500/70 font-extrabold ring-2 ring-orange-500/20'
                                : 'bg-orange-50/95 hover:bg-orange-100 dark:bg-orange-950/35 dark:hover:bg-orange-900/40 text-orange-900 dark:text-orange-200 border border-orange-300 dark:border-orange-600/30';
                            }

                            return (
                              <button
                                key={st}
                                type="button"
                                onClick={() => {
                                  onUpdateRoomStatus(selectedSeat.roomNumber, st);
                                }}
                                className={`py-2 px-3 rounded-xl border text-right transition-all font-black flex items-center justify-between cursor-pointer ${btnStyle}`}
                              >
                                <span>{conf.label}</span>
                                <span className={`w-2.5 h-2.5 rounded-full ${conf.indicatorColor} ring-1 ring-white/10 shrink-0`}></span>
                              </button>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </div>

                  {role === 'receptionist' && (
                    <div className="pt-2 shrink-0">
                      <motion.button
                        whileHover={{ scale: 1.02 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => {
                          handleRegisterOnSeat(selectedSeat.roomNumber);
                          setSelectedSeat(null);
                        }}
                        className="w-full py-2.5 rounded-xl bg-[#cca43b] hover:bg-amber-600 text-slate-950 font-black text-xs flex items-center justify-center gap-2 border-b-2 border-amber-600 shadow-lg cursor-pointer"
                      >
                        <span>حجز / تسكين نزيل في هذه الغرفة</span>
                      </motion.button>
                    </div>
                  )}

                </div>

                {/* Left Column: Occupants List & Checkout Date selectors */}
                <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                  
                  <div className="space-y-3 text-right">
                    <h4 className="text-xs font-black text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-indigo-400" />
                      <span>النزلاء النشطين حالياً:</span>
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-400 text-[10px] font-black">
                        {(activeGuestsByRoom[selectedSeat.roomNumber] || []).length} نزيلاً
                      </span>
                    </h4>

                    {(activeGuestsByRoom[selectedSeat.roomNumber] || []).length > 0 ? (
                      <div className="space-y-3">
                        {(activeGuestsByRoom[selectedSeat.roomNumber] || []).map((guest) => {
                          const nights = calculateNights(guest.checkInDate, guest.checkOutDate, undefined, hotelSettings, guest.checkInTime);
                          return (
                            <div 
                              key={guest.id} 
                              className="bg-slate-50 dark:bg-slate-950/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-850 text-right flex flex-col gap-4 text-xs hover:border-[#cca43b]/40 transition-colors"
                            >
                              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-900">
                                <div className="space-y-0.5 flex-1 text-right">
                                  <span className="font-sans font-extrabold text-slate-850 dark:text-slate-100 block">{guest.firstNameAr} {guest.lastNameAr}</span>
                                  <span className="text-[10px] text-slate-400 font-bold block">{guest.nationality || 'جزائري'} — بطاقة {guest.idNumber}</span>
                                </div>
                                
                                <div className="flex flex-col items-end gap-1 font-sans">
                                  <span className="text-[10px] bg-[#cca43b]/10 text-[#cca43b] border border-[#cca43b]/20 px-1.5 py-0.5 rounded font-black block">
                                    {nights} ليالٍ
                                  </span>
                                  <span className="text-[9px] text-slate-400 block font-bold mt-1">المغادرة: {guest.checkOutDate ? formatDateDMY(guest.checkOutDate) : 'مفتوح الإقامة'}</span>
                                </div>
                              </div>

                              {/* Quick Checkout Date Selector & Departure Trigger */}
                              {role === 'receptionist' && onUpdateGuest && (
                                <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                                  <div className="flex items-center gap-2" dir="rtl">
                                    <span className="text-[9.5px] font-bold text-slate-500">تاريخ الخروج الفعلي:</span>
                                    <InlineCalendarDatePicker
                                      value={customCheckoutDates[guest.id] || guest.checkOutDate || getLocalDateString()}
                                      onChange={(newVal) => {
                                        setCustomCheckoutDates(prev => ({ ...prev, [guest.id]: newVal }));
                                      }}
                                      showSaveButton={false}
                                    />
                                  </div>

                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const outDate = customCheckoutDates[guest.id] || guest.checkOutDate || getLocalDateString();
                                      let isLate = !!guest.isLateCheckout;
                                      const todayStr = getLocalDateString();
                                      if (outDate === todayStr) {
                                        const limitStr = hotelSettings?.defaultCheckOutTime || "12:00";
                                        const [limitH, limitM] = limitStr.split(":").map(Number);
                                        const h = isNaN(limitH) ? 12 : limitH;
                                        const m = isNaN(limitM) ? 0 : limitM;
                                        const now = new Date();
                                        const currentHour = now.getHours();
                                        const currentMin = now.getMinutes();
                                        if (currentHour > h || (currentHour === h && currentMin > m)) {
                                          isLate = true;
                                        }
                                      }
                                      if (window.confirm(`هل أنت متأكد من تسجيل المغادرة الفورية للنزيل ${guest.firstNameAr} ${guest.lastNameAr} بتاريخ ${outDate} وإخلاء سريره؟`)) {
                                        await onUpdateGuest(guest.id, {
                                          checkOutDate: outDate,
                                          checkoutConfirmed: true,
                                          isLateCheckout: isLate
                                        });
                                        // If room is now empty, update its status to dirty
                                        const occupantsInRoom = activeGuestsByRoom[selectedSeat.roomNumber] || [];
                                        const otherGuests = occupantsInRoom.filter(og => og.id !== guest.id);
                                        if (otherGuests.length === 0) {
                                          onUpdateRoomStatus(selectedSeat.roomNumber, 'dirty');
                                        }
                                      }
                                    }}
                                    className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[10px] font-black transition-colors flex items-center justify-center gap-1 shadow cursor-pointer animate-none"
                                  >
                                    مغادرة فورية بهذا التاريخ
                                  </button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="bg-slate-50 dark:bg-slate-950/40 p-8 rounded-2xl border border-slate-200/60 dark:border-slate-850/60 text-center text-xs text-slate-400 dark:text-slate-500 font-bold">
                        لا يوجد نزلاء في هذه الغرفة حالياً.
                      </div>
                    )}
                  </div>

                </div>

              </div>

              {/* Bottom Actions footer */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-900 flex justify-end shrink-0">
                <button 
                  onClick={() => setSelectedSeat(null)}
                  className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-black px-6 py-2.5 rounded-xl text-xs cursor-pointer shadow-sm"
                >
                  إغلاق النافذة
                </button>
              </div>

            </motion.div>
          </div>
        )}
      </AnimatePresence>

    </div>
  );
}
