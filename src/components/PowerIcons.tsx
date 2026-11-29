import React from 'react';
import { PowerType } from '../game/types';

interface IconProps {
  className?: string;
}

export function PowerIcon({ power, className = 'w-6 h-6' }: { power: PowerType; className?: string }) {
  switch (power) {
    case 'hand':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M11 3a1.5 1.5 0 0 1 3 0v7h1V5.5a1.5 1.5 0 0 1 3 0V11h.5a1.5 1.5 0 0 1 1.5 1.5v3.2A6.3 6.3 0 0 1 13.7 22H11a6 6 0 0 1-5.2-3l-2.3-4a1.6 1.6 0 0 1 2.7-1.7L8 15V6.5a1.5 1.5 0 0 1 3 0V10h0V3Z"
            fill="#fbbf24"
            stroke="#1c1008"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'lightning':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M13.5 2L5 13.5h6L9.5 22 19 10.5h-6L13.5 2Z"
            fill="#38bdf8"
            stroke="#1c1008"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M12.5 5.5L8.2 12h4.2l-.9 5.5" fill="none" stroke="#fef9c3" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'tornado':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <ellipse cx="12" cy="5.5" rx="8.5" ry="2.6" fill="#cbd5e1" stroke="#1c1008" strokeWidth="1.7" />
          <ellipse cx="12.8" cy="10.2" rx="6.4" ry="2.1" fill="#e2e8f0" stroke="#1c1008" strokeWidth="1.7" />
          <ellipse cx="11.2" cy="14.6" rx="4.3" ry="1.7" fill="#cbd5e1" stroke="#1c1008" strokeWidth="1.7" />
          <path d="M9.5 17.8L12 22l2.5-4.2" fill="#94a3b8" stroke="#1c1008" strokeWidth="1.7" strokeLinejoin="round" />
        </svg>
      );
    case 'meteor':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M20.5 3.5L9 11l4 4 7.5-11.5Z"
            fill="#f97316"
            stroke="#1c1008"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="9.2" cy="14.8" r="5.5" fill="#7c2d12" stroke="#1c1008" strokeWidth="1.9" />
          <circle cx="8" cy="13.8" r="2.2" fill="#fde047" />
        </svg>
      );
    case 'gravity':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M6 4v8a6 6 0 0 0 12 0V4h-3.5v8a2.5 2.5 0 0 1-5 0V4H6Z"
            fill="#a855f7"
            stroke="#1c1008"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <rect x="6" y="4" width="3.5" height="3.2" fill="#e2e8f0" stroke="#1c1008" strokeWidth="1.4" />
          <rect x="14.5" y="4" width="3.5" height="3.2" fill="#e2e8f0" stroke="#1c1008" strokeWidth="1.4" />
        </svg>
      );
    case 'laser':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M3 12c2.2-4 5.4-6 9-6s6.8 2 9 6c-2.2 4-5.4 6-9 6s-6.8-2-9-6Z"
            fill="#7c4521"
            stroke="#1c1008"
            strokeWidth="1.8"
          />
          <circle cx="12" cy="12" r="3.6" fill="#ef4444" stroke="#1c1008" strokeWidth="1.5" />
          <circle cx="12" cy="12" r="1.4" fill="#fef08a" />
          <path d="M12 2v2.5M12 19.5V22M2 12h2M20 12h2" stroke="#ef4444" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'blizzard':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8"
            stroke="#1c1008"
            strokeWidth="3.6"
            strokeLinecap="round"
          />
          <path
            d="M12 2.5v19M3.8 7.2l16.4 9.6M20.2 7.2L3.8 16.8"
            stroke="#67e8f9"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="12" cy="12" r="2.8" fill="#ecfeff" stroke="#1c1008" strokeWidth="1.5" />
        </svg>
      );
    case 'trex':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            d="M4 17l3-4 2-6.5A3.5 3.5 0 0 1 12.4 4H19a2 2 0 0 1 2 2v3.5h-6.5l-.5 2h5.2a1.3 1.3 0 0 1 0 2.6h-5.8L12 18v3H9.5v-3.5L6.5 21H4v-4Z"
            fill="#22c55e"
            stroke="#1c1008"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
          <circle cx="13.5" cy="6.8" r="1.2" fill="#fef08a" />
        </svg>
      );
    case 'bees':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <ellipse cx="9.5" cy="8.5" rx="3.4" ry="2.2" fill="#f8fafc" stroke="#1c1008" strokeWidth="1.4" />
          <ellipse cx="14.5" cy="8.5" rx="3.4" ry="2.2" fill="#f8fafc" stroke="#1c1008" strokeWidth="1.4" />
          <ellipse cx="12" cy="14" rx="6.5" ry="4.5" fill="#facc15" stroke="#1c1008" strokeWidth="1.8" />
          <path d="M9.5 10v8M13.5 9.8v8.4" stroke="#1c1008" strokeWidth="2.1" />
        </svg>
      );
  }
}

export function QuakeIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M2 15h4l2.5-6 3 10 3-8 2.5 4H22"
        fill="none"
        stroke="#1c1008"
        strokeWidth="4.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M2 15h4l2.5-6 3 10 3-8 2.5 4H22"
        fill="none"
        stroke="#fb923c"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function SunMoonIcon({ isNight, className = 'w-5 h-5' }: { isNight: boolean; className?: string }) {
  if (isNight) {
    return (
      <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
        <path
          d="M19.5 14.5A7.5 7.5 0 0 1 9.5 4.5a7.5 7.5 0 1 0 10 10Z"
          fill="#fef08a"
          stroke="#1c1008"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="4.8" fill="#facc15" stroke="#1c1008" strokeWidth="1.8" />
      <path
        d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"
        stroke="#facc15"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function SoundIcon({ muted, className = 'w-5 h-5' }: { muted: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M4 9.5h4l5-4v13l-5-4H4v-5Z"
        fill="#fde68a"
        stroke="#1c1008"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {muted ? (
        <path d="M16.5 9l4 6M20.5 9l-4 6" stroke="#ef4444" strokeWidth="2.2" strokeLinecap="round" />
      ) : (
        <path
          d="M16.5 9.2a4 4 0 0 1 0 5.6M19 6.8a7.4 7.4 0 0 1 0 10.4"
          fill="none"
          stroke="#fde68a"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

export function PauseIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="6" y="5" width="4.5" height="14" rx="1.4" fill="#fde68a" stroke="#1c1008" strokeWidth="1.8" />
      <rect x="13.5" y="5" width="4.5" height="14" rx="1.4" fill="#fde68a" stroke="#1c1008" strokeWidth="1.8" />
    </svg>
  );
}

export function ResetIcon({ className = 'w-5 h-5' }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M4.5 12a7.5 7.5 0 1 1 2.2 5.3"
        fill="none"
        stroke="#fde68a"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M4.5 6.5v5.5H10" fill="none" stroke="#fde68a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
