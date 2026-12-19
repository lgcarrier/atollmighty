import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { GameHud } from './components/GameHud';
import { PauseModal } from './components/PauseModal';
import { TitleOverlay } from './components/TitleOverlay';
import { WaterSetting } from './components/WaterSetting';
import { POWERS } from './game/constants';
import { Engine } from './game/Engine';
import { saveWaterPreference, type WaterState } from './game/rendering/water';
import { GameMode, HudSnapshot, IslandType, PowerType } from './game/types';

function getInitialMode(): GameMode {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      return 'playing';
    }
  }
  return 'title';
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const [water, setWater] = useState<WaterState>({
    requested: 'canvas',
    backend: 'canvas',
    status: 'ready',
  });

  const [hud, setHud] = useState<HudSnapshot>(() => ({
    mode: getInitialMode(),
    population: 5,
    island: 'sand',
    power: 'hand',
    isNight: false,
    zeroGravity: false,
    muted: false,
    frozenOcean: false,
    heatwave: false,
    erupting: false,
    sacrifices: 0,
  }));

  // Apply the initial graphics preference before the switch is painted.
  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const initialMode = getInitialMode();
    const engine = new Engine(canvas, initialMode, setHud, setWater);
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => {
    engineRef.current?.audio.unlock();
    engineRef.current?.setMode('playing');
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.setMode('paused');
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.setMode('playing');
  }, []);

  const handleReturnTitle = useCallback(() => {
    engineRef.current?.setMode('title');
  }, []);

  const handleSpawnIslander = useCallback(() => {
    engineRef.current?.spawnIslander();
  }, []);

  const handleSelectIsland = useCallback((island: IslandType) => {
    engineRef.current?.setIsland(island);
  }, []);

  const handleSelectPower = useCallback((power: PowerType) => {
    engineRef.current?.setPower(power);
  }, []);

  const handleToggleDayNight = useCallback(() => {
    engineRef.current?.toggleDayNight();
  }, []);

  const handleTriggerEarthquake = useCallback(() => {
    engineRef.current?.triggerEarthquake();
  }, []);

  const handleResetIsland = useCallback(() => {
    engineRef.current?.resetIsland();
  }, []);

  const handleToggleMute = useCallback(() => {
    engineRef.current?.toggleMute();
  }, []);

  // Global keyboard shortcuts (Title Enter/Space, Pause Esc/P, Powers 1-9, E quake, M mute, R reset)
  const modeRef = useRef(hud.mode);
  modeRef.current = hud.mode;

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const mode = modeRef.current;

      if (mode === 'title') {
        if ((e.key === 'Enter' || e.key === ' ') && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        e.preventDefault();
        if (mode === 'playing') handlePause();
        else if (mode === 'paused') handleResume();
        return;
      }

      if (mode !== 'playing') return;

      const lower = e.key.toLowerCase();
      if (lower === 'm') {
        handleToggleMute();
      } else if (lower === 'r') {
        handleResetIsland();
      } else if (lower === 'e') {
        handleTriggerEarthquake();
      } else {
        const idx = Number.parseInt(e.key, 10) - 1;
        if (idx >= 0 && idx < POWERS.length) {
          handleSelectPower(POWERS[idx].id);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    handleStart,
    handlePause,
    handleResume,
    handleToggleMute,
    handleResetIsland,
    handleTriggerEarthquake,
    handleSelectPower,
  ]);

  const graphics = (
    <WaterSetting
      state={water}
      onChange={(enabled) => {
        engineRef.current?.setEnhancedWater(enabled);
        saveWaterPreference(enabled);
      }}
    />
  );

  const cursorClass =
    hud.mode !== 'playing'
      ? 'cursor-default'
      : hud.power === 'hand'
        ? 'cursor-grab active:cursor-grabbing'
        : 'cursor-crosshair';

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#182c38]">
      {/* Isolated live Canvas 2D mount */}
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        aria-label="Aire de jeu Atollmighty"
        className={`block h-full w-full ${cursorClass}`}
      />

      {hud.mode === 'title' && <TitleOverlay onStart={handleStart} graphics={graphics} />}

      {hud.mode === 'playing' && (
        <GameHud
          hud={hud}
          onSpawnIslander={handleSpawnIslander}
          onSelectIsland={handleSelectIsland}
          onSelectPower={handleSelectPower}
          onToggleDayNight={handleToggleDayNight}
          onTriggerEarthquake={handleTriggerEarthquake}
          onResetIsland={handleResetIsland}
          onToggleMute={handleToggleMute}
          onPause={handlePause}
        />
      )}

      {hud.mode === 'paused' && (
        <PauseModal
          hud={hud}
          graphics={graphics}
          onResume={handleResume}
          onReset={handleResetIsland}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
