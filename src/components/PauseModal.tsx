import React from 'react';
import { HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  graphics: React.ReactNode;
  onResume: () => void;
  onReset: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({ hud, graphics, onResume, onReset, onReturnTitle }: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d1824]/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Jeu en pause"
    >
      <div className="pause-panel tiki-panel flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl p-6 text-center">
        <h2 className="font-display tiki-text-stroke text-3xl font-bold text-[#fde047]">
          Pause
        </h2>

        <div className="grid w-full grid-cols-2 gap-3 rounded-xl bg-[#27150b] p-3 text-sm">
          <div>
            <div className="text-[11px] font-bold tracking-wider text-[#d6b385] uppercase">
              Insulaires
            </div>
            <div className="font-display text-2xl font-bold text-[#fff8eb] tabular-nums">
              {hud.population}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-bold tracking-wider text-[#d6b385] uppercase">
              Île active
            </div>
            <div className="font-display text-lg font-bold text-[#fff8eb]">
              {hud.island === 'sand' ? 'Sable' : 'Volcan'}
            </div>
          </div>
        </div>

        {graphics}
        <div className="flex w-full flex-col gap-2.5">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onResume();
            }}
            className="font-display tiki-btn-active w-full cursor-pointer rounded-xl py-2.5 text-lg font-bold text-[#1c1008]"
          >
            Reprendre
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReset();
              onResume();
            }}
            className="tiki-btn w-full cursor-pointer rounded-xl py-2.5 text-sm font-bold text-[#fff7e6]"
          >
            Réinitialiser l&apos;île
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onReturnTitle();
            }}
            className="tiki-btn w-full cursor-pointer rounded-xl py-2.5 text-sm font-bold text-[#f3d9b1]"
          >
            Écran Titre
          </button>
        </div>
      </div>
    </div>
  );
}
