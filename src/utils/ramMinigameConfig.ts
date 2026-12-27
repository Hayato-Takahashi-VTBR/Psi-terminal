export const RAM_MINIGAME_COLLECTION = 'system_config';
export const RAM_MINIGAME_DOC_ID = 'ram_minigame';

export interface RamMinigameConfig {
  enabled: boolean;
  minSolvedToTrigger: number;
  cooldownSec: number;
  escalationStartTier2: number;
  escalationStartTier3: number;
  difficultyScale: number; // 0.6 to 1.6 multiplier for spawn speed & drain rate
  durationBonusSec: number; // -4 to +10 seconds adjustment
  triggerOnOpenUnsolved: boolean;
  triggerOnSolve: boolean;
  customPopupTitles: string[];
}

export const DEFAULT_RAM_MINIGAME_CONFIG: RamMinigameConfig = {
  enabled: true,
  minSolvedToTrigger: 2,
  cooldownSec: 22,
  escalationStartTier2: 3,
  escalationStartTier3: 5,
  difficultyScale: 1.0,
  durationBonusSec: 0,
  triggerOnOpenUnsolved: true,
  triggerOnSolve: true,
  customPopupTitles: [],
};

const clampNum = (val: unknown, min: number, max: number, fallback: number): number => {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
};

export const mergeRamMinigameConfig = (raw: unknown): RamMinigameConfig => {
  const base = DEFAULT_RAM_MINIGAME_CONFIG;
  if (!raw || typeof raw !== 'object') return base;
  const data = raw as Partial<RamMinigameConfig>;

  const tier2 = Math.round(clampNum(data.escalationStartTier2, 2, 15, base.escalationStartTier2));
  const tier3 = Math.max(
    tier2 + 1,
    Math.round(clampNum(data.escalationStartTier3, 3, 25, base.escalationStartTier3))
  );

  const customTitles = Array.isArray(data.customPopupTitles)
    ? data.customPopupTitles
        .map((t) => (typeof t === 'string' ? t.trim().slice(0, 32).toUpperCase() : ''))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  return {
    enabled: typeof data.enabled === 'boolean' ? data.enabled : base.enabled,
    minSolvedToTrigger: Math.round(clampNum(data.minSolvedToTrigger, 1, 12, base.minSolvedToTrigger)),
    cooldownSec: Math.round(clampNum(data.cooldownSec, 5, 180, base.cooldownSec)),
    escalationStartTier2: tier2,
    escalationStartTier3: tier3,
    difficultyScale: Number(clampNum(data.difficultyScale, 0.6, 1.6, base.difficultyScale).toFixed(2)),
    durationBonusSec: Math.round(clampNum(data.durationBonusSec, -4, 10, base.durationBonusSec)),
    triggerOnOpenUnsolved:
      typeof data.triggerOnOpenUnsolved === 'boolean'
        ? data.triggerOnOpenUnsolved
        : base.triggerOnOpenUnsolved,
    triggerOnSolve:
      typeof data.triggerOnSolve === 'boolean' ? data.triggerOnSolve : base.triggerOnSolve,
    customPopupTitles: customTitles,
  };
};
