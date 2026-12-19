import React from 'react';

interface TitleOverlayProps {
  onStart: () => void;
  graphics: React.ReactNode;
}

export function TitleOverlay({ onStart, graphics }: TitleOverlayProps) {
  return (
    <div className="title-screen pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-4 pt-8 pb-5 sm:pt-10">
      {/* Upper sky negative-space carved Tiki title lockup + single primary Start CTA */}
      <div className="flex flex-col items-center gap-5 pt-2 sm:pt-4">
        <svg
          viewBox="0 0 560 156"
          className="h-auto w-[min(90vw,500px)] drop-shadow-[0_7px_0_rgba(24,12,4,0.68)]"
          role="img"
          aria-label="Atollmighty — Sandbox Divin 2D"
        >
          {/* Carved wooden totem banner plaque */}
          <path
            d="M48 26 L512 20 L534 78 L508 134 L52 138 L26 80 Z"
            fill="#5c3317"
            stroke="#1c1008"
            strokeWidth="7"
            strokeLinejoin="round"
          />
          <path
            d="M58 36 L502 31 L520 78 L498 122 L62 126 L40 80 Z"
            fill="#7c4521"
            stroke="#3a1e0c"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Corner tribal rivets */}
          <circle cx="64" cy="52" r="5" fill="#d97706" stroke="#1c1008" strokeWidth="2.5" />
          <circle cx="496" cy="48" r="5" fill="#d97706" stroke="#1c1008" strokeWidth="2.5" />
          <circle cx="66" cy="110" r="5" fill="#d97706" stroke="#1c1008" strokeWidth="2.5" />
          <circle cx="494" cy="108" r="5" fill="#d97706" stroke="#1c1008" strokeWidth="2.5" />

          {/* Small Tiki mask crest perched on top center */}
          <g transform="translate(280, 22)">
            <rect x="-18" y="-20" width="36" height="32" rx="6" fill="#9a5b2f" stroke="#1c1008" strokeWidth="4" />
            <circle cx="-7" cy="-6" r="4" fill="#fef08a" stroke="#1c1008" strokeWidth="2" />
            <circle cx="7" cy="-6" r="4" fill="#fef08a" stroke="#1c1008" strokeWidth="2" />
            <rect x="-9" y="3" width="18" height="5" rx="2" fill="#1c1008" />
          </g>

          {/* Main Display Wordmark */}
          <text
            x="280"
            y="95"
            textAnchor="middle"
            fontFamily="Fredoka, system-ui, sans-serif"
            fontWeight="700"
            fontSize="59"
            textLength="406"
            lengthAdjust="spacingAndGlyphs"
            letterSpacing="2"
            fill="#fde047"
            stroke="#1c1008"
            strokeWidth="10"
            paintOrder="stroke fill"
          >
            ATOLLMIGHTY
          </text>

          {/* Compact subtitle */}
          <text
            x="280"
            y="121"
            textAnchor="middle"
            fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
            fontWeight="700"
            fontSize="14"
            letterSpacing="4"
            fill="#fef3c7"
          >
            SANDBOX DIVIN 2D
          </text>
        </svg>

        <button
          type="button"
          data-start="true"
          onClick={(e) => {
            e.currentTarget.blur();
            onStart();
          }}
          className="pointer-events-auto font-display tiki-btn-active cursor-pointer rounded-xl px-10 py-3.5 text-2xl font-bold tracking-wide text-[#1c1008] transition-transform hover:scale-105 focus-visible:outline-3 focus-visible:outline-[#fef08a]"
        >
          Jouer
        </button>
      </div>

      <div className="flex w-full flex-col items-center gap-4">
        {graphics}
        <p
          className="text-center text-xs font-semibold tracking-wide text-[#fff8eb] sm:text-sm"
          style={{ textShadow: '0 2px 4px rgba(10, 18, 28, 0.92)' }}
        >
          Glissez pour lancer ·{' '}
          <span className="pointer-coarse:hidden">Double-cliquez pour écraser</span>
          <span className="hidden pointer-coarse:inline">Touchez deux fois pour écraser</span>
          {' '}· Fusionnez les nuages pour créer un orage
          <span className="pointer-coarse:hidden"> · 1 à 9 pour les pouvoirs · Espace pour jouer</span>
        </p>
      </div>
    </div>
  );
}
