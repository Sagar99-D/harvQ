import { useCallback, useEffect, useRef, useState } from 'react';
import { Play, Volume2, VolumeX } from 'lucide-react';
import { GameHud } from './components/GameHud';
import { PauseModal, VictoryModal } from './components/Modals';
import { TitleLockup } from './components/TitleLockup';
import { TouchJoystick } from './components/TouchJoystick';
import { HarvestDrive3DEngine } from './game/engine';
import { HudSnapshot, JoystickInput } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<HarvestDrive3DEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    phase: 'TITLE',
    level: 1,
    fieldName: 'Sunny Hollow',
    harvestedCount: 0,
    totalStalks: 1,
    progressPct: 0,
    muted: false,
    speedMph: 0,
  });

  const handleHudUpdate = useCallback((snapshot: HudSnapshot) => {
    setHud(snapshot);
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const savedMuted = (() => {
      try {
        return localStorage.getItem('harvest_drive_muted') === '1';
      } catch {
        return false;
      }
    })();

    const engine = new HarvestDrive3DEngine(container, handleHudUpdate, savedMuted);
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleHudUpdate]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const engine = engineRef.current;
      if (!engine) return;

      if (hud.phase === 'TITLE' && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        engine.startGame();
      } else if (e.code === 'Escape') {
        if (hud.phase === 'PLAYING') {
          engine.setPhase('PAUSED');
        } else if (hud.phase === 'PAUSED') {
          engine.setPhase('PLAYING');
        }
      } else if (e.code === 'KeyM') {
        const nextMuted = engine.toggleMute();
        try {
          localStorage.setItem('harvest_drive_muted', nextMuted ? '1' : '0');
        } catch {
          // Ignore storage errors
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hud.phase]);

  const handleJoystick = useCallback((input: JoystickInput) => {
    engineRef.current?.setJoystick(input);
  }, []);

  const handleToggleMute = () => {
    const nextMuted = engineRef.current?.toggleMute() ?? false;
    try {
      localStorage.setItem('harvest_drive_muted', nextMuted ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  };

  const handleTogglePause = () => {
    if (hud.phase === 'PLAYING') {
      engineRef.current?.setPhase('PAUSED');
    } else if (hud.phase === 'PAUSED') {
      engineRef.current?.setPhase('PLAYING');
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#87CEFA]">
      {/* Isolated Three.js WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full touch-none" />

      {/* Title Screen */}
      {hud.phase === 'TITLE' && (
        <div className="fixed inset-0 z-20 flex flex-col items-center justify-between p-6 pointer-events-none">
          <div className="w-full flex justify-end">
            <button
              type="button"
              onClick={handleToggleMute}
              aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
              className="pointer-events-auto cursor-pointer rounded-2xl border-2 border-[#78350F] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#78350F] p-2.5 shadow-[0_4px_0_#78350F] transition-all"
            >
              {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
          </div>

          <div className="flex flex-col items-center text-center max-w-xl w-full pointer-events-auto">
            <TitleLockup />

            <p className="mt-3 px-4 py-1.5 rounded-xl bg-[#FFFBEB]/95 border-2 border-[#78350F] text-sm sm:text-base font-bold text-[#78350F] shadow-sm">
              Steer through golden cornfields under open skies — no timer, no obstacles, pure harvest.
            </p>

            <button
              type="button"
              onClick={() => engineRef.current?.startGame()}
              className="mt-6 cursor-pointer flex items-center gap-2.5 px-9 py-4 rounded-2xl bg-[#DC2626] hover:bg-[#EF4444] text-[#FFFBEB] font-black text-xl border-3 border-[#7F1D1D] shadow-[0_6px_0_#7F1D1D] active:translate-y-[3px] active:shadow-[0_3px_0_#7F1D1D] transition-all whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#FFFBEB]"
            >
              <Play className="w-6 h-6 fill-current" />
              <span>Start Harvest</span>
            </button>
          </div>

          <div className="bg-[#FFFBEB]/95 border-2 border-[#78350F] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold text-[#78350F] text-center shadow-sm">
            W/S or ↑/↓ Drive · A/D or ←/→ Steer · Touch Joystick on Mobile · Esc Pause
          </div>
        </div>
      )}

      {/* Minimal Playing HUD */}
      {hud.phase !== 'TITLE' && (
        <GameHud
          hud={hud}
          onTogglePause={handleTogglePause}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* On-Screen Mobile Joystick */}
      <TouchJoystick visible={hud.phase === 'PLAYING'} onChange={handleJoystick} />

      {/* Pause Modal */}
      {hud.phase === 'PAUSED' && (
        <PauseModal
          hud={hud}
          onResume={() => engineRef.current?.setPhase('PLAYING')}
          onRestart={() => engineRef.current?.restartLevel()}
          onToggleMute={handleToggleMute}
          onTitle={() => engineRef.current?.setPhase('TITLE')}
        />
      )}

      {/* Victory Modal */}
      {hud.phase === 'VICTORY' && (
        <VictoryModal
          hud={hud}
          onNextField={() => engineRef.current?.nextLevel()}
          onReplay={() => engineRef.current?.restartLevel()}
        />
      )}
    </main>
  );
}
