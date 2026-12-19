import React, { useState } from 'react';
import { POWERS } from '../game/constants';
import { HudSnapshot, IslandType, PowerType } from '../game/types';
import {
  PauseIcon,
  PowerIcon,
  QuakeIcon,
  ResetIcon,
  SoundIcon,
  SunMoonIcon,
} from './PowerIcons';

interface GameHudProps {
  hud: HudSnapshot;
  onSpawnIslander: () => void;
  onSelectIsland: (island: IslandType) => void;
  onSelectPower: (power: PowerType) => void;
  onToggleDayNight: () => void;
  onTriggerEarthquake: () => void;
  onResetIsland: () => void;
  onToggleMute: () => void;
  onPause: () => void;
}

export function GameHud({
  hud,
  onSpawnIslander,
  onSelectIsland,
  onSelectPower,
  onToggleDayNight,
  onTriggerEarthquake,
  onResetIsland,
  onToggleMute,
  onPause,
}: GameHudProps) {
  const [dockOpen, setDockOpen] = useState(true);
  const currentPowerMeta = POWERS.find((p) => p.id === hud.power) ?? POWERS[0];

  return (
    <div className="game-hud pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Perimeter Clusters */}
      <div className="hud-header flex flex-wrap items-start justify-between gap-2">
        {/* Top-Left Cluster: Population + Spawn + Island Switcher */}
        <div className="pointer-events-auto tiki-panel flex flex-wrap items-center gap-2 rounded-xl px-3 py-2">
          {/* Population readout */}
          <div className="flex items-baseline gap-2 pr-1">
            <span
              className="font-display tiki-text-stroke text-2xl font-bold leading-none text-[#fde047] tabular-nums"
              data-testid="population-count"
            >
              {hud.population}
            </span>
            <span className="population-label text-[11px] font-bold tracking-wider text-[#f3d9b1] uppercase">
              Insulaires
            </span>
          </div>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onSpawnIslander();
            }}
            aria-label="Ajouter un insulaire"
            className="tiki-btn cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap text-[#fff7e6] focus-visible:outline-2 focus-visible:outline-[#fde047]"
          >
            +1 Insulaire
          </button>

          <div className="hidden h-5 w-px bg-[#784928] sm:block" aria-hidden="true" />

          {/* Island Segmented Selector */}
          <div className="flex items-center gap-1" role="group" aria-label="Sélecteur d'île">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectIsland('sand');
              }}
              aria-pressed={hud.island === 'sand'}
              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                hud.island === 'sand' ? 'tiki-btn-active' : 'tiki-btn text-[#f5deb3]'
              }`}
            >
              Île de Sable
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onSelectIsland('volcano');
              }}
              aria-pressed={hud.island === 'volcano'}
              className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap ${
                hud.island === 'volcano' ? 'tiki-btn-active' : 'tiki-btn text-[#f5deb3]'
              }`}
            >
              Île du Volcan
            </button>
          </div>
        </div>

        {/* Top-Right Cluster: Day/Night + Mute + Pause + Reset */}
        <div className="pointer-events-auto tiki-panel flex items-center gap-1.5 rounded-xl px-2 py-1.5">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleDayNight();
            }}
            aria-label={hud.isNight ? 'Passer au Jour' : 'Passer à la Nuit'}
            title={hud.isNight ? 'Jour' : 'Nuit'}
            className="tiki-btn flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold whitespace-nowrap text-[#fff7e6]"
          >
            <SunMoonIcon isNight={hud.isNight} className="h-4 w-4 shrink-0" />
            <span className="hidden sm:inline">{hud.isNight ? 'Nuit' : 'Jour'}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={hud.muted ? 'Activer le son' : 'Couper le son'}
            title="Son (M)"
            className="tiki-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg"
          >
            <SoundIcon muted={hud.muted} className="h-4 w-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetIsland();
            }}
            aria-label="Réinitialiser l'île"
            title="Réinitialiser (R)"
            className="tiki-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg"
          >
            <ResetIcon className="h-4 w-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            aria-label="Mettre en pause"
            title="Pause (P)"
            className="tiki-btn flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg"
          >
            <PauseIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Bottom Retractable Divine Powers Dock */}
      <div className="flex flex-col items-center gap-1.5">
        {/* Contextual single-line active power / world event clue */}
        <div
          className="power-hint text-center text-xs font-semibold text-[#fff8eb]"
          style={{ textShadow: '0 2px 4px rgba(12, 18, 28, 0.95)' }}
          data-testid="active-power-hint"
        >
          <span className={dockOpen ? 'power-tip' : 'power-help'}>
            <span className="font-display text-sm text-[#fde047]">{currentPowerMeta.label}</span>
            <span className="mx-1.5 opacity-70">·</span>
            <span>{currentPowerMeta.shortHint}</span>
          </span>
          {hud.zeroGravity && (
            <>
              <span className="event-divider mx-1.5 opacity-70">·</span>
              <span className="text-[#d8b4fe]">Gravité Zéro active</span>
            </>
          )}
          {hud.heatwave && (
            <>
              <span className="event-divider mx-1.5 opacity-70">·</span>
              <span className="text-[#fdba74]">Canicule !</span>
            </>
          )}
          {hud.erupting && (
            <>
              <span className="event-divider mx-1.5 opacity-70">·</span>
              <span className="text-[#fca5a5]">Éruption volcanique !</span>
            </>
          )}
        </div>

        {/* Dock toggle handle + main bar */}
        <div className="power-dock pointer-events-auto flex max-w-full flex-col items-center">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setDockOpen((o) => !o);
            }}
            aria-expanded={dockOpen}
            aria-label={dockOpen ? 'Réduire la barre de pouvoirs' : 'Ouvrir la barre de pouvoirs'}
            className="mb-[-2px] cursor-pointer rounded-t-lg border-2 border-b-0 border-[#1c1008] bg-[#4a2b17] px-3.5 py-0.5 text-[11px] font-bold tracking-wide text-[#f3d9b1] hover:bg-[#613920]"
          >
            {dockOpen ? 'Masquer pouvoirs' : 'Pouvoirs divins'}
          </button>

          {dockOpen && (
            <div className="power-list tiki-panel flex max-w-[96vw] items-center gap-1.5 overflow-x-auto rounded-2xl px-2.5 py-2">
              {POWERS.map((p) => {
                const active = hud.power === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onSelectPower(p.id);
                    }}
                    aria-pressed={active}
                    aria-label={`Pouvoir ${p.label} (touche ${p.hotkey})`}
                    title={`${p.label} [${p.hotkey}] — ${p.shortHint}`}
                    className={`relative flex min-w-[54px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 ${
                      active ? 'tiki-btn-active scale-105' : 'tiki-btn text-[#fff4de]'
                    }`}
                  >
                    <span className="absolute top-0.5 right-1 text-[9px] font-bold opacity-70 tabular-nums">
                      {p.hotkey}
                    </span>
                    <PowerIcon power={p.id} className="h-5 w-5 sm:h-6 sm:w-6" />
                    <span className="text-[10px] font-bold leading-tight whitespace-nowrap">
                      {p.label}
                    </span>
                  </button>
                );
              })}

              <div className="mx-0.5 h-10 w-px shrink-0 bg-[#784928]" aria-hidden="true" />

              {/* Dedicated Earthquake button */}
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onTriggerEarthquake();
                }}
                aria-label="Déclencher un séisme (touche E)"
                title="Séisme [E] — Secoue toute l'île"
                className="tiki-btn flex min-w-[56px] shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-2 py-1.5 text-[#fed7aa]"
              >
                <QuakeIcon className="h-5 w-5 sm:h-6 sm:w-6" />
                <span className="text-[10px] font-bold leading-tight whitespace-nowrap">
                  Séisme
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
