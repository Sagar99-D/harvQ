import React from 'react';
import { Pause, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface GameHudProps {
  hud: HudSnapshot;
  onTogglePause: () => void;
  onToggleMute: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  onTogglePause,
  onToggleMute,
}) => {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-3 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        {/* Top-Left: Field Progress Bar */}
        <div className="pointer-events-auto bg-[#FFFBEB] border-2 border-[#78350F] rounded-2xl px-4 py-2.5 shadow-[0_4px_0_#78350F] min-w-[210px] sm:min-w-[260px]">
          <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-extrabold text-[#78350F]">
            <span className="truncate">
              Field {hud.level} · {hud.fieldName}
            </span>
            <span className="tabular-nums text-[#B45309] shrink-0">
              {hud.progressPct}%
            </span>
          </div>
          <div className="mt-1.5 h-3.5 w-full rounded-full bg-[#FDE68A] border border-[#D97706]/40 overflow-hidden">
            <div
              className="h-full bg-[#F59E0B] transition-all duration-150"
              style={{ width: `${hud.progressPct}%` }}
            />
          </div>
        </div>

        {/* Top-Right: Audio & Pause Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={hud.muted ? 'Unmute sound' : 'Mute sound'}
            className="pointer-events-auto cursor-pointer rounded-2xl border-2 border-[#78350F] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#78350F] p-2.5 shadow-[0_4px_0_#78350F] active:translate-y-[2px] active:shadow-[0_2px_0_#78350F] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#78350F]"
          >
            {hud.muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={onTogglePause}
            aria-label="Pause game"
            className="pointer-events-auto cursor-pointer rounded-2xl border-2 border-[#78350F] bg-[#FFFBEB] hover:bg-[#FEF3C7] text-[#78350F] p-2.5 shadow-[0_4px_0_#78350F] active:translate-y-[2px] active:shadow-[0_2px_0_#78350F] transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#78350F]"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>
    </div>
  );
};
