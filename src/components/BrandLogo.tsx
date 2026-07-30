import React from 'react';
import { loadHotelSettings } from '../utils';

export function BrandLogo({ className = '', variant = 'full', hotelNameAr, hotelNameEn }: { className?: string, variant?: 'full' | 'icon', hotelNameAr?: string, hotelNameEn?: string }) {
  const currentSettings = loadHotelSettings();
  const arName = hotelNameAr || currentSettings.hotelNameAr || "مؤسسة الإيواء الحكومي";
  const enName = hotelNameEn || currentSettings.hotelNameEn || "STATE LODGING ESTABLISHMENT";

  return (
    <div className={`flex items-center gap-3.5 ${className} select-none group`}>
      {/* Official Government Seal */}
      <div className="relative shrink-0 flex items-center justify-center w-12 h-12">
        <svg viewBox="0 0 100 100" className="w-full h-full drop-shadow-md" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="govGold" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="50%" stopColor="#d97706" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
            <linearGradient id="govGreen" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#059669" />
              <stop offset="50%" stopColor="#047857" />
              <stop offset="100%" stopColor="#064e3b" />
            </linearGradient>
            <linearGradient id="govDarkBlue" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1e293b" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          
          <g transform="translate(50, 50)">
            {/* Outer Circular State Crest Border */}
            <circle cx="0" cy="0" r="46" fill="url(#govDarkBlue)" stroke="url(#govGold)" strokeWidth="2.5" />
            <circle cx="0" cy="0" r="41" fill="none" stroke="url(#govGold)" strokeWidth="1" strokeDasharray="3 3" />
            
            {/* Inner background circle */}
            <circle cx="0" cy="0" r="37" fill="url(#govGreen)" stroke="url(#govGold)" strokeWidth="1.2" />

            {/* Glowing arch backdrop in background */}
            <path d="M -28, -5 A 30,30 0 0,1 28,-5" fill="none" stroke="rgba(253, 224, 71, 0.2)" strokeWidth="3" strokeLinecap="round" />

            {/* Shrine Ground Platform */}
            <rect x="-19" y="20" width="38" height="4" rx="1.5" fill="url(#govGold)" />
            <rect x="-16" y="16" width="32" height="4" rx="1" fill="url(#govGold)" opacity="0.9" />

            {/* Shrine Main Body */}
            <rect x="-15" y="-10" width="30" height="28" rx="1.5" fill="url(#govDarkBlue)" stroke="url(#govGold)" strokeWidth="1" />

            {/* Side Arched Niches */}
            <path d="M -12,16 L -12,7 Q -12,3 -9,3 Q -6,3 -6,7 L -6,16 Z" fill="url(#govGold)" opacity="0.85" />
            <path d="M 6,16 L 6,7 Q 6,3 9,3 Q 12,3 12,7 L 12,16 Z" fill="url(#govGold)" opacity="0.85" />

            {/* Central Pointed-Arch Entrance (Mihrab-style) */}
            <path d="M -5,18 L -5,6 Q -5,-1 0,-1 Q 5,-1 5,6 L 5,18 Z" fill="url(#govGold)" />
            <line x1="0" y1="6" x2="0" y2="18" stroke="url(#govDarkBlue)" strokeWidth="0.6" />

            {/* Roofline transition band */}
            <rect x="-13" y="-12" width="26" height="2.5" rx="1" fill="url(#govGold)" />

            {/* Bulbous Shrine Dome */}
            <path d="M -9,-12 C -15,-16 -14,-24 -6,-27 C -3,-30 3,-30 6,-27 C 14,-24 15,-16 9,-12 Z" fill="url(#govGold)" stroke="url(#govGold)" strokeWidth="0.5" />

            {/* Dome Spire */}
            <line x1="0" y1="-27" x2="0" y2="-33" stroke="url(#govGold)" strokeWidth="1.4" strokeLinecap="round" />

            {/* Crescent Finial */}
            <circle cx="0" cy="-34.5" r="2.6" fill="url(#govGold)" />
            <circle cx="1.3" cy="-35.2" r="2.2" fill="url(#govGreen)" />
          </g>
        </svg>
      </div>

      {/* Typography */}
      {variant !== 'icon' && (
        <div className="flex flex-col text-right">
          <h1 className="text-[13px] sm:text-[14px] font-black tracking-wide font-sans text-slate-900 dark:text-white mb-0 leading-tight">
            {arName}
          </h1>
          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 leading-none">
            <p className="text-[8px] font-extrabold tracking-[0.03em] uppercase font-mono text-slate-500 dark:text-slate-400 leading-none">
              {enName}
            </p>
            {currentSettings.hotelPhone && (
              <>
                <span className="text-[8px] text-slate-400 dark:text-slate-500 font-mono select-none">•</span>
                <p className="text-[8px] font-extrabold tracking-[0.03em] uppercase font-mono text-slate-500 dark:text-slate-400 leading-none" dir="ltr">
                  TEL: {currentSettings.hotelPhone}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
