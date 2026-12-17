export type GamePhase = 'TITLE' | 'PLAYING' | 'PAUSED' | 'VICTORY';

export interface FieldSpec {
  level: number;
  name: string;
  halfWidth: number;
  halfDepth: number;
  spacing: number;
}

export interface HudSnapshot {
  phase: GamePhase;
  level: number;
  fieldName: string;
  harvestedCount: number;
  totalStalks: number;
  progressPct: number;
  muted: boolean;
  speedMph: number;
}

export interface JoystickInput {
  active: boolean;
  dx: number; // -1 (left) .. 1 (right)
  dy: number; // -1 (up/forward) .. 1 (down/reverse)
}
