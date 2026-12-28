export type CharacterId = 'murka' | 'kurt';

export type LevelId = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export type LevelMode =
  | 'runner'
  | 'catcher'
  | 'stealth'
  | 'shell'
  | 'doodle'
  | 'kurt-bath'
  | 'murka-mallorca';

export type BiomeId =
  | 'apartment'
  | 'rooftops'
  | 'snowy-street'
  | 'winter-courtyard'
  | 'fireplace-hall'
  | 'stealth-bedroom'
  | 'tree-gifts-rug'
  | 'giant-tree-climb'
  | 'kurt-bathroom'
  | 'mallorca-balcony';

export type GameScreen =
  | 'intro'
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
  perkBadge: string;
  sparkleColor: string;
  accentColor: string;
}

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
  anchorY: number | null;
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

// Level 5: Vertical Doodle Jump Branch / Shelf entity
export interface DoodleBranch {
  id: number;
  x: number;
  y: number; // world Y (goes negative as cat climbs up!)
  width: number;
  kind: 'pine-branch' | 'wood-shelf' | 'moving-branch' | 'snow-fragile';
  vx: number;
  hasPillow: boolean;
  hasLego?: boolean;
  legoKnocked?: boolean;
  hasBuddy?: boolean;
  buddyGreeted?: boolean;
  broken: boolean;
  bounceAnim: number;
}

export type QuirkPropKind = 'lego-figure' | 'chew-tree' | 'kurt-fridge';

export interface BathTarget {
  id: number;
  slotIndex: number;
  kind: 'showerhead' | 'ducky';
  x: number;
  waterY: number;
  phase: 'bubbling' | 'spraying' | 'hit-sink' | 'submerging';
  timer: number;
  duration: number;
  popProgress: number;
  tiltDir: 1 | -1;
  hitAngle: number;
}

export interface MallorcaSeagull {
  id: number;
  kind: 'seagull' | 'final-boss' | 'butterfly';
  x: number;
  y: number;
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  speed: number;
  arcHeight: number;
  wingPhase: number;
  facing: 1 | -1;
  state: 'approaching' | 'boss-roam' | 'fleeing' | 'snatched';
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  hitFlashTimer: number;
}

export interface CatQuirkProp {
  id: number;
  kind: QuirkPropKind;
  x: number;
  y: number;
  width: number;
  height: number;
  triggered: boolean;
  doorbellRung?: boolean;
  vx: number;
  vy: number;
  rot: number;
  rotSpeed: number;
  swingAngle: number;
  swingVel: number;
  colorVariant: number;
}

export interface BuddyCameo {
  id: number;
  x: number;
  y: number;
  spot: 'cabinet-lego' | 'spruce-nibble' | 'chimney' | 'market-window' | 'hearth-rug';
  greeted: boolean;
  waveAnim: number;
}

// Level 7: Shell Game Gift Box entity
export interface ShellBox {
  id: number;
  slotIndex: number;
  x: number;
  y: number;
  startX: number;
  targetX: number;
  arcDir: 1 | -1;
  hasCatAndGift: boolean;
  isOpen: boolean;
  wiggleTimer: number;
}

export type StealthWatcherState = 'sleeping' | 'stirring' | 'looking';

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
  progressUnitIcon: string;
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
  progressUnitIcon: string;
  zoneLabel: string;
  magnetSecondsLeft: number;
  slowMoSecondsLeft: number;
  comboCount: number;
  comboActive: boolean;
  questDone: number;
  questTarget: number;
  questIcon: string;
  stealthState?: StealthWatcherState;
  hintText: string | null;
}
