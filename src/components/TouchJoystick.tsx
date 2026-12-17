import React, { useEffect, useRef, useState } from 'react';
import { JoystickInput } from '../game/types';

interface TouchJoystickProps {
  visible: boolean;
  onChange: (input: JoystickInput) => void;
}

export const TouchJoystick: React.FC<TouchJoystickProps> = ({ visible, onChange }) => {
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [dragState, setDragState] = useState<{
    active: boolean;
    originX: number;
    originY: number;
    knobX: number;
    knobY: number;
  }>({
    active: false,
    originX: 0,
    originY: 0,
    knobX: 0,
    knobY: 0,
  });

  const pointerIdRef = useRef<number | null>(null);
  const maxRadius = 46;

  useEffect(() => {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    const touchCapable = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setIsTouchDevice(Boolean(coarse || touchCapable));
  }, []);

  useEffect(() => {
    if (!visible && pointerIdRef.current !== null) {
      pointerIdRef.current = null;
      setDragState((prev) => ({ ...prev, active: false, knobX: 0, knobY: 0 }));
      onChange({ active: false, dx: 0, dy: 0 });
    }
  }, [visible, onChange]);

  if (!visible) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && !isTouchDevice) return;
    if (pointerIdRef.current !== null) return;

    setIsTouchDevice(true);
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    setDragState({
      active: true,
      originX: e.clientX,
      originY: e.clientY,
      knobX: 0,
      knobY: 0,
    });
    onChange({ active: true, dx: 0, dy: 0 });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    const rawDx = e.clientX - dragState.originX;
    const rawDy = e.clientY - dragState.originY;
    const dist = Math.hypot(rawDx, rawDy);
    const clamped = Math.min(maxRadius, dist);
    const angle = Math.atan2(rawDy, rawDx);
    const knobX = dist > 0 ? Math.cos(angle) * clamped : 0;
    const knobY = dist > 0 ? Math.sin(angle) * clamped : 0;

    setDragState((prev) => ({ ...prev, knobX, knobY }));
    onChange({
      active: true,
      dx: knobX / maxRadius,
      dy: knobY / maxRadius,
    });
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setDragState((prev) => ({ ...prev, active: false, knobX: 0, knobY: 0 }));
    onChange({ active: false, dx: 0, dy: 0 });
  };

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none"
      aria-hidden="true"
    >
      {/* Left-half touch capture zone so mobile players can thumb-steer effortlessly */}
      <div
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerEnd}
        className="pointer-events-auto absolute bottom-0 left-0 w-[55vw] h-[55vh] touch-none"
      />

      {/* Docked hint pad on touch devices when idle */}
      {isTouchDevice && !dragState.active && (
        <div
          className="absolute bottom-7 left-7 w-28 h-28 rounded-full border-4 border-[#FFFBEB]/60 bg-[#78350F]/25 flex items-center justify-center shadow-lg"
        >
          <div className="w-12 h-12 rounded-full bg-[#FFFBEB]/85 border-2 border-[#92400E]/40 shadow-md" />
        </div>
      )}

      {/* Floating active joystick */}
      {dragState.active && (
        <div
          style={{
            transform: `translate3d(${dragState.originX - 56}px, ${dragState.originY - 56}px, 0)`,
          }}
          className="absolute top-0 left-0 w-28 h-28 rounded-full border-4 border-[#FFFBEB]/80 bg-[#78350F]/35 flex items-center justify-center shadow-xl"
        >
          <div
            style={{
              transform: `translate3d(${dragState.knobX}px, ${dragState.knobY}px, 0)`,
            }}
            className="w-12 h-12 rounded-full bg-[#FACC15] border-3 border-[#FFFBEB] shadow-md"
          />
        </div>
      )}
    </div>
  );
};
