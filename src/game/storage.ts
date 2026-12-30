import { getCharacterSecretLevel, isSecretLevel, TOTAL_LEVELS } from './levels';
import type { CharacterId, LevelId } from './types';

const STORAGE_KEY = 'nichna_misiya_2027_progress_v2';

export interface PersistedProgress {
  maxUnlockedLevel: LevelId;
  secretUnlocked: boolean;
  mainCampaignCleared: boolean;
  murkaSecretCleared: boolean;
  kurtSecretCleared: boolean;
  selectedCharacter: CharacterId;
  selectedLevel: LevelId;
  muted: boolean;
}

const DEFAULT_PROGRESS: PersistedProgress = {
  maxUnlockedLevel: 1,
  secretUnlocked: false,
  mainCampaignCleared: false,
  murkaSecretCleared: false,
  kurtSecretCleared: false,
  selectedCharacter: 'murka',
  selectedLevel: 1,
  muted: false,
};

function clampMainLevel(val: unknown, maxAllowed: LevelId = TOTAL_LEVELS as LevelId): LevelId {
  const num = typeof val === 'number' ? Math.round(val) : 1;
  if (num < 1) return 1;
  if (num > maxAllowed) return maxAllowed;
  return num as LevelId;
}

function clampSelectedLevel(
  val: unknown,
  maxAllowed: LevelId,
  char: CharacterId,
  secretUnlocked: boolean,
): LevelId {
  if (typeof val === 'number' && isSecretLevel(val as LevelId) && secretUnlocked) {
    return getCharacterSecretLevel(char);
  }
  return clampMainLevel(val, maxAllowed);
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
      window.localStorage.removeItem('nichna_misiya_2027_progress_v1');
    }
  } catch {
    // Ignore storage restrictions
  }
}

function readRawStored(): PersistedProgress {
  if (typeof window === 'undefined') return { ...DEFAULT_PROGRESS };
  checkUrlReset();
  try {
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('nichna_misiya_2027_progress_v1');
    if (!raw) return { ...DEFAULT_PROGRESS };
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    const maxUnlockedLevel = clampMainLevel(parsed.maxUnlockedLevel, TOTAL_LEVELS as LevelId);
    const secretUnlocked = Boolean(parsed.secretUnlocked);
    const mainCampaignCleared = Boolean(parsed.mainCampaignCleared || parsed.secretUnlocked);
    const murkaSecretCleared = Boolean(parsed.murkaSecretCleared);
    const kurtSecretCleared = Boolean(parsed.kurtSecretCleared);
    const selectedCharacter: CharacterId =
      parsed.selectedCharacter === 'kurt' ? 'kurt' : 'murka';
    const selectedLevel = clampSelectedLevel(
      parsed.selectedLevel,
      maxUnlockedLevel,
      selectedCharacter,
      secretUnlocked,
    );
    const muted = Boolean(parsed.muted);
    return {
      maxUnlockedLevel,
      secretUnlocked,
      mainCampaignCleared,
      murkaSecretCleared,
      kurtSecretCleared,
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
      secretUnlocked: true,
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
          clampMainLevel(patch.maxUnlockedLevel),
        ) as LevelId)
      : currentStored.maxUnlockedLevel;

  const nextSecretUnlocked =
    patch.secretUnlocked !== undefined
      ? currentStored.secretUnlocked || patch.secretUnlocked
      : currentStored.secretUnlocked;

  const nextMainCleared =
    patch.mainCampaignCleared !== undefined
      ? currentStored.mainCampaignCleared || patch.mainCampaignCleared
      : currentStored.mainCampaignCleared;

  const nextMurkaSecretCleared =
    patch.murkaSecretCleared !== undefined
      ? currentStored.murkaSecretCleared || patch.murkaSecretCleared
      : currentStored.murkaSecretCleared;

  const nextKurtSecretCleared =
    patch.kurtSecretCleared !== undefined
      ? currentStored.kurtSecretCleared || patch.kurtSecretCleared
      : currentStored.kurtSecretCleared;

  const forceUnlock = hasUrlUnlockOverride();
  const effectiveMax = forceUnlock ? (TOTAL_LEVELS as LevelId) : nextMaxUnlocked;
  const effectiveSecret = forceUnlock ? true : nextSecretUnlocked;

  const nextSelectedChar: CharacterId =
    patch.selectedCharacter !== undefined
      ? patch.selectedCharacter
      : currentStored.selectedCharacter;

  const nextSelectedLevel =
    patch.selectedLevel !== undefined
      ? clampSelectedLevel(patch.selectedLevel, effectiveMax, nextSelectedChar, effectiveSecret)
      : clampSelectedLevel(
          currentStored.selectedLevel,
          effectiveMax,
          nextSelectedChar,
          effectiveSecret,
        );

  const nextMuted = patch.muted !== undefined ? patch.muted : currentStored.muted;

  const toStore: PersistedProgress = {
    maxUnlockedLevel: nextMaxUnlocked,
    secretUnlocked: nextSecretUnlocked,
    mainCampaignCleared: nextMainCleared,
    murkaSecretCleared: nextMurkaSecretCleared,
    kurtSecretCleared: nextKurtSecretCleared,
    selectedCharacter: nextSelectedChar,
    selectedLevel: clampSelectedLevel(
      nextSelectedLevel,
      nextMaxUnlocked,
      nextSelectedChar,
      nextSecretUnlocked,
    ),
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
    secretUnlocked: effectiveSecret,
    selectedLevel: nextSelectedLevel,
  };
}
