import React, { useEffect, useRef } from 'react';
import { ArrowRight, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { HudSnapshot } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  onResume: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onTitle: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  hud,
  onResume,
  onRestart,
  onToggleMute,
  onTitle,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1E293B]/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="w-full max-w-md bg-[#FFFBEB] border-4 border-[#78350F] rounded-3xl shadow-[0_10px_0_#78350F] p-6 text-[#78350F]"
      >
        <div className="flex items-center justify-between gap-4 pb-4 border-b-2 border-[#FDE68A]">
          <div>
            <h2 id="pause-title" className="text-2xl font-black">
              Paused
            </h2>
            <p className="text-xs font-bold text-[#92400E] tabular-nums">
              Field {hud.level} · {hud.fieldName} · {hud.progressPct}% Harvested
            </p>
          </div>
          <button
            type="button"
            onClick={onToggleMute}
            className="cursor-pointer flex items-center gap-1.5 rounded-xl border-2 border-[#78350F] bg-[#FEF3C7] hover:bg-[#FDE68A] px-3 py-2 text-xs font-extrabold whitespace-nowrap"
          >
            {hud.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            <span>{hud.muted ? 'Sound Off' : 'Sound On'}</span>
          </button>
        </div>

        <p className="mt-4 text-sm font-semibold text-[#92400E]">
          Use W/S or Up/Down to drive and reverse, and A/D or Left/Right to steer.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onRestart}
              className="cursor-pointer min-h-[44px] flex items-center gap-1.5 px-4 py-2 rounded-xl border-2 border-[#78350F] bg-[#FEF3C7] hover:bg-[#FDE68A] font-extrabold text-sm whitespace-nowrap"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Restart</span>
            </button>
            <button
              type="button"
              onClick={onTitle}
              className="cursor-pointer min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#78350F] bg-[#FFFBEB] hover:bg-[#FEF3C7] font-extrabold text-sm whitespace-nowrap"
            >
              Title Screen
            </button>
          </div>

          <button
            type="button"
            onClick={onResume}
            className="cursor-pointer min-h-[44px] px-6 py-2.5 rounded-2xl bg-[#16A34A] hover:bg-[#22C55E] text-[#FFFBEB] font-extrabold text-base border-2 border-[#14532D] shadow-[0_4px_0_#14532D] active:translate-y-[2px] active:shadow-[0_2px_0_#14532D] transition-all whitespace-nowrap"
          >
            Resume
          </button>
        </div>
      </div>
    </div>
  );
};

interface VictoryModalProps {
  hud: HudSnapshot;
  onNextField: () => void;
  onReplay: () => void;
}

const CONFETTI_PALETTE = ['#FBBF24', '#EF4444', '#22C55E', '#38BDF8', '#F97316', '#FFFBEB'];

export const VictoryModal: React.FC<VictoryModalProps> = ({
  hud,
  onNextField,
  onReplay,
}) => {
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w;
    canvas.height = h;

    const pieces = Array.from({ length: 140 }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft ? w * 0.22 : w * 0.78,
        y: h * 0.62,
        vx: (fromLeft ? 1 : -1) * (90 + Math.random() * 280) + (Math.random() - 0.5) * 140,
        vy: -260 - Math.random() * 340,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 11,
        rw: 8 + Math.random() * 6,
        rh: 5 + Math.random() * 4,
        color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
        life: 4.5 + Math.random() * 1.5,
      };
    });

    let raf = 0;
    let last = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let alive = false;
      for (const p of pieces) {
        if (p.life <= 0) continue;
        alive = true;
        p.life -= dt;
        p.vy += 430 * dt;
        p.vx *= Math.exp(-0.8 * dt);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vrot * dt;

        ctx.save();
        ctx.globalAlpha = Math.min(1, p.life);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.rw * 0.5, -p.rh * 0.5, p.rw, p.rh);
        ctx.restore();
      }

      if (alive) {
        raf = requestAnimationFrame(step);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1E293B]/35 p-4">
      <canvas
        ref={confettiCanvasRef}
        className="fixed inset-0 pointer-events-none"
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        className="relative z-10 w-full max-w-md bg-[#FFFBEB] border-4 border-[#78350F] rounded-3xl shadow-[0_12px_0_#78350F] p-6 text-center text-[#78350F]"
      >
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FEF08A] border-2 border-[#D97706] flex items-center justify-center mb-3">
          <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true">
            <ellipse cx="16" cy="18" rx="9" ry="11" fill="#5CA634" />
            <ellipse cx="16" cy="13" rx="6.5" ry="10" fill="#FACC15" stroke="#B45309" strokeWidth="2" />
            <circle cx="14" cy="10" r="1.5" fill="#FEF9C3" />
            <circle cx="17" cy="15" r="1.5" fill="#FEF9C3" />
          </svg>
        </div>

        <h2 id="victory-title" className="text-3xl font-black text-[#DC2626] tracking-tight">
          100% Harvested!
        </h2>
        <p className="mt-1.5 text-sm font-bold text-[#92400E] tabular-nums">
          Field {hud.level} · {hud.fieldName} · {hud.totalStalks.toLocaleString()} stalks cut
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3">
          <button
            type="button"
            onClick={onReplay}
            className="cursor-pointer min-h-[46px] flex items-center justify-center gap-2 px-5 py-2.5 rounded-2xl border-2 border-[#78350F] bg-[#FEF3C7] hover:bg-[#FDE68A] text-[#78350F] font-extrabold text-base transition-all whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            onClick={onNextField}
            className="cursor-pointer min-h-[46px] flex items-center justify-center gap-2 px-6 py-2.5 rounded-2xl border-2 border-[#14532D] bg-[#16A34A] hover:bg-[#22C55E] text-[#FFFBEB] font-extrabold text-base shadow-[0_4px_0_#14532D] active:translate-y-[2px] active:shadow-[0_2px_0_#14532D] transition-all whitespace-nowrap"
          >
            <span>Next Bigger Field</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
