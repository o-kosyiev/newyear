import { KURT_SECRET_LEVEL_ID, TOTAL_LEVELS } from './levels';
import type { CharacterId, LevelId } from './types';

const STORAGE_KEY = 'nichna_misiya_2027_progress_v1';

export interface PersistedProgress {
  maxUnlockedLevel: LevelId;
  selectedCharacter: CharacterId;
  selectedLevel: LevelId;
  muted: boolean;
}

const DEFAULT_PROGRESS: PersistedProgress = {
  maxUnlockedLevel: 1,
  selectedCharacter: 'murka',
  selectedLevel: 1,
  muted: false,
};

function clampLevel(val: unknown, maxAllowed: LevelId = TOTAL_LEVELS as LevelId): LevelId {
  const num = typeof val === 'number' ? Math.round(val) : 1;
  if (num < 1) return 1;
  if (num > maxAllowed) return maxAllowed;
  return num as LevelId;
}

export function hasUrlUnlockOverride(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    const unlock = params.get('unlock');
    return unlock === '1' || unlock === 'all' || unlock === 'true';
  } catch {
    return false;
  }
}

function checkUrlReset(): void {
  if (typeof window === 'undefined') return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('reset') === '1') {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted browsing modes
  }
}

function clampSelectedLevel(val: unknown, maxAllowed: LevelId, char: CharacterId): LevelId {
  if (val === KURT_SECRET_LEVEL_ID && char === 'kurt') {
    return KURT_SECRET_LEVEL_ID;
  }
  return clampLevel(val, maxAllowed);
}

function readRawStored(): PersistedProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_PROGRESS };
  checkUrlReset();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    const maxUnlockedLevel = clampLevel(parsed.maxUnlockedLevel, TOTAL_LEVELS as LevelId);
    const selectedCharacter: CharacterId =
      parsed.selectedCharacter === 'kurt' ? 'kurt' : 'murka';
    const selectedLevel = clampSelectedLevel(
      parsed.selectedLevel,
      maxUnlockedLevel,
      selectedCharacter,
    );
    const muted = Boolean(parsed.muted);
    return {
      maxUnlockedLevel,
      selectedCharacter,
      selectedLevel,
      muted,
    };
  } catch {
    return { ...DEFAULT_PROGRESS };
  }
}

export function loadProgress(): PersistedProgress {
  const base = readRawStored();
  if (hasUrlUnlockOverride()) {
    return {
      ...base,
      maxUnlockedLevel: TOTAL_LEVELS as LevelId,
    };
  }
  return base;
}

export function saveProgress(patch: Partial<PersistedProgress>): PersistedProgress {
  const currentStored = readRawStored();
  const nextMaxUnlocked =
    patch.maxUnlockedLevel !== undefined
      ? (Math.max(
          currentStored.maxUnlockedLevel,
          clampLevel(patch.maxUnlockedLevel),
        ) as LevelId)
      : currentStored.maxUnlockedLevel;

  const effectiveMax = hasUrlUnlockOverride() ? (TOTAL_LEVELS as LevelId) : nextMaxUnlocked;

  const nextSelectedChar: CharacterId =
    patch.selectedCharacter !== undefined
      ? patch.selectedCharacter
      : currentStored.selectedCharacter;

  const nextSelectedLevel =
    patch.selectedLevel !== undefined
      ? clampSelectedLevel(patch.selectedLevel, effectiveMax, nextSelectedChar)
      : clampSelectedLevel(currentStored.selectedLevel, effectiveMax, nextSelectedChar);

  const nextMuted = patch.muted !== undefined ? patch.muted : currentStored.muted;

  const toStore: PersistedProgress = {
    maxUnlockedLevel: nextMaxUnlocked,
    selectedCharacter: nextSelectedChar,
    selectedLevel: clampSelectedLevel(nextSelectedLevel, nextMaxUnlocked, nextSelectedChar),
    muted: nextMuted,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
    } catch {
      // Ignore quota / private browsing restrictions
    }
  }

  return {
    ...toStore,
    maxUnlockedLevel: effectiveMax,
    selectedLevel: nextSelectedLevel,
  };
}
