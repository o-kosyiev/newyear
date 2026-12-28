export type CharacterId = 'murka' | 'kurt';

export type LevelId = 1 | 2 | 3 | 4 | 5;

export type LevelMode = 'runner' | 'catcher';

export type BiomeId =
  | 'apartment'
  | 'rooftops'
  | 'snowy-street'
  | 'winter-courtyard'
  | 'fireplace-hall';

export type GameScreen =
  | 'select'
  | 'playing'
  | 'level-clear'
  | 'finale-tree'
  | 'gift-box'
  | 'gift-card';

export interface CharacterProfile {
  id: CharacterId;
  name: string;
  description: string;
  sparkleColor: string;
  accentColor: string;
}

// Edible / joyful collectibles ONLY (Christmas ornaments are non-edible hazards!)
export type CollectibleKind = 'tangerine' | 'treat' | 'snowflake' | 'star-magnet';

export type ObstacleKind = 'slipper' | 'vacuum' | 'gifts' | 'plant';

export interface CollectibleEntity {
  id: number;
  kind: CollectibleKind;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  phase: number;
  collected: boolean;
}

export interface OrnamentHazard {
  id: number;
  x: number;
  y: number;
  baseY: number;
  radius: number;
  anchorY: number | null; // if hanging from garland/eaves
  swayPhase: number;
  rollingVx: number;
  hitAlready: boolean;
}

export interface ObstacleEntity {
  id: number;
  kind: ObstacleKind;
  x: number;
  y: number;
  width: number;
  height: number;
  santaHat?: boolean;
  movingSpeed?: number;
  hitAlready?: boolean;
}

export interface PlatformEntity {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  style: 'shelf' | 'rooftop' | 'awning' | 'mantel';
}

export interface PillowTrampoline {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  compressTimer: number;
}

export interface SurfacePatch {
  id: number;
  kind: 'ice' | 'snowdrift';
  x: number;
  y: number;
  width: number;
  triggeredPoof?: boolean;
}

export interface QuestObject {
  id: number;
  kind: 'lantern' | 'bell';
  x: number;
  y: number;
  width: number;
  height: number;
  anchorY?: number;
  activated: boolean;
  glowAnim: number;
}

export type FallingKind = 'tangerine' | 'treat' | 'snowflake' | 'star-magnet' | 'ornament-hazard';

export interface FallingEntity {
  id: number;
  kind: FallingKind;
  x: number;
  baseX: number;
  y: number;
  vy: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  radius: number;
  done: boolean;
}

export interface SparkleParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface LevelDefinition {
  id: LevelId;
  mode: LevelMode;
  biome: BiomeId;
  title: string;
  shortLabel: string;
  chipLabel: string;
  targetItems: number;
  runSpeed: number;
  introTip: string;
  startHint: string;
  questKind?: 'lantern' | 'bell';
  questTarget: number;
  questIcon: string;
  questVerb?: string;
  hasPlatforms: boolean;
  hasPillows: boolean;
  hasSnowflakes: boolean;
  hasStarMagnet: boolean;
  hasSantaVacuum: boolean;
  hasIceAndSnow: boolean;
  hasFireworks: boolean;
}

export interface HudSnapshot {
  level: LevelId;
  mode: LevelMode;
  collected: number;
  target: number;
  zoneLabel: string;
  magnetSecondsLeft: number;
  slowMoSecondsLeft: number;
  comboCount: number;
  comboActive: boolean;
  questDone: number;
  questTarget: number;
  questIcon: string;
  hintText: string | null;
}
