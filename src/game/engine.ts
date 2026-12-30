import { soundEngine } from '../audio/soundEngine';
import { triggerHaptic } from '../utils/haptics';
import { getLoadedAssets, type AssetKey } from './assets';
import { CHARACTERS } from './characters';
import { getLevelZoneName, isSecretLevel, LEVELS, TOTAL_LEVELS } from './levels';
import { CozyRoomRenderer } from './roomRenderer';
import type {
  BathTarget,
  BuddyCameo,
  CatQuirkProp,
  CharacterId,
  CollectibleEntity,
  CollectibleKind,
  DoodleBranch,
  FallingEntity,
  FallingKind,
  FloatingText,
  GameScreen,
  HudSnapshot,
  LevelId,
  MallorcaSeagull,
  ObstacleEntity,
  ObstacleKind,
  OrnamentHazard,
  PillowTrampoline,
  PlatformEntity,
  QuestObject,
  ShellBox,
  SparkleParticle,
  StealthWatcherState,
  SurfacePatch,
} from './types';

interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onLevelClear: (completedLevel: LevelId) => void;
  onEnterTreeFinale: () => void;
  onTreeFinaleComplete: () => void;
}

const GRAVITY = 1580;
const GLIDE_GRAVITY_FACTOR = 0.3;
const GLIDE_MAX_FALL_VY = 135;
const JUMP_VY = -615;
const DOUBLE_JUMP_VY = -575;
const PILLOW_SUPER_JUMP_VY = -845;
const VACUUM_TOP_BOUNCE_VY = -660;

const STEALTH_GOAL_DIST = 3450;
const DOODLE_SUMMIT_Y = -4100;

const MURKA_BUMP_REACTIONS = [
  'Ой, пухнастий занос! 🐾',
  'Хвіст самортизував! 😸',
  'Трохи незграбно, зате мило! ✨',
  'Тигидик триває! 🐾',
];
const KURT_BUMP_REACTIONS = [
  'Паркур-перекат! 🐾',
  'Оп! Маневр начальника! 😸',
  'Лапки пружинять! ✨',
  'Тигидик триває! 🐾',
];
const CONFETTI_PALETTE = ['#ffd666', '#ff8c42', '#ff6b7a', '#6eeb9d', '#fff1b8'];

function compactInPlace<T>(arr: T[], keep: (item: T) => boolean): void {
  let writeIdx = 0;
  for (let i = 0; i < arr.length; i++) {
    const item = arr[i];
    if (keep(item)) {
      arr[writeIdx++] = item;
    }
  }
  arr.length = writeIdx;
}

export class NightMissionEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;
  private room = new CozyRoomRenderer();

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private elapsed = 0;

  private width = 390;
  private height = 844;
  private floorY = 650;
  private currentDpr = 1;

  private screen: GameScreen = 'intro';
  private paused = false;
  private character: CharacterId = 'murka';
  private previewLevelId: LevelId = 1;
  private levelId: LevelId = 1;

  // World & camera
  private scrollX = 0;
  private screenBounceY = 0;
  private nextEntityId = 1;
  private nextSpawnX = 480;
  private wavesSinceQuest = 0;
  private wavesSpawned = 0;
  private wavesSinceCameo = 0;
  private catcherBuddyCooldown = 0;

  // Cat physics & controls
  private catX = 96;
  private catY = 650;
  private catVx = 0;
  private catVy = 0;
  private catFacing: 1 | -1 = 1;
  private onGround = true;
  private jumpsUsed = 0;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private isPointerHeld = false;
  private pointerDownX = 0;
  private pointerCurrentX = 0;
  private isDraggingHoriz = false;
  private invulnTimer = 0;
  private startledTimer = 0;
  private squashScaleY = 1;
  private runAnimTimer = 0;
  private standingPillow: PillowTrampoline | null = null;
  private activeSurface: 'normal' | 'ice' | 'snowdrift' = 'normal';

  // Level 4 Catcher & Level 8 Doodle horizontal steering
  private catcherTargetX: number | null = null;
  private keyLeft = false;
  private keyRight = false;
  private keyHoldAction = false;
  private nextFallingTimer = 0.4;

  // Level 6 Stealth ("👀 Тихий тигидик") state
  private stealthState: StealthWatcherState = 'sleeping';
  private stealthPhaseTimer = 2.6;
  private stealthLookGrace = 0;
  private stealthDistance = 0;
  private stealthCheckpointDist = 0;
  private stealthCaughtCooldown = 0;
  private stealthPraisedThisLook = false;
  private nextStealthTreatDist = 240;

  // Level 7 Shell Game ("📦 Де сховався подарунок?") state
  private shellRound = 1; // 1..3
  private shellPhase: 'peek' | 'closing' | 'shuffling' | 'guess' | 'reveal' = 'peek';
  private shellTimer = 0;
  private shellBoxes: ShellBox[] = [];
  private shellSwapsLeft = 0;
  private shellSwapDuration = 0.45;
  private shellSwapElapsed = 0;
  private shellPairA = -1;
  private shellPairB = -1;
  private shellBanner = '';
  private shellWasCorrect = false;

  // Level 5 Doodle Jump ("🎄 Підкорення ялинки") state
  private doodleCameraY = 0;
  private doodleMaxClimbY = 0;
  private doodleHighestSpawnY = 0;
  private doodleBranches: DoodleBranch[] = [];
  private doodleTreatsCount = 0;
  private doodleBuddySpawned = false;
  private doodlePineNibbles = 0;

  // Level 9 Kurt's Secret Bathtub Round ("🚿 Таємна операція Курта: Підступна Лійка") state
  private bathTargets: BathTarget[] = [];
  private bathSpawnTimer = 0.35;
  private kurtRimX = 120;
  private kurtTargetRimX = 120;
  private kurtSwatTimer = 0;
  private kurtSwatX = 0;
  private kurtSwatY = 0;

  // Level 10 Murka's Secret Mallorca Round ("🏝️ Літо на Майорці: Оборона Сніданку") state
  private mallorcaSeagulls: MallorcaSeagull[] = [];
  private mallorcaSpawnTimer = 0.45;
  private mallorcaWaveCount = 0;
  private mallorcaBossTriggered = false;
  private mallorcaBossSpawned = false;
  private mallorcaBossIntroTimer = 0;
  private murkaBalconyX = 140;
  private murkaTargetBalconyX = 140;
  private murkaHopTimer = 0;
  private murkaSwatX = 0;
  private murkaSwatY = 0;

  // Level progress, combos, quests & powerups
  private collected = 0;
  private questDone = 0;
  private comboCount = 0;
  private magnetTimer = 0;
  private slowMoTimer = 0;
  private hintVisibleTimer = 0;
  private levelEnding = false;
  private levelEndTimer = 0;

  // Finale Christmas tree cutscene state
  private treeX = 500;
  private treeTargetX = 280;
  private treeShakeTimer = 0;
  private finaleTimer = 0;
  private finalePhase: 'approach' | 'wait-tree-tap' | 'jump-on-tree' | 'gift-drop' | 'done' =
    'approach';
  private finaleJumpStartX = 0;
  private finaleJumpStartY = 0;
  private finaleGiftTriggered = false;
  private battedGiftX = 0;
  private battedGiftY = 0;
  private battedGiftVx = 0;
  private battedGiftVy = 0;
  private battedGiftRot = 0;

  // World entities
  private collectibles: CollectibleEntity[] = [];
  private ornaments: OrnamentHazard[] = [];
  private obstacles: ObstacleEntity[] = [];
  private platforms: PlatformEntity[] = [];
  private pillows: PillowTrampoline[] = [];
  private surfaces: SurfacePatch[] = [];
  private questObjects: QuestObject[] = [];
  private fallingItems: FallingEntity[] = [];
  private quirkProps: CatQuirkProp[] = [];
  private buddyCameos: BuddyCameo[] = [];
  private particles: SparkleParticle[] = [];
  private floatingTexts: FloatingText[] = [];

  private lastHudPush = 0;
  private lastHudSent: HudSnapshot | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('2D Canvas context unavailable');
    }
    this.ctx = context;
    this.callbacks = callbacks;
    this.handleResize();
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastTimestamp = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      this.update(dt);
      this.render();
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public handleResize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const rawW = rect.width || this.canvas.clientWidth || window.innerWidth || 390;
    const rawH = rect.height || this.canvas.clientHeight || window.innerHeight || 844;
    const w = Math.max(1, Math.round(rawW));
    const h = Math.max(1, Math.round(rawH));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const targetBufW = Math.round(w * dpr);
    const targetBufH = Math.round(h * dpr);

    if (
      w === this.width &&
      h === this.height &&
      Math.abs(dpr - this.currentDpr) < 0.005 &&
      this.canvas.width === targetBufW &&
      this.canvas.height === targetBufH
    ) {
      return;
    }

    const prevFloorY = this.floorY;
    const newFloorY = Math.round(h * 0.77);
    const deltaFloorY = prevFloorY > 0 ? newFloorY - prevFloorY : 0;

    this.width = w;
    this.height = h;
    this.floorY = newFloorY;
    this.currentDpr = dpr;

    this.canvas.width = targetBufW;
    this.canvas.height = targetBufH;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';

    if (this.screen === 'select' || this.screen === 'intro') {
      this.catY = this.floorY;
      this.catX = Math.round(w * 0.5);
    } else if (LEVELS[this.levelId].mode === 'shell') {
      this.relayoutShellBoxes();
    } else if (deltaFloorY !== 0 && this.screen === 'playing') {
      const mode = LEVELS[this.levelId].mode;
      if (mode === 'runner' || mode === 'catcher' || mode === 'stealth') {
        this.catY += deltaFloorY;
        for (const c of this.collectibles) {
          c.y += deltaFloorY;
          c.baseY += deltaFloorY;
        }
        for (const o of this.obstacles) o.y += deltaFloorY;
        for (const p of this.platforms) p.y += deltaFloorY;
        for (const pl of this.pillows) pl.y += deltaFloorY;
        for (const s of this.surfaces) s.y += deltaFloorY;
        for (const q of this.questObjects) {
          q.y += deltaFloorY;
          if (q.anchorY !== undefined) q.anchorY += deltaFloorY;
        }
        for (const orn of this.ornaments) {
          orn.y += deltaFloorY;
          orn.baseY += deltaFloorY;
          if (orn.anchorY !== null) orn.anchorY += deltaFloorY;
        }
        for (const qp of this.quirkProps) qp.y += deltaFloorY;
        for (const bc of this.buddyCameos) bc.y += deltaFloorY;
      } else if (mode === 'murka-mallorca') {
        const home = this.getMurkaBalconyHomePos();
        this.catY = home.y;
      }
    }
  }

  public setCharacter(id: CharacterId): void {
    this.character = id;
    if (this.screen === 'select' || this.screen === 'intro') {
      this.spawnSparkles(this.width * 0.5, this.floorY - 38, CHARACTERS[id].sparkleColor, 14);
    }
  }

  public setPreviewLevel(lvl: LevelId): void {
    this.previewLevelId = lvl;
    if (this.screen === 'select' || this.screen === 'intro') {
      this.levelId = lvl;
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.resetActiveInputs();
    }
  }

  public isPaused(): boolean {
    return this.paused;
  }

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    this.paused = false;
    if (screen === 'select' || screen === 'intro') {
      this.levelId = screen === 'intro' ? 1 : this.previewLevelId;
      this.clearEntities();
      this.catX = Math.round(this.width * 0.5);
      this.catY = this.floorY;
      this.catVy = 0;
      this.catFacing = 1;
      this.onGround = true;
      this.isPointerHeld = false;
    }
  }

  public startLevel(levelId: LevelId): void {
    this.handleResize();
    this.levelId = levelId;
    this.screen = 'playing';
    this.paused = false;
    this.collected = 0;
    this.questDone = 0;
    this.comboCount = 0;
    this.magnetTimer = 0;
    this.slowMoTimer = 0;
    this.hintVisibleTimer = 5.5;
    this.levelEnding = false;
    this.levelEndTimer = 0;
    this.scrollX = 0;
    this.wavesSinceQuest = 0;
    this.wavesSpawned = 0;
    this.wavesSinceCameo = 0;
    this.catcherBuddyCooldown = 1.5;
    this.standingPillow = null;
    this.activeSurface = 'normal';
    this.isPointerHeld = false;
    this.isDraggingHoriz = false;
    this.keyHoldAction = false;

    const lvl = LEVELS[levelId];
    this.catFacing = 1;
    this.catVx = 0;
    this.catVy = 0;
    this.onGround = true;
    this.jumpsUsed = 0;
    this.coyoteTimer = 0;
    this.jumpBufferTimer = 0;
    this.invulnTimer = 0;
    this.startledTimer = 0;
    this.squashScaleY = 1;

    this.clearEntities();

    if (lvl.mode === 'catcher') {
      this.catX = Math.round(this.width * 0.5);
      this.catY = this.floorY;
      this.catcherTargetX = this.catX;
      this.nextFallingTimer = 0.25;
    } else if (lvl.mode === 'stealth') {
      this.initStealthLevel();
    } else if (lvl.mode === 'shell') {
      this.initShellLevel();
    } else if (lvl.mode === 'doodle') {
      this.initDoodleLevel();
    } else if (lvl.mode === 'kurt-bath') {
      this.initKurtBathLevel();
    } else if (lvl.mode === 'murka-mallorca') {
      this.initMurkaMallorcaLevel();
    } else {
      this.catX = Math.round(Math.min(106, this.width * 0.24));
      this.catY = this.floorY;
      this.catcherTargetX = null;
      this.spawnRandomTreatPattern(this.width * 0.65, this.floorY);
      this.nextSpawnX = this.width * 1.05;
    }

    soundEngine.setLevelMood(levelId);
    this.pushHud(true);
  }

  public handlePointerDown(clientX: number, clientY: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;

    if (this.screen === 'finale-tree') {
      const readyToTapTree =
        this.finalePhase === 'wait-tree-tap' ||
        (this.finalePhase === 'approach' && Math.abs(this.treeX - this.treeTargetX) < 28);
      if (readyToTapTree) {
        const bannerY = Math.max(92, this.floorY - 330);
        const hitTree =
          Math.abs(localX - this.treeX) < 150 &&
          localY >= this.floorY - 345 &&
          localY <= this.floorY + 55;
        const hitPromptBanner =
          localX >= 16 &&
          localX <= this.width - 16 &&
          Math.abs(localY - bannerY) <= 32;
        if (hitTree || hitPromptBanner) {
          this.treeX = this.treeTargetX;
          this.finalePhase = 'wait-tree-tap';
          this.triggerCatJumpOntoTree();
        }
      }
      return;
    }

    if (this.screen !== 'playing' || this.levelEnding) return;

    this.isPointerHeld = true;
    this.pointerDownX = localX;
    this.pointerCurrentX = localX;
    this.isDraggingHoriz = false;

    const mode = LEVELS[this.levelId].mode;
    if (mode === 'catcher') {
      this.catcherTargetX = Math.max(34, Math.min(this.width - 34, localX));
      if (this.hintVisibleTimer > 1.2) this.hintVisibleTimer = 1.2;
    } else if (mode === 'doodle') {
      this.catcherTargetX = null;
      if (this.hintVisibleTimer > 1.5) this.hintVisibleTimer = 1.5;
    } else if (mode === 'shell') {
      this.handleShellTap(localX, localY);
    } else if (mode === 'kurt-bath') {
      this.handleKurtBathTap(localX, localY);
    } else if (mode === 'murka-mallorca') {
      this.handleMurkaMallorcaTap(localX, localY);
    } else if (mode === 'stealth') {
      if (this.hintVisibleTimer > 1.8) this.hintVisibleTimer = 1.8;
    } else {
      this.jumpBufferTimer = 0.16;
      this.tryConsumeJump();
    }
  }

  public handlePointerMove(clientX: number): void {
    if (this.screen !== 'playing' || this.levelEnding || !this.isPointerHeld) return;
    const rect = this.canvas.getBoundingClientRect();
    const localX = clientX - rect.left;
    this.pointerCurrentX = localX;

    if (Math.abs(localX - this.pointerDownX) > 10) {
      this.isDraggingHoriz = true;
    }

    const mode = LEVELS[this.levelId].mode;
    if (mode === 'catcher' || (mode === 'doodle' && this.isDraggingHoriz)) {
      this.catcherTargetX = Math.max(24, Math.min(this.width - 24, localX));
    }
  }

  public handlePointerUp(): void {
    this.isPointerHeld = false;
    this.isDraggingHoriz = false;
  }

  public resetActiveInputs(): void {
    this.isPointerHeld = false;
    this.isDraggingHoriz = false;
    this.keyLeft = false;
    this.keyRight = false;
    this.keyHoldAction = false;
  }

  public handleKeyState(code: string, pressed: boolean): void {
    if (code === 'ArrowLeft' || code === 'KeyA') {
      this.keyLeft = pressed;
    } else if (code === 'ArrowRight' || code === 'KeyD') {
      this.keyRight = pressed;
    } else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') {
      if (pressed && this.screen === 'finale-tree' && this.finalePhase === 'wait-tree-tap') {
        this.triggerCatJumpOntoTree();
        return;
      }
      this.keyHoldAction = pressed;
      this.isPointerHeld = pressed;
      if (pressed && this.screen === 'playing' && !this.levelEnding) {
        const mode = LEVELS[this.levelId].mode;
        if (mode === 'runner') {
          this.jumpBufferTimer = 0.16;
          this.tryConsumeJump();
        } else if (mode === 'catcher' && this.onGround) {
          this.catVy = -410;
          this.onGround = false;
          soundEngine.playJump(false);
        } else if (mode === 'kurt-bath') {
          const activeSpray = this.bathTargets.find(
            (t) => t.kind === 'showerhead' && t.phase === 'spraying',
          );
          if (activeSpray) {
            this.swatBathTarget(activeSpray);
          }
        } else if (mode === 'murka-mallorca') {
          const boss = this.mallorcaSeagulls.find(
            (g) => g.kind === 'final-boss' && g.state === 'boss-roam',
          );
          if (boss) {
            this.pounceOnSeagull(boss);
          } else {
            const closestGull = this.mallorcaSeagulls
              .filter((g) => g.state === 'approaching' && g.kind !== 'butterfly')
              .sort((a, b) => b.progress - a.progress)[0];
            if (closestGull) {
              this.pounceOnSeagull(closestGull);
            }
          }
        }
      }
    } else if (
      pressed &&
      this.screen === 'playing' &&
      (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4')
    ) {
      const idx = Number(code.replace('Digit', '')) - 1;
      const mode = LEVELS[this.levelId].mode;
      if (mode === 'shell') {
        const targetBox = this.shellBoxes.find((b) => b.slotIndex === idx);
        if (targetBox) {
          this.pickShellBox(targetBox);
        }
      } else if (mode === 'kurt-bath') {
        const target = this.bathTargets.find(
          (t) => t.slotIndex === idx && t.phase === 'spraying',
        );
        if (target) {
          this.swatBathTarget(target);
        }
      } else if (mode === 'murka-mallorca') {
        const activeTargets = this.mallorcaSeagulls.filter(
          (g) =>
            (g.state === 'boss-roam' && g.kind === 'final-boss') ||
            (g.state === 'approaching' && g.kind !== 'butterfly'),
        );
        const pick = activeTargets[idx] || activeTargets[0];
        if (pick) {
          this.pounceOnSeagull(pick);
        }
      }
    }
  }

  private clearEntities(): void {
    this.collectibles.length = 0;
    this.ornaments.length = 0;
    this.obstacles.length = 0;
    this.platforms.length = 0;
    this.pillows.length = 0;
    this.surfaces.length = 0;
    this.questObjects.length = 0;
    this.fallingItems.length = 0;
    this.quirkProps.length = 0;
    this.buddyCameos.length = 0;
    this.doodleBranches.length = 0;
    this.shellBoxes.length = 0;
    this.bathTargets.length = 0;
    this.mallorcaSeagulls.length = 0;
    this.particles.length = 0;
    this.floatingTexts.length = 0;
  }

  private update(dt: number): void {
    if (this.paused && this.screen === 'playing') {
      return;
    }

    this.elapsed += dt;
    const isFinaleCelebration =
      this.screen === 'finale-tree' ||
      this.screen === 'gift-box' ||
      this.screen === 'gift-card';
    this.room.update(dt, this.elapsed, this.levelId, isFinaleCelebration);

    this.screenBounceY += (0 - this.screenBounceY) * Math.min(1, dt * 14);
    this.squashScaleY += (1 - this.squashScaleY) * Math.min(1, dt * 12);
    this.updateParticlesAndTexts(dt);

    if (this.screen === 'select' || this.screen === 'intro') {
      const previewMode = LEVELS[this.levelId].mode;
      if (previewMode === 'runner' || previewMode === 'stealth') {
        this.scrollX += 42 * dt;
      }
      this.runAnimTimer += dt * 7.5;
      this.catX = Math.round(this.width * 0.5);
      this.catY = this.floorY;
      return;
    }

    if (this.screen === 'level-clear' || this.screen === 'gift-box' || this.screen === 'gift-card') {
      if (LEVELS[this.levelId].mode === 'runner') {
        this.scrollX += 22 * dt;
      }
      return;
    }

    if (this.screen === 'finale-tree') {
      this.updateTreeFinale(dt);
      return;
    }

    // Active gameplay ('playing')
    if (this.hintVisibleTimer > 0) {
      this.hintVisibleTimer = Math.max(0, this.hintVisibleTimer - dt);
    }
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.startledTimer > 0) this.startledTimer = Math.max(0, this.startledTimer - dt);
    if (this.magnetTimer > 0) {
      this.magnetTimer = Math.max(0, this.magnetTimer - dt);
      if (Math.random() < dt * 20) {
        this.spawnSparkles(
          this.catX - 22 + Math.random() * 44,
          this.catY - 12 - Math.random() * 46,
          '#ffd966',
          1,
        );
      }
    }
    if (this.slowMoTimer > 0) {
      this.slowMoTimer = Math.max(0, this.slowMoTimer - dt);
    }

    const mode = LEVELS[this.levelId].mode;
    if (mode === 'catcher') {
      this.updateCatcherMode(dt);
    } else if (mode === 'stealth') {
      this.updateStealthMode(dt);
    } else if (mode === 'shell') {
      this.updateShellMode(dt);
    } else if (mode === 'doodle') {
      this.updateDoodleMode(dt);
    } else if (mode === 'kurt-bath') {
      this.updateKurtBathMode(dt);
    } else if (mode === 'murka-mallorca') {
      this.updateMurkaMallorcaMode(dt);
    } else {
      this.updateRunnerMode(dt);
    }

    this.pushHud(false);
  }

  // ============================================================================
  // LEVEL 6: STEALTH MODE ("👀 Тихий тигидик" — Red Light / Green Light)
  // ============================================================================
  private initStealthLevel(): void {
    this.stealthState = 'sleeping';
    this.stealthPhaseTimer = 2.8;
    this.stealthLookGrace = 0;
    this.stealthDistance = 0;
    this.stealthCheckpointDist = 0;
    this.stealthCaughtCooldown = 0;
    this.stealthPraisedThisLook = false;
    this.nextStealthTreatDist = 170;

    this.catX = Math.round(Math.min(98, this.width * 0.24));
    this.catY = this.floorY;
    this.catFacing = 1;
    // Seed initial treat ahead on the stealth floor
    this.pushCollectible('treat', this.width * 0.65, this.floorY - 26);
    this.pushCollectible('tangerine', this.width * 0.88, this.floorY - 26);
  }

  private isCatSneakingForward(): boolean {
    if (this.stealthCaughtCooldown > 0 || this.levelEnding) return false;
    return this.isPointerHeld || this.keyRight || this.keyHoldAction;
  }

  private updateStealthMode(dt: number): void {
    if (this.levelEnding) {
      this.advanceLevelEnding(dt);
      return;
    }

    if (this.stealthCaughtCooldown > 0) {
      this.stealthCaughtCooldown = Math.max(0, this.stealthCaughtCooldown - dt);
    }

    // Update Viktoriia's sleeping -> stirring -> looking cycle
    this.stealthPhaseTimer -= dt;
    if (this.stealthPhaseTimer <= 0) {
      if (this.stealthState === 'sleeping') {
        this.stealthState = 'stirring';
        this.stealthPhaseTimer = 1.18; // generous clear warning window!
        soundEngine.playStealthWarn();
        this.pushHud(true);
      } else if (this.stealthState === 'stirring') {
        this.stealthState = 'looking';
        this.stealthPhaseTimer = 1.55 + Math.random() * 0.5;
        this.stealthLookGrace = 0.14;
        this.stealthPraisedThisLook = false;
        soundEngine.playStealthLook();
        this.pushHud(true);
      } else {
        this.stealthState = 'sleeping';
        this.stealthPhaseTimer = 2.2 + Math.random() * 1.15;
        this.pushHud(true);
      }
    }

    if (this.stealthLookGrace > 0) {
      this.stealthLookGrace = Math.max(0, this.stealthLookGrace - dt);
    }

    const sneaking = this.isCatSneakingForward();

    // Vertical hop settling if startled
    if (this.catY < this.floorY || this.catVy !== 0) {
      this.catVy += GRAVITY * dt;
      this.catY = Math.min(this.floorY, this.catY + this.catVy * dt);
      if (this.catY >= this.floorY) {
        this.catY = this.floorY;
        this.catVy = 0;
        this.onGround = true;
      }
    }

    if (sneaking) {
      const spd = LEVELS[6].runSpeed;
      this.stealthDistance += spd * dt;
      this.runAnimTimer += dt * 11.5;

      // Unlock cozy rug checkpoints every 25%
      const quarterUnit = STEALTH_GOAL_DIST * 0.25;
      const reachedCheckpoint = Math.floor(this.stealthDistance / quarterUnit) * quarterUnit;
      if (reachedCheckpoint > this.stealthCheckpointDist) {
        this.stealthCheckpointDist = reachedCheckpoint;
        this.addFloatingText(this.catX + 16, this.catY - 72, 'Чекпойнт-килимок! ✨', '#8bf0be');
      }

      // Spawn floor treats (and occasional sneaky spruce branch to nibble!) along stealth path
      if (this.stealthDistance >= this.nextStealthTreatDist) {
        this.nextStealthTreatDist = this.stealthDistance + 145 + Math.random() * 90;
        if (Math.random() < 0.28) {
          this.spawnQuirkProp('chew-tree', this.width + 44, this.floorY);
        } else {
          const kind: CollectibleKind = Math.random() < 0.55 ? 'treat' : 'tangerine';
          this.pushCollectible(kind, this.width + 40, this.floorY - 26);
        }
      }
    }

    // Smoothly interpolate camera scrollX so push-back never snaps background in 1 frame
    const prevScroll = this.scrollX;
    this.scrollX += (this.stealthDistance - this.scrollX) * Math.min(1, dt * 14);
    const deltaScroll = this.scrollX - prevScroll;

    for (const item of this.collectibles) {
      if (item.collected) continue;
      item.x -= deltaScroll;
      item.y = item.baseY + Math.sin(this.elapsed * 4 + item.phase) * 4;
      if (sneaking && Math.hypot(this.catX - item.x, this.catY - 28 - item.y) < 42) {
        item.collected = true;
        this.stealthDistance += 42;
        soundEngine.playCollect(Math.round(this.collected));
        this.spawnSparkles(item.x, item.y, '#ffd478', 10);
        this.addFloatingText(item.x, item.y - 12, 'Ням! +2% 🐾', '#ffe494');
      }
    }
    compactInPlace(this.collectibles, (c) => !c.collected && c.x > -80);

    for (const prop of this.quirkProps) {
      prop.x -= deltaScroll;
      if (Math.abs(prop.swingVel) > 0.05 || Math.abs(prop.swingAngle) > 0.01) {
        prop.swingVel += -42 * prop.swingAngle * dt;
        prop.swingVel *= Math.pow(0.08, dt);
        prop.swingAngle += prop.swingVel * dt;
      }
      if (!prop.triggered && sneaking && Math.hypot(this.catX - prop.x, this.catY - 26 - (prop.y - 24)) < 46) {
        prop.triggered = true;
        prop.swingVel = 10;
        this.stealthDistance += 54;
        soundEngine.playTreeNibble();
        this.spawnSparkles(prop.x, prop.y - 28, '#6eeb9d', 14);
        this.addFloatingText(
          prop.x,
          prop.y - 54,
          this.character === 'murka' ? 'Тихий кусь за ялинку! 🎄😹' : 'Шурх по гілочці! 🎄🐾',
          '#9bf6bd',
        );
      }
    }
    compactInPlace(this.quirkProps, (p) => p.x > -90);

    // Check Viktoriia's inspection during Red Light ('looking')
    if (this.stealthState === 'looking' && this.stealthLookGrace <= 0) {
      if (sneaking) {
        // CAUGHT MOVING! Funny smooth push-back toward last rug checkpoint (zero Game Over!)
        this.isPointerHeld = false;
        this.keyHoldAction = false;
        this.stealthCaughtCooldown = 1.25;
        this.catVy = -330;
        this.onGround = false;
        this.screenBounceY = 6;
        const pushedBack = Math.max(this.stealthCheckpointDist, this.stealthDistance - 250);
        this.stealthDistance = pushedBack;
        soundEngine.playBump();
        this.spawnSparkles(this.catX, this.catY - 34, '#ffb6c1', 14);
        this.addFloatingText(
          this.width * 0.56,
          this.floorY - 265,
          'Ага! Хто тут робить тигидик?! 😸',
          '#ffd166',
        );
        this.addFloatingText(this.catX + 10, this.catY - 70, 'Ой, помітили! 🐾', '#ff9aa8');
      } else if (!this.stealthPraisedThisLook && this.stealthPhaseTimer < 0.9) {
        this.stealthPraisedThisLook = true;
        soundEngine.playStealthSafe();
        this.spawnSparkles(this.catX, this.catY - 48, '#ffe89e', 8);
        this.addFloatingText(this.catX + 12, this.catY - 76, 'Я просто сиджу 😇', '#fff5cc');
      }
    }

    this.collected = Math.min(100, Math.round((this.stealthDistance / STEALTH_GOAL_DIST) * 100));
    if (this.collected >= 100) {
      this.checkLevelGoalComplete();
    }
  }

  // ============================================================================
  // LEVEL 7: SHELL GAME MODE ("📦 Де сховався подарунок?" — 3 Rounds!)
  // ============================================================================
  private initShellLevel(): void {
    this.shellRound = 1;
    this.collected = 0;
    this.setupShellRound(1);
  }

  private getShellSlotCoords(slotIndex: number, totalSlots: number): { x: number; y: number } {
    const centerX = this.width * 0.5;
    if (totalSlots === 3) {
      const gap = Math.min(114, Math.max(92, this.width * 0.28));
      return {
        x: centerX + (slotIndex - 1) * gap,
        y: this.floorY - 18,
      };
    }
    // 4 boxes in a responsive 2x2 grid that never overlaps top banner or bottom cat even on 667px iPhone SE!
    const col = slotIndex % 2;
    const row = Math.floor(slotIndex / 2);
    const dx = Math.min(82, this.width * 0.22);
    const rowGap = Math.min(132, Math.max(106, this.height * 0.16));
    const bottomRowY = this.floorY + 12;
    return {
      x: centerX + (col === 0 ? -dx : dx),
      y: row === 0 ? bottomRowY - rowGap : bottomRowY,
    };
  }

  private relayoutShellBoxes(): void {
    const count = this.shellBoxes.length;
    if (count === 0) return;
    for (const b of this.shellBoxes) {
      const pos = this.getShellSlotCoords(b.slotIndex, count);
      b.x = pos.x;
      b.y = pos.y;
      b.startX = pos.x;
      b.targetX = pos.x;
    }
  }

  private setupShellRound(round: number): void {
    this.shellRound = round;
    const boxCount = round === 1 ? 3 : 4;
    const hidingIdx = Math.floor(Math.random() * boxCount);

    this.shellBoxes = [];
    for (let i = 0; i < boxCount; i++) {
      const pos = this.getShellSlotCoords(i, boxCount);
      this.shellBoxes.push({
        id: this.nextEntityId++,
        slotIndex: i,
        x: pos.x,
        y: pos.y,
        startX: pos.x,
        targetX: pos.x,
        arcDir: 1,
        hasCatAndGift: i === hidingIdx,
        isOpen: i === hidingIdx,
        wiggleTimer: 0,
      });
    }

    const buddyName = this.character === 'murka' ? CHARACTERS.kurt.name : CHARACTERS.murka.name;
    this.shellPhase = 'peek';
    this.shellTimer = 1.45;
    this.shellBanner = `Раунд ${round}/3: Дивись, куди ховається ${buddyName}! 👀`;
    this.shellSwapsLeft = round === 1 ? 6 : round === 2 ? 8 : 11;
    this.shellSwapDuration = round === 1 ? 0.44 : round === 2 ? 0.35 : 0.27;
    this.shellPairA = -1;
    this.shellPairB = -1;
  }

  private startNextShellSwap(): void {
    const n = this.shellBoxes.length;
    const idxA = Math.floor(Math.random() * n);
    let idxB = Math.floor(Math.random() * (n - 1));
    if (idxB >= idxA) idxB += 1;

    this.shellPairA = idxA;
    this.shellPairB = idxB;
    this.shellSwapElapsed = 0;

    const boxA = this.shellBoxes[idxA];
    const boxB = this.shellBoxes[idxB];
    boxA.startX = boxA.x;
    boxB.startX = boxB.x;

    const slotTmp = boxA.slotIndex;
    boxA.slotIndex = boxB.slotIndex;
    boxB.slotIndex = slotTmp;

    const destA = this.getShellSlotCoords(boxA.slotIndex, n);
    const destB = this.getShellSlotCoords(boxB.slotIndex, n);
    boxA.targetX = destA.x;
    boxB.targetX = destB.x;
    boxA.arcDir = 1;
    boxB.arcDir = -1;

    soundEngine.playBoxShuffle();
  }

  private updateShellMode(dt: number): void {
    if (this.levelEnding) {
      this.advanceLevelEnding(dt);
      return;
    }

    for (const b of this.shellBoxes) {
      if (b.wiggleTimer > 0) b.wiggleTimer = Math.max(0, b.wiggleTimer - dt);
    }

    const buddyName = this.character === 'murka' ? CHARACTERS.kurt.name : CHARACTERS.murka.name;

    if (this.shellPhase === 'peek') {
      this.shellTimer -= dt;
      if (this.shellTimer <= 0) {
        for (const b of this.shellBoxes) {
          if (b.isOpen) {
            b.isOpen = false;
            b.wiggleTimer = 0.35;
          }
        }
        soundEngine.playSelect();
        this.shellPhase = 'closing';
        this.shellTimer = 0.48;
        this.shellBanner = 'Ховається... Стеж уважно за коробкою! 📦';
      }
    } else if (this.shellPhase === 'closing') {
      this.shellTimer -= dt;
      if (this.shellTimer <= 0) {
        this.shellPhase = 'shuffling';
        this.shellBanner = 'Перемішуємо коробки... 🐾✨';
        this.startNextShellSwap();
      }
    } else if (this.shellPhase === 'shuffling') {
      this.shellSwapElapsed += dt;
      const t = Math.min(1, this.shellSwapElapsed / this.shellSwapDuration);
      // Smooth cosine ease-in-out
      const ease = 0.5 - 0.5 * Math.cos(t * Math.PI);
      const n = this.shellBoxes.length;
      const boxA = this.shellBoxes[this.shellPairA];
      const boxB = this.shellBoxes[this.shellPairB];

      if (boxA && boxB) {
        const destA = this.getShellSlotCoords(boxA.slotIndex, n);
        const destB = this.getShellSlotCoords(boxB.slotIndex, n);
        const origA = this.getShellSlotCoords(boxB.slotIndex, n);
        const origB = this.getShellSlotCoords(boxA.slotIndex, n);
        const arcOffset = Math.sin(t * Math.PI) * 28;

        boxA.x = origA.x + (destA.x - origA.x) * ease;
        boxA.y = origA.y + (destA.y - origA.y) * ease - arcOffset * boxA.arcDir;

        boxB.x = origB.x + (destB.x - origB.x) * ease;
        boxB.y = origB.y + (destB.y - origB.y) * ease - arcOffset * boxB.arcDir;
      }

      if (t >= 1) {
        this.relayoutShellBoxes();
        this.shellSwapsLeft -= 1;
        if (this.shellSwapsLeft > 0) {
          this.startNextShellSwap();
        } else {
          this.shellPhase = 'guess';
          const hiddenVerb = this.character === 'kurt' ? 'сховалась' : 'сховався';
          this.shellBanner = `Де ${hiddenVerb} ${buddyName}? Тапни по коробці! 🎁`;
        }
      }
    } else if (this.shellPhase === 'reveal') {
      this.shellTimer -= dt;
      if (this.shellTimer <= 0) {
        if (this.shellWasCorrect) {
          if (this.collected >= 3) {
            this.checkLevelGoalComplete();
          } else {
            this.setupShellRound(this.shellRound + 1);
          }
        } else {
          // Friendly retry of current round!
          this.setupShellRound(this.shellRound);
        }
      }
    }
  }

  private handleShellTap(localX: number, localY: number): void {
    if (this.shellPhase !== 'guess') return;

    let bestBox: ShellBox | null = null;
    let bestDist = 82;
    for (const b of this.shellBoxes) {
      const d = Math.hypot(localX - b.x, localY - (b.y - 42));
      if (d < bestDist) {
        bestDist = d;
        bestBox = b;
      }
    }
    if (bestBox) {
      this.pickShellBox(bestBox);
    }
  }

  private pickShellBox(box: ShellBox): void {
    if (this.shellPhase !== 'guess') return;
    this.shellPhase = 'reveal';
    box.isOpen = true;
    box.wiggleTimer = 0.4;

    if (box.hasCatAndGift) {
      this.shellWasCorrect = true;
      this.shellTimer = 1.25;
      this.collected = Math.min(3, this.collected + 1);
      this.screenBounceY = -5;
      triggerHaptic('success', { skipNativeSwitch: true });
      soundEngine.playBoxCorrect();
      this.spawnSparkles(box.x, box.y - 54, '#ffd666', 26);
      const foundLine = this.character === 'kurt' ? 'Мур-р! Знайшов! 🎉' : 'Мур-р! Знайшла! 🎉';
      this.addFloatingText(box.x, box.y - 102, foundLine, '#8bf0be');
      this.shellBanner =
        this.collected >= 3 ? 'Усі 3 раунди виграно! Ура! 🐾🎄' : 'Правильно! Готуємо наступний раунд ✨';
      this.pushHud(true);
    } else {
      this.shellWasCorrect = false;
      this.shellTimer = 1.35;
      triggerHaptic('light', { skipNativeSwitch: true });
      soundEngine.playBoxWrong();
      this.addFloatingText(box.x, box.y - 84, 'Тут порожньо! 😸', '#ffb6c1');
      // Open the true box briefly so the buddy cat waves playfully!
      for (const other of this.shellBoxes) {
        if (other.hasCatAndGift) {
          other.isOpen = true;
          this.spawnSparkles(other.x, other.y - 54, '#ffd978', 12);
          this.addFloatingText(other.x, other.y - 102, 'Я ось тут! 🐾', '#ffe494');
        }
      }
      this.shellBanner = 'Майже! Спробуймо цей раунд ще раз 🐾';
    }
  }

  // ============================================================================
  // LEVEL 5: DOODLE JUMP VERTICAL TREE CLIMB ("🎄 Підкорення ялинки")
  // ============================================================================
  private initDoodleLevel(): void {
    this.doodleCameraY = 0;
    this.doodleMaxClimbY = 0;
    this.doodleTreatsCount = 0;
    this.doodleBuddySpawned = false;
    this.doodlePineNibbles = 0;
    this.catX = Math.round(this.width * 0.5);
    this.catY = 0;
    this.catVx = 0;
    this.catVy = -760; // initial joyful launch upward!
    this.onGround = false;

    // Base starter wide pine branch right under the cat
    this.doodleBranches.push({
      id: this.nextEntityId++,
      x: this.width * 0.5 - 80,
      y: 20,
      width: 160,
      kind: 'pine-branch',
      vx: 0,
      hasPillow: false,
      broken: false,
      bounceAnim: 0,
    });

    this.doodleHighestSpawnY = 20;
    this.populateDoodleBranchesUpTo(-this.height * 1.4);
  }

  private populateDoodleBranchesUpTo(targetTopY: number): void {
    while (this.doodleHighestSpawnY > targetTopY && this.doodleHighestSpawnY > DOODLE_SUMMIT_Y + 130) {
      const stepUp = 76 + Math.random() * 34; // always comfortably reachable by normal -730 bounce!
      const nextY = this.doodleHighestSpawnY - stepUp;
      this.doodleHighestSpawnY = nextY;

      const climbFrac = Math.min(1, -nextY / -DOODLE_SUMMIT_Y);
      const branchW = Math.round(108 - climbFrac * 22 + Math.random() * 18);
      const margin = 18;
      const bx = margin + Math.random() * Math.max(40, this.width - margin * 2 - branchW);

      const roll = Math.random();
      let kind: DoodleBranch['kind'] = 'pine-branch';
      let vx = 0;
      if (climbFrac > 0.25 && roll < 0.26) {
        kind = 'moving-branch';
        vx = (Math.random() < 0.5 ? -1 : 1) * (62 + climbFrac * 45);
      } else if (roll < 0.52) {
        kind = 'wood-shelf';
      }

      const hasPillow = kind !== 'moving-branch' && Math.random() < 0.16;
      const isMidwayBuddyShelf =
        !this.doodleBuddySpawned && nextY <= DOODLE_SUMMIT_Y * 0.46 && kind !== 'moving-branch';
      if (isMidwayBuddyShelf) {
        this.doodleBuddySpawned = true;
      }
      const hasLego = !hasPillow && !isMidwayBuddyShelf && kind === 'wood-shelf' && Math.random() < 0.55;

      this.doodleBranches.push({
        id: this.nextEntityId++,
        x: isMidwayBuddyShelf ? Math.max(18, Math.min(this.width - 158, bx)) : bx,
        y: nextY,
        width: isMidwayBuddyShelf ? 140 : branchW,
        kind: isMidwayBuddyShelf ? 'wood-shelf' : kind,
        vx: isMidwayBuddyShelf ? 0 : vx,
        hasPillow: isMidwayBuddyShelf ? false : hasPillow,
        hasLego,
        legoKnocked: false,
        hasBuddy: isMidwayBuddyShelf,
        buddyGreeted: false,
        broken: false,
        bounceAnim: 0,
      });

      // Optional bonus fragile snow-twig placed cleanly on the opposite side without overlap
      if (Math.random() < 0.22) {
        const fx =
          bx < this.width * 0.44
            ? Math.min(this.width - 92, bx + branchW + 22)
            : Math.max(14, bx - 92);
        this.doodleBranches.push({
          id: this.nextEntityId++,
          x: fx,
          y: nextY + 26,
          width: 76,
          kind: 'snow-fragile',
          vx: 0,
          hasPillow: false,
          broken: false,
          bounceAnim: 0,
        });
      }

      // Scatter tasty treats, tangerines, snowflakes (and occasional glass ornament to dodge!)
      if (!hasPillow && Math.random() < 0.68) {
        const count = Math.random() < 0.35 ? 2 : 1;
        for (let c = 0; c < count; c++) {
          this.pushCollectible(
            this.pickEdibleKind(),
            bx + branchW * 0.5 + (c - 0.5) * 34,
            nextY - 32 - c * 24,
          );
        }
      } else if (climbFrac > 0.18 && Math.random() < 0.24) {
        const ox = 36 + Math.random() * (this.width - 72);
        this.ornaments.push({
          id: this.nextEntityId++,
          x: ox,
          y: nextY - 46,
          baseY: nextY - 46,
          radius: 19,
          anchorY: null,
          swayPhase: Math.random() * 6,
          rollingVx: 0,
          hitAlready: false,
        });
      }
    }

    // Add wide Summit Crown platform right under the Golden Star & Tied Gift Box!
    if (
      this.doodleHighestSpawnY <= DOODLE_SUMMIT_Y + 130 &&
      !this.doodleBranches.some((b) => b.y <= DOODLE_SUMMIT_Y + 45)
    ) {
      this.doodleBranches.push({
        id: this.nextEntityId++,
        x: this.width * 0.5 - 95,
        y: DOODLE_SUMMIT_Y + 40,
        width: 190,
        kind: 'pine-branch',
        vx: 0,
        hasPillow: false,
        broken: false,
        bounceAnim: 0,
      });
    }
  }

  private updateDoodleMode(dt: number): void {
    if (this.levelEnding) {
      // Smoothly frame the Golden Star Summit and perch the victorious cat on the crown branch!
      const summitCamY = DOODLE_SUMMIT_Y - this.height * 0.34;
      this.doodleCameraY += (summitCamY - this.doodleCameraY) * Math.min(1, dt * 8);
      this.catX += (this.width * 0.5 - 32 - this.catX) * Math.min(1, dt * 8);
      this.catY += (DOODLE_SUMMIT_Y + 40 - this.catY) * Math.min(1, dt * 8);
      this.advanceLevelEnding(dt);
      return;
    }

    // Horizontal control: drag to targetX OR tap/hold left/right half OR keyboard arrows!
    const keyDir = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
    const maxHorizSpeed = 420;

    if (keyDir !== 0) {
      const targetVx = keyDir * maxHorizSpeed;
      this.catVx += (targetVx - this.catVx) * Math.min(1, dt * 18);
      this.catX += this.catVx * dt;
    } else if (this.isPointerHeld && this.isDraggingHoriz && this.catcherTargetX !== null) {
      const diff = this.catcherTargetX - this.catX;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), maxHorizSpeed * 1.15 * dt);
      this.catVx = step / dt;
      this.catX += step;
    } else if (this.isPointerHeld) {
      const dir = this.pointerCurrentX < this.width * 0.5 ? -1 : 1;
      const targetVx = dir * maxHorizSpeed * 0.88;
      this.catVx += (targetVx - this.catVx) * Math.min(1, dt * 16);
      this.catX += this.catVx * dt;
    } else {
      this.catVx *= Math.pow(0.001, dt);
    }

    if (this.catVx > 16) this.catFacing = 1;
    else if (this.catVx < -16) this.catFacing = -1;

    // Classic Doodle Jump horizontal wrap-around!
    if (this.catX < -12) this.catX = this.width + 12;
    else if (this.catX > this.width + 12) this.catX = -12;

    // Vertical gravity & branch auto-bounce
    const prevY = this.catY;
    this.catVy += GRAVITY * 0.92 * dt;
    this.catY += this.catVy * dt;

    // Update moving branches
    for (const b of this.doodleBranches) {
      if (b.bounceAnim > 0) b.bounceAnim = Math.max(0, b.bounceAnim - dt);
      if (b.vx !== 0) {
        b.x += b.vx * dt;
        if (b.x < 12) {
          b.x = 12;
          b.vx = Math.abs(b.vx);
        } else if (b.x + b.width > this.width - 12) {
          b.x = this.width - 12 - b.width;
          b.vx = -Math.abs(b.vx);
        }
      }
    }

    // Bounce off branches when falling!
    if (this.catVy > 0) {
      for (const b of this.doodleBranches) {
        if (b.broken) continue;
        if (
          this.catX + 22 > b.x &&
          this.catX - 22 < b.x + b.width &&
          prevY <= b.y + 16 &&
          this.catY >= b.y - 4
        ) {
          this.catY = b.y;
          b.bounceAnim = 0.25;
          this.squashScaleY = 1.24;

          if (b.hasBuddy && !b.buddyGreeted) {
            b.buddyGreeted = true;
            const buddyName =
              this.character === 'murka' ? CHARACTERS.kurt.name : CHARACTERS.murka.name;
            this.spawnSparkles(b.x + b.width - 26, b.y - 36, '#ffe066', 18);
            this.addFloatingText(
              b.x + b.width * 0.5,
              b.y - 68,
              `${buddyName}: Вже півдороги до зірки! 🌟💛`,
              '#ffe494',
            );
          }

          if (b.hasLego && !b.legoKnocked) {
            b.legoKnocked = true;
            soundEngine.playLegoClatter();
            this.spawnSparkles(b.x + b.width * 0.72, b.y - 12, '#ff6b6b', 14);
            this.addFloatingText(
              b.x + b.width * 0.6,
              b.y - 42,
              this.character === 'kurt'
                ? 'Бамс! Лего з полиці! 🧱🐾'
                : 'Оп! Зачепила Лего! 🧱😸',
              '#ffd166',
            );
          }

          if (b.hasPillow) {
            this.catVy = -1080;
            soundEngine.playPillowBounce();
            this.spawnSparkles(this.catX, b.y, '#ff8da1', 18);
            this.addFloatingText(this.catX, b.y - 36, 'Супер-гілка! 🚀🐾', '#ffb6c1');
          } else if (b.kind === 'snow-fragile') {
            b.broken = true;
            this.catVy = -715;
            soundEngine.playJump(false);
            this.spawnSparkles(b.x + b.width / 2, b.y, '#eef7ff', 14);
          } else {
            this.catVy = this.character === 'kurt' ? -768 : -745;
            if (this.character === 'murka' && b.kind === 'pine-branch') {
              this.doodlePineNibbles += 1;
              if (this.doodlePineNibbles % 5 === 0) {
                soundEngine.playTreeNibble();
                this.spawnSparkles(this.catX, b.y - 10, '#6eeb9d', 12);
                this.addFloatingText(this.catX, b.y - 36, 'Хрум гілочку! 🎄😹', '#9bf6bd');
              } else {
                soundEngine.playJump(false);
                this.spawnSparkles(this.catX, b.y, '#9be4a8', 7);
              }
            } else {
              soundEngine.playJump(false);
              this.spawnSparkles(this.catX, b.y, '#9be4a8', 7);
            }
          }
          break;
        }
      }
    }

    // Scroll camera smoothly upward as cat climbs higher
    const targetCamTop = this.catY - this.height * 0.44;
    if (targetCamTop < this.doodleCameraY) {
      this.doodleCameraY += (targetCamTop - this.doodleCameraY) * Math.min(1, dt * 10);
    }
    if (this.catY < this.doodleMaxClimbY) {
      this.doodleMaxClimbY = this.catY;
    }

    // Zero-stress plush garland safety net at bottom of camera view!
    const bottomLimit = this.doodleCameraY + this.height - 40;
    if (this.catY > bottomLimit) {
      this.catY = bottomLimit;
      this.catVy = -860;
      this.squashScaleY = 1.25;
      soundEngine.playPillowBounce();
      this.spawnSparkles(this.catX, this.catY, '#ffd966', 16);
      this.addFloatingText(this.catX, this.catY - 40, 'Гілка підхопила! 🐾', '#ffe494');
    }

    this.populateDoodleBranchesUpTo(this.doodleCameraY - 320);
    const cullY = this.doodleCameraY + this.height + 160;
    compactInPlace(this.doodleBranches, (b) => !b.broken && b.y < cullY);

    // Collect treats along the tree climb!
    for (const item of this.collectibles) {
      if (item.collected) continue;
      item.y = item.baseY + Math.sin(this.elapsed * 4 + item.phase) * 5;
      if (Math.hypot(this.catX - item.x, this.catY - 32 - item.y) < item.radius + 32) {
        item.collected = true;
        this.doodleTreatsCount += 1;
        if (this.catVy > -560) this.catVy = -580;
        soundEngine.playCollect(this.doodleTreatsCount);
        this.spawnSparkles(item.x, item.y, '#ffd478', 11);
        this.addFloatingText(item.x, item.y - 10, '+1 ✨ Смаколик!', '#ffe494');
      }
    }
    compactInPlace(this.collectibles, (c) => !c.collected && c.y < cullY);

    // Gentle sideways clink on glass ornaments (never drops cat to doom!)
    for (const orn of this.ornaments) {
      if (orn.hitAlready) continue;
      orn.x += Math.sin(this.elapsed * 2.6 + orn.swayPhase) * 20 * dt;
      if (
        this.invulnTimer <= 0 &&
        Math.hypot(this.catX - orn.x, this.catY - 32 - orn.y) < orn.radius + 20
      ) {
        orn.hitAlready = true;
        this.invulnTimer = 0.9;
        this.catVx = this.catX < orn.x ? -220 : 220;
        soundEngine.playOrnamentClink();
        this.spawnSparkles(orn.x, orn.y, '#ff6b7a', 14);
        this.addFloatingText(orn.x, orn.y - 14, 'Дзинь! Кулька! 😹', '#ff9aa8');
      }
    }
    compactInPlace(this.ornaments, (o) => !o.hitAlready && o.y < cullY);

    // Progress percentage 0..100% toward the Golden Star Summit!
    this.collected = Math.min(
      100,
      Math.max(0, Math.round((-this.doodleMaxClimbY / -DOODLE_SUMMIT_Y) * 100)),
    );

    // Check touching the Golden Star & Secret Gift Box at the Tree Summit!
    if (this.catY <= DOODLE_SUMMIT_Y + 65) {
      this.collected = 100;
      soundEngine.playTreeBat();
      this.spawnSparkles(this.width * 0.5, DOODLE_SUMMIT_Y, '#ffd666', 36);
      this.addFloatingText(
        this.width * 0.5,
        DOODLE_SUMMIT_Y - 25,
        'Верхівку підкорено! 🌟🎁',
        '#ffe494',
      );
      this.pushHud(true);
      this.checkLevelGoalComplete();
    }
  }

  // ============================================================================
  // RUNNER MODE UPDATE (Levels 1, 2, 3, 5)
  // ============================================================================
  private findNearbyPillow(): PillowTrampoline | null {
    if (this.standingPillow) return this.standingPillow;
    for (const p of this.pillows) {
      const cx = p.x + p.width / 2;
      if (Math.abs(this.catX - cx) < p.width * 0.65 && Math.abs(this.catY - p.y) < 46) {
        return p;
      }
    }
    return null;
  }

  private tryConsumeJump(): void {
    if (this.jumpBufferTimer <= 0) return;

    const pillow = this.findNearbyPillow();
    if (pillow) {
      this.catVy = PILLOW_SUPER_JUMP_VY;
      this.onGround = false;
      this.standingPillow = null;
      this.coyoteTimer = 0;
      this.jumpsUsed = 1;
      this.jumpBufferTimer = 0;
      this.squashScaleY = 1.26;
      this.screenBounceY = 5.5;
      pillow.compressTimer = 0.32;
      triggerHaptic('medium');
      soundEngine.playPillowBounce();
      this.spawnSparkles(pillow.x + pillow.width / 2, pillow.y - 16, '#ff8da1', 16);
      this.addFloatingText(this.catX, this.catY - 56, 'Супер-стрибок! 🐾', '#ffb6c1');
      if (this.hintVisibleTimer > 1.0) this.hintVisibleTimer = 1.0;
      this.pushHud(true);
      return;
    }

    if (this.onGround || this.coyoteTimer > 0) {
      const iceBoost = this.activeSurface === 'ice' ? 1.1 : 1.0;
      const baseJump = this.character === 'kurt' ? -636 : JUMP_VY;
      this.catVy = baseJump * iceBoost;
      this.onGround = false;
      this.coyoteTimer = 0;
      this.jumpsUsed = 1;
      this.jumpBufferTimer = 0;
      this.squashScaleY = 1.16;
      soundEngine.playJump(false);
      this.spawnSparkles(
        this.catX - 10,
        this.catY - 6,
        this.activeSurface === 'ice' ? '#a8e6ff' : '#ffe5a3',
        7,
      );
      if (this.hintVisibleTimer > 1.4) this.hintVisibleTimer = 1.4;
      this.pushHud(true);
    } else if (this.jumpsUsed < 2) {
      // Kurt is the Parkour Master with a higher agile double-jump!
      this.catVy = this.character === 'kurt' ? -632 : DOUBLE_JUMP_VY;
      this.jumpsUsed = 2;
      this.jumpBufferTimer = 0;
      this.squashScaleY = 1.2;
      soundEngine.playJump(true);
      this.spawnSparkles(this.catX, this.catY - 14, CHARACTERS[this.character].sparkleColor, 12);
      if (this.character === 'kurt' && Math.random() < 0.28) {
        this.addFloatingText(this.catX, this.catY - 52, 'Паркур! 🐾', '#ffe59e');
      }
      this.pushHud(true);
    }
  }

  private updateRunnerMode(dt: number): void {
    const level = LEVELS[this.levelId];

    this.activeSurface = 'normal';
    if (this.onGround && Math.abs(this.catY - this.floorY) < 6) {
      for (const s of this.surfaces) {
        if (this.catX >= s.x && this.catX <= s.x + s.width) {
          this.activeSurface = s.kind;
          if (s.kind === 'snowdrift' && !s.triggeredPoof) {
            s.triggeredPoof = true;
            this.spawnSparkles(this.catX + 12, this.floorY - 8, '#eef7ff', 14);
            this.addFloatingText(this.catX, this.floorY - 56, 'Кучугура! ❄️', '#d6ecff');
          } else if (s.kind === 'ice' && !s.triggeredPoof) {
            s.triggeredPoof = true;
            soundEngine.playIceSlide();
            this.addFloatingText(this.catX, this.floorY - 56, 'Ковзанка! 💨', '#9be4ff');
          }
          break;
        }
      }
    }

    let speedMult = this.magnetTimer > 0 ? 1.12 : 1.0;
    if (this.character === 'murka') speedMult *= 1.04;
    if (this.comboCount >= 8) speedMult *= 1.06;
    if (this.activeSurface === 'ice') {
      speedMult *= 1.28;
      if (this.onGround && Math.random() < dt * 22) {
        this.spawnSparkles(this.catX - 18, this.floorY - 3, '#bfefff', 1);
      }
    } else if (this.activeSurface === 'snowdrift') {
      speedMult *= 0.74;
    }

    const speed = level.runSpeed * speedMult;
    this.scrollX += speed * dt;
    this.runAnimTimer += dt * (this.character === 'murka' ? 12.5 : 11.5) * speedMult;

    if (this.coyoteTimer > 0) this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
      this.tryConsumeJump();
    }

    const prevY = this.catY;
    const isGliding = !this.onGround && this.isPointerHeld && this.catVy > 20;
    // Murka's magnificent fluffy tail acts as a plush parachute in mid-air!
    const glideGrav = this.character === 'murka' ? 0.21 : GLIDE_GRAVITY_FACTOR;
    const glideMaxVy = this.character === 'murka' ? 82 : GLIDE_MAX_FALL_VY;
    const effGravity = isGliding ? GRAVITY * glideGrav : GRAVITY;
    this.catVy += effGravity * dt;
    if (isGliding && this.catVy > glideMaxVy) {
      this.catVy = glideMaxVy;
      if (Math.random() < dt * (this.character === 'murka' ? 28 : 18)) {
        this.spawnSparkles(
          this.catX - 28,
          this.catY - 26,
          CHARACTERS[this.character].sparkleColor,
          1,
        );
      }
    }
    this.catY += this.catVy * dt;

    let landedThisFrame = false;
    this.standingPillow = null;

    if (this.catVy >= 0) {
      for (const p of this.pillows) {
        const pillowSurfaceY = p.y - 22;
        const withinPillow = this.catX + 16 > p.x && this.catX - 16 < p.x + p.width;
        if (withinPillow && prevY <= pillowSurfaceY + 14 && this.catY >= pillowSurfaceY) {
          this.catY = pillowSurfaceY;
          this.catVy = 0;
          if (!this.onGround) landedThisFrame = true;
          this.onGround = true;
          this.jumpsUsed = 0;
          this.standingPillow = p;
          break;
        }
      }
    }

    if (!this.standingPillow && this.catVy >= 0) {
      for (const plat of this.platforms) {
        const withinX = this.catX + 20 > plat.x && this.catX - 20 < plat.x + plat.width;
        if (withinX && prevY <= plat.y + 13 && this.catY >= plat.y) {
          this.catY = plat.y;
          this.catVy = 0;
          if (!this.onGround) landedThisFrame = true;
          this.onGround = true;
          this.jumpsUsed = 0;
          break;
        }
      }
    }

    if (this.catY >= this.floorY) {
      this.catY = this.floorY;
      this.catVy = 0;
      if (!this.onGround) landedThisFrame = true;
      this.onGround = true;
      this.jumpsUsed = 0;
    } else if (!this.standingPillow) {
      const supportedByPlat = this.platforms.some(
        (p) =>
          Math.abs(this.catY - p.y) < 3 &&
          this.catX + 20 > p.x &&
          this.catX - 20 < p.x + p.width,
      );
      if (this.onGround && !supportedByPlat && this.catY < this.floorY) {
        this.onGround = false;
        this.coyoteTimer = 0.12;
        this.jumpsUsed = 1;
      }
    }

    if (landedThisFrame) {
      this.squashScaleY = 0.88;
      this.tryConsumeJump();
    }

    this.updateRunnerEntities(dt, speed);

    if (!this.levelEnding) {
      this.nextSpawnX -= speed * dt;
      if (this.nextSpawnX <= this.width + 80) {
        this.spawnNextRunnerWave();
      }
    } else {
      this.advanceLevelEnding(dt);
    }
  }

  private updateRunnerEntities(dt: number, speed: number): void {
    const catCenterX = this.catX;
    const catCenterY = this.catY - 34;

    for (const s of this.surfaces) s.x -= speed * dt;
    compactInPlace(this.surfaces, (s) => s.x + s.width > -140);

    for (const p of this.platforms) p.x -= speed * dt;
    compactInPlace(this.platforms, (p) => p.x + p.width > -140);

    for (const pillow of this.pillows) {
      pillow.x -= speed * dt;
      if (pillow.compressTimer > 0) pillow.compressTimer = Math.max(0, pillow.compressTimer - dt);
    }
    compactInPlace(this.pillows, (p) => p.x + p.width > -120);

    // Update Buddy Cat Cameos in background
    for (const cameo of this.buddyCameos) {
      cameo.x -= speed * dt;
      if (cameo.waveAnim > 0) cameo.waveAnim = Math.max(0, cameo.waveAnim - dt * 1.4);
      if (!this.levelEnding && !cameo.greeted && Math.abs(catCenterX - cameo.x) < 92) {
        cameo.greeted = true;
        cameo.waveAnim = 1;
        const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
        this.spawnSparkles(cameo.x, cameo.y - 44, CHARACTERS[buddyId].sparkleColor, 14);
        const greetText =
          cameo.spot === 'cabinet-lego'
            ? 'Курт: Лови привіт з полиці! 🧱💛'
            : cameo.spot === 'spruce-nibble'
              ? 'Мурка: Хрум-привіт із кущика! 🎄💛'
              : cameo.spot === 'chimney'
                ? 'Мур-привіт із теплого даху! 💛'
                : cameo.spot === 'market-window'
                  ? 'Тримай лапку на вдачу! ✨💛'
                  : 'Біжи до ялинки! Подарунок поруч! 🎁💛';
        this.addFloatingText(cameo.x, cameo.y - 76, greetText, '#ffe8a3');
      }
    }
    compactInPlace(this.buddyCameos, (c) => c.x > -140);

    // Update real-life Cat Quirk Props (Kurt's fridge + doorbell, showerhead, LEGO figures, Murka's pine trees)
    for (const prop of this.quirkProps) {
      if (prop.kind === 'lego-figure' && prop.triggered) {
        prop.x += (prop.vx - speed) * dt;
        prop.vy += GRAVITY * 0.85 * dt;
        prop.y += prop.vy * dt;
        prop.rot += prop.rotSpeed * dt;
        continue;
      }

      prop.x -= speed * dt;

      if (prop.kind === 'chew-tree') {
        if (Math.abs(prop.swingVel) > 0.02 || Math.abs(prop.swingAngle) > 0.005) {
          prop.swingVel += -45 * prop.swingAngle * dt;
          prop.swingVel *= Math.pow(0.09, dt);
          prop.swingAngle += prop.swingVel * dt;
        } else {
          prop.swingAngle = 0;
        }
      }

      if (this.levelEnding) continue;

      if (prop.kind === 'kurt-fridge') {
        if (!prop.doorbellRung && prop.x < this.width - 18) {
          prop.doorbellRung = true;
          soundEngine.playDoorbell();
          this.addFloatingText(
            Math.min(this.width - 115, prop.x + 20),
            prop.y - prop.height - 28,
            '🔔 Дзвінок у двері! На холодильник!',
            '#ffd978',
          );
        }
        if (
          !prop.triggered &&
          Math.abs(catCenterX - (prop.x + prop.width * 0.5)) < prop.width * 0.58 &&
          this.catY <= prop.y - prop.height + 10
        ) {
          prop.triggered = true;
          this.spawnSparkles(prop.x + prop.width * 0.5, prop.y - prop.height - 16, '#ffe066', 20);
          this.addProgress(
            1,
            prop.x + prop.width * 0.5,
            prop.y - prop.height - 34,
            this.character === 'kurt'
              ? 'Хтось прийшов! Я на холодильнику! ❄️😹 +1'
              : 'Сховалась на холодильнику Курта! ❄️😸 +1',
          );
        }
      } else if (prop.kind === 'lego-figure' && !prop.triggered) {
        if (Math.hypot(catCenterX - prop.x, catCenterY - (prop.y - 14)) < 44) {
          prop.triggered = true;
          prop.vx = 145 + Math.random() * 65;
          prop.vy = -255;
          prop.rotSpeed = 10.5;
          soundEngine.playLegoClatter();
          this.spawnSparkles(prop.x, prop.y - 16, '#ff6b6b', 14);
          this.addProgress(
            1,
            prop.x,
            prop.y - 32,
            this.character === 'kurt'
              ? 'Бамс! Лего з полиці! 🧱🐾 +1'
              : 'Оп! Змахнула Лего хвостом! 🧱😸 +1',
          );
        }
      } else if (prop.kind === 'chew-tree' && !prop.triggered) {
        if (Math.hypot(catCenterX - prop.x, catCenterY - (prop.y - 28)) < 48) {
          prop.triggered = true;
          prop.swingVel = 11;
          soundEngine.playTreeNibble();
          this.spawnSparkles(prop.x, prop.y - 30, '#6eeb9d', 16);
          this.addProgress(
            1,
            prop.x,
            prop.y - 56,
            this.character === 'murka'
              ? 'Хрум-хрум! Смачна ялинка! 🎄😹 +1'
              : 'Шурх лапою по ялинці! 🎄🐾 +1',
          );
        }
      }
    }
    compactInPlace(
      this.quirkProps,
      (p) => p.x + p.width > -140 && p.y < this.height + 120,
    );

    for (const q of this.questObjects) {
      q.x -= speed * dt;
      if (q.activated) {
        q.glowAnim += dt * 3;
        continue;
      }
      const qcx = q.x + q.width / 2;
      const qcy = q.y - q.height / 2;
      if (!this.levelEnding && Math.hypot(catCenterX - qcx, catCenterY - qcy) < 52) {
        q.activated = true;
        q.glowAnim = 0.01;
        this.questDone = Math.min(LEVELS[this.levelId].questTarget, this.questDone + 1);
        this.screenBounceY = -5;
        triggerHaptic('success');
        if (q.kind === 'lantern') {
          soundEngine.playLanternLight();
          this.spawnSparkles(qcx, qcy, '#ffd166', 24);
          this.addProgress(
            2,
            qcx,
            qcy - 20,
            `🏮 Ліхтарик ${this.questDone}/${LEVELS[this.levelId].questTarget}! +2 ✨`,
          );
        } else {
          soundEngine.playGoldenBell();
          this.spawnSparkles(qcx, qcy, '#ffe066', 28);
          this.addProgress(
            3,
            qcx,
            qcy - 20,
            `🔔 Дзвіночок ${this.questDone}/${LEVELS[this.levelId].questTarget}! +3 ✨`,
          );
        }
        this.checkLevelGoalComplete();
      }
    }
    compactInPlace(this.questObjects, (q) => q.x + q.width > -120);

    for (const item of this.collectibles) {
      if (item.collected) continue;
      item.x -= speed * dt;
      item.y = item.baseY + Math.sin(this.elapsed * 4.2 + item.phase) * 5;

      if (this.magnetTimer > 0 && item.kind !== 'star-magnet') {
        const mdx = catCenterX - item.x;
        const mdy = catCenterY - item.y;
        const dist = Math.hypot(mdx, mdy);
        if (dist < 245 && dist > 1) {
          const pull = 580 * dt;
          item.x += (mdx / dist) * pull;
          item.baseY += (mdy / dist) * pull;
          item.y = item.baseY;
        }
      }

      if (Math.hypot(catCenterX - item.x, catCenterY - item.y) < item.radius + 31) {
        item.collected = true;
        this.handleCollectItem(item.kind, item.x, item.y);
      }
    }
    compactInPlace(this.collectibles, (c) => !c.collected && c.x > -80);

    for (const orn of this.ornaments) {
      orn.x -= (speed + orn.rollingVx) * dt;
      orn.y =
        orn.anchorY !== null
          ? orn.baseY + Math.sin(this.elapsed * 3.4 + orn.swayPhase) * 8
          : orn.baseY;

      if (this.levelEnding || orn.hitAlready || this.invulnTimer > 0) continue;
      if (Math.hypot(catCenterX - orn.x, catCenterY - orn.y) < orn.radius + 21) {
        orn.hitAlready = true;
        this.triggerOrnamentClink(orn.x, orn.y);
      }
    }
    compactInPlace(this.ornaments, (o) => !o.hitAlready && o.x > -90);

    for (const obs of this.obstacles) {
      obs.x -= (speed + (obs.movingSpeed || 0)) * dt;
      if (this.levelEnding || obs.hitAlready) continue;

      const obsCenterX = obs.x + obs.width / 2;
      const obsTop = obs.y - obs.height;

      if (
        obs.santaHat &&
        this.catVy > -40 &&
        Math.abs(catCenterX - obsCenterX) < obs.width * 0.54 &&
        this.catY >= obsTop - 10 &&
        this.catY <= obsTop + 30
      ) {
        obs.hitAlready = true;
        this.catVy = VACUUM_TOP_BOUNCE_VY;
        this.onGround = false;
        this.jumpsUsed = 1;
        this.squashScaleY = 1.22;
        this.screenBounceY = 6;
        soundEngine.playPillowBounce();
        this.spawnSparkles(obsCenterX, obsTop, '#ffd966', 18);
        this.addProgress(2, obsCenterX, obsTop - 18, '+2 ✨ Санта-буст!');
        continue;
      }

      if (this.invulnTimer <= 0) {
        const halfW = obs.width * 0.27;
        const hitH = obs.height * 0.58;
        if (
          Math.abs(catCenterX - obsCenterX) < halfW + 19 &&
          this.catY > obs.y - hitH &&
          this.catY - 46 < obs.y
        ) {
          obs.hitAlready = true;
          this.triggerCuteBump();
        }
      }
    }
    compactInPlace(this.obstacles, (o) => o.x + o.width > -120);
  }

  // ============================================================================
  // LEVEL 4: VERTICAL SNOWFALL CATCHER MODE
  // ============================================================================
  private updateCatcherMode(dt: number): void {
    const keyDir = (this.keyRight ? 1 : 0) - (this.keyLeft ? 1 : 0);
    const maxRunSpeed = 450;

    if (keyDir !== 0) {
      this.catVx = keyDir * maxRunSpeed;
      this.catX = Math.max(34, Math.min(this.width - 34, this.catX + this.catVx * dt));
      this.catcherTargetX = this.catX;
    } else if (this.catcherTargetX !== null) {
      const diff = this.catcherTargetX - this.catX;
      if (Math.abs(diff) > 2.5) {
        const step = Math.sign(diff) * Math.min(Math.abs(diff), maxRunSpeed * dt);
        this.catVx = step / dt;
        this.catX = Math.max(34, Math.min(this.width - 34, this.catX + step));
      } else {
        this.catVx = 0;
      }
    }

    if (this.catVx > 14) this.catFacing = 1;
    else if (this.catVx < -14) this.catFacing = -1;

    const moveRatio = Math.min(1, Math.abs(this.catVx) / 220);
    this.runAnimTimer += dt * (2.5 + moveRatio * 12);

    if (!this.onGround || this.catVy !== 0) {
      this.catVy += GRAVITY * dt;
      this.catY += this.catVy * dt;
      if (this.catY >= this.floorY) {
        this.catY = this.floorY;
        this.catVy = 0;
        this.onGround = true;
        this.squashScaleY = 0.88;
      }
    }

    if (!this.levelEnding) {
      this.nextFallingTimer -= dt;
      if (this.nextFallingTimer <= 0) {
        this.spawnFallingSkyItem();
        this.nextFallingTimer = 0.44 + Math.random() * 0.28;
      }
    } else {
      this.advanceLevelEnding(dt);
    }

    const catCenterX = this.catX;
    const catCenterY = this.catY - 36;

    if (this.catcherBuddyCooldown > 0) {
      this.catcherBuddyCooldown = Math.max(0, this.catcherBuddyCooldown - dt);
    } else if (!this.levelEnding && Math.abs(catCenterX - (this.width - 38)) < 68) {
      this.catcherBuddyCooldown = 7.5;
      const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
      this.spawnSparkles(this.width - 38, this.floorY - 82, CHARACTERS[buddyId].sparkleColor, 10);
      this.addFloatingText(
        this.width - 78,
        this.floorY - 106,
        `${CHARACTERS[buddyId].name}: Лови сніжинку! 💛`,
        '#ffe8a3',
      );
    }

    for (const f of this.fallingItems) {
      if (f.done) continue;
      const isHazard = f.kind === 'ornament-hazard';
      const slowFactor = isHazard && this.slowMoTimer > 0 ? 0.52 : 1.0;

      f.y += f.vy * slowFactor * dt;
      f.x = f.baseX + Math.sin(this.elapsed * f.swayFreq + f.phase) * f.swayAmp;
      f.x = Math.max(26, Math.min(this.width - 26, f.x));

      if (!isHazard && this.magnetTimer > 0 && f.kind !== 'star-magnet') {
        const mdx = catCenterX - f.x;
        const mdy = catCenterY - f.y;
        const dist = Math.hypot(mdx, mdy);
        if (dist < 230 && dist > 1) {
          f.baseX += (mdx / dist) * 460 * dt;
          f.y += (mdy / dist) * 460 * dt;
        }
      }

      const hitRadius = f.kind === 'ornament-hazard' ? f.radius + 18 : f.radius + 32;
      if (Math.hypot(catCenterX - f.x, catCenterY - f.y) < hitRadius) {
        f.done = true;
        if (f.kind === 'ornament-hazard') {
          if (this.invulnTimer <= 0 && !this.levelEnding) {
            this.triggerOrnamentClink(f.x, f.y);
          }
        } else if (f.kind === 'snowflake') {
          this.slowMoTimer = 3.6;
          soundEngine.playSnowflakeCatch();
          this.spawnSparkles(f.x, f.y, '#9be4ff', 18);
          this.addProgress(2, f.x, f.y - 10, '+2 ❄️ Сніговий спокій!');
        } else {
          this.handleCollectItem(f.kind, f.x, f.y);
        }
      } else if (f.y > this.floorY + 26) {
        f.done = true;
      }
    }

    compactInPlace(this.fallingItems, (f) => !f.done);
  }

  private spawnFallingSkyItem(): void {
    const roll = Math.random();
    let kind: FallingKind;
    if (roll < 0.21) kind = 'ornament-hazard';
    else if (roll < 0.54) kind = 'treat';
    else if (roll < 0.84) kind = 'tangerine';
    else if (roll < 0.96 || this.magnetTimer > 0.5) kind = 'snowflake';
    else kind = 'star-magnet';

    const margin = 38;
    const baseX = margin + Math.random() * Math.max(60, this.width - margin * 2);
    const isOrnament = kind === 'ornament-hazard';

    this.fallingItems.push({
      id: this.nextEntityId++,
      kind,
      x: baseX,
      baseX,
      y: -30,
      vy: isOrnament ? 195 + Math.random() * 75 : 155 + Math.random() * 68,
      swayAmp: isOrnament ? 6 + Math.random() * 8 : 14 + Math.random() * 18,
      swayFreq: 1.8 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
      radius: isOrnament ? 19 : 22,
      done: false,
    });
  }

  // ============================================================================
  // SHARED REWARDS, COMBOS, HAZARDS & ORGANIC WAVE SPAWNER
  // ============================================================================
  private handleCollectItem(kind: CollectibleKind, x: number, y: number): void {
    if (kind === 'star-magnet') {
      this.magnetTimer = 5.5;
      soundEngine.playMagnetPowerup();
      this.spawnSparkles(x, y, '#ffe066', 22);
      this.addProgress(1, x, y - 10, '🌟 Тигидик-магніт!');
      return;
    }

    this.comboCount += 1;
    if (this.comboCount === 8) {
      soundEngine.playComboActivate();
      this.addFloatingText(this.catX, this.catY - 78, '🔥 Пухнасте Комбо x2!', '#ffd166');
    }

    const comboBonus = this.comboCount >= 8 && this.comboCount % 2 === 0 ? 2 : 1;

    if (kind === 'snowflake') {
      soundEngine.playSnowflakeCatch();
      this.spawnSparkles(x, y, '#9be4ff', 14);
      this.addProgress(comboBonus, x, y - 8, comboBonus > 1 ? '+2 ❄️ Комбо!' : '+1 ❄️');
    } else {
      const sparkColor = kind === 'tangerine' ? '#ffa33f' : '#ffd478';
      this.spawnSparkles(x, y, sparkColor, 11);
      this.addProgress(comboBonus, x, y - 8, comboBonus > 1 ? '+2 ✨ Комбо!' : '+1 ✨');
    }
  }

  private addProgress(amount: number, fxX: number, fxY: number, label: string): void {
    if (this.levelEnding) return;
    const lvl = LEVELS[this.levelId];
    this.collected = Math.min(lvl.targetItems, this.collected + amount);
    this.screenBounceY = -3.2;
    soundEngine.playCollect(this.collected);
    this.addFloatingText(fxX, fxY, label, '#ffe494');
    this.pushHud(true);
    this.checkLevelGoalComplete();
  }

  private checkLevelGoalComplete(): void {
    if (this.levelEnding) return;
    const lvl = LEVELS[this.levelId];
    if (this.collected >= lvl.targetItems && this.questDone >= lvl.questTarget) {
      this.levelEnding = true;
      this.levelEndTimer = this.levelId === TOTAL_LEVELS ? 0.85 : 1.0;

      for (const o of this.obstacles) {
        this.spawnSparkles(o.x + o.width / 2, o.y - o.height / 2, '#ffd978', 8);
      }
      for (const orn of this.ornaments) {
        this.spawnSparkles(orn.x, orn.y, '#ff8da1', 8);
      }
      this.obstacles.length = 0;
      this.ornaments.length = 0;
      this.fallingItems = this.fallingItems.filter((f) => f.kind !== 'ornament-hazard');

      if (!isSecretLevel(this.levelId) && this.levelId === TOTAL_LEVELS) {
        // Level 8 transitions directly into the Christmas Tree jump cutscene
      } else {
        soundEngine.playLevelClear();
        const fxY = lvl.mode === 'doodle' ? this.catY - 45 : this.floorY - 120;
        const clearMsg =
          lvl.mode === 'kurt-bath'
            ? 'Лійку переможено! 🚿🏆'
            : lvl.mode === 'murka-mallorca'
              ? 'Сніданок на Майорці врятовано! 🏝️🏆'
              : 'Рівень пройдено! 🎉';
        this.addFloatingText(this.width * 0.5, fxY, clearMsg, '#8bf0be');
      }
    }
  }

  private advanceLevelEnding(dt: number): void {
    this.levelEndTimer -= dt;
    if (this.levelEndTimer <= 0) {
      if (this.levelId !== TOTAL_LEVELS) {
        this.screen = 'level-clear';
        this.callbacks.onLevelClear(this.levelId);
      } else {
        this.beginTreeFinaleCutscene();
      }
    }
  }

  private triggerOrnamentClink(x: number, y: number): void {
    this.comboCount = 0;
    this.collected = Math.max(0, this.collected - 1);
    this.catVy = LEVELS[this.levelId].mode === 'runner' ? -330 : -240;
    this.onGround = false;
    this.invulnTimer = 1.15;
    this.startledTimer = 0.45;
    this.squashScaleY = 1.18;
    this.screenBounceY = 6;
    soundEngine.playOrnamentClink();
    triggerHaptic('medium');
    this.spawnSparkles(x, y, '#ff5c72', 16);
    this.addFloatingText(this.catX, this.catY - 66, 'Дзинь! Іграшка -1 😹', '#ff9aa8');
    this.pushHud(true);
  }

  private triggerCuteBump(): void {
    this.comboCount = 0;
    this.catVy = -360;
    this.onGround = false;
    // Murka's extra fluffy coat cushions clumsy bumps slightly longer!
    this.invulnTimer = this.character === 'murka' ? 1.45 : 1.2;
    this.startledTimer = 0.45;
    this.squashScaleY = 1.18;
    this.screenBounceY = 5.5;
    soundEngine.playBump();
    const pool = this.character === 'murka' ? MURKA_BUMP_REACTIONS : KURT_BUMP_REACTIONS;
    const msg = pool[Math.floor(Math.random() * pool.length)];
    this.addFloatingText(this.catX + 8, this.catY - 64, msg, '#ffd1dc');
    this.spawnSparkles(this.catX, this.catY - 24, '#ffb6c1', 10);
    this.pushHud(true);
  }

  private pickEdibleKind(): CollectibleKind {
    const allowSnow = LEVELS[this.levelId].hasSnowflakes;
    const r = Math.random();
    if (allowSnow && r < 0.24) return 'snowflake';
    return r < 0.62 ? 'treat' : 'tangerine';
  }

  private spawnRandomTreatPattern(startX: number, surfaceY: number): number {
    const pattern = Math.floor(Math.random() * 7);

    if (pattern === 0) {
      const high = Math.random() < 0.5;
      const y = surfaceY - (high ? 95 + Math.random() * 35 : 30);
      this.pushCollectible(this.pickEdibleKind(), startX + 20, y);
      return 90;
    }

    if (pattern === 1) {
      const y0 = surfaceY - 34;
      this.pushCollectible(this.pickEdibleKind(), startX, y0);
      this.pushCollectible(this.pickEdibleKind(), startX + 54, y0 - 46);
      return 130;
    }

    if (pattern === 2) {
      const count = 2 + Math.floor(Math.random() * 4);
      let cx = startX;
      for (let i = 0; i < count; i++) {
        const yJitter = (Math.random() - 0.5) * 34;
        const y = surfaceY - 68 + Math.sin(i * 1.2) * 28 + yJitter;
        this.pushCollectible(this.pickEdibleKind(), cx, Math.min(surfaceY - 26, y));
        cx += 42 + Math.random() * 28;
      }
      return cx - startX + 40;
    }

    if (pattern === 3) {
      const count = 4 + (Math.random() < 0.5 ? 1 : 0);
      for (let i = 0; i < count; i++) {
        const y = surfaceY - 165 + i * 24 + (Math.random() - 0.5) * 10;
        this.pushCollectible(this.pickEdibleKind(), startX + i * 52, y);
      }
      return count * 52 + 40;
    }

    if (pattern === 4) {
      for (let i = 0; i < 4; i++) {
        const y = surfaceY - (i % 2 === 0 ? 32 : 98 + Math.random() * 20);
        this.pushCollectible(this.pickEdibleKind(), startX + i * 48, y);
      }
      return 220;
    }

    if (pattern === 5) {
      this.pushCollectible(this.pickEdibleKind(), startX, surfaceY - 30);
      this.pushCollectible(this.pickEdibleKind(), startX + 42, surfaceY - 30);
      this.pushCollectible(this.pickEdibleKind(), startX + 124, surfaceY - 96);
      this.pushCollectible(this.pickEdibleKind(), startX + 168, surfaceY - 96);
      return 215;
    }

    const cy = surfaceY - 88;
    const offsets = [
      [0, 0],
      [34, -26],
      [34, 26],
      [68, 0],
      [104, -14],
    ];
    for (const [ox, oy] of offsets) {
      this.pushCollectible(this.pickEdibleKind(), startX + ox, cy + oy);
    }
    return 150;
  }

  private pushCollectible(kind: CollectibleKind, x: number, y: number): void {
    this.collectibles.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      baseY: y,
      radius: 21,
      phase: Math.random() * Math.PI * 2,
      collected: false,
    });
  }

  private spawnQuirkProp(
    kind: CatQuirkProp['kind'],
    x: number,
    y: number,
    width = 44,
    height = 48,
  ): void {
    this.quirkProps.push({
      id: this.nextEntityId++,
      kind,
      x,
      y,
      width,
      height,
      triggered: false,
      doorbellRung: false,
      vx: 0,
      vy: 0,
      rot: 0,
      rotSpeed: 0,
      swingAngle: 0,
      swingVel: 0,
      colorVariant: Math.floor(Math.random() * 3),
    });
  }

  private maybeSpawnRunnerBuddyCameo(anchorX: number): void {
    if (this.wavesSinceCameo < 4) return;
    this.wavesSinceCameo = 0;
    const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
    let spot: BuddyCameo['spot'] = 'hearth-rug';
    let y = this.floorY - 12;

    if (this.levelId === 1) {
      if (buddyId === 'kurt') {
        spot = 'cabinet-lego';
        y = this.floorY - 166;
      } else {
        spot = 'spruce-nibble';
        y = this.floorY - 8;
      }
    } else if (this.levelId === 2) {
      spot = 'chimney';
      y = this.floorY - 88;
    } else if (this.levelId === 3) {
      spot = 'market-window';
      y = this.floorY - 94;
    } else {
      spot = 'hearth-rug';
      y = this.floorY - 10;
    }

    this.buddyCameos.push({
      id: this.nextEntityId++,
      x: anchorX,
      y,
      spot,
      greeted: false,
      waveAnim: 0,
    });
  }

  private spawnNextRunnerWave(): void {
    const level = LEVELS[this.levelId];
    const startX = Math.max(this.width + 75, this.nextSpawnX);
    this.wavesSinceQuest += 1;
    this.wavesSpawned += 1;
    this.wavesSinceCameo += 1;

    // Level 1 signature event: Doorbell rings -> Kurt's tall Refrigerator safe perch!
    if (this.levelId === 1 && (this.wavesSpawned === 2 || this.wavesSpawned === 8)) {
      this.pillows.push({
        id: this.nextEntityId++,
        x: startX + 10,
        y: this.floorY,
        width: 74,
        height: 44,
        compressTimer: 0,
      });
      const fridgeX = startX + 122;
      const fridgeW = 94;
      const fridgeH = 134;
      this.spawnQuirkProp('kurt-fridge', fridgeX, this.floorY, fridgeW, fridgeH);
      this.platforms.push({
        id: this.nextEntityId++,
        x: fridgeX - 2,
        y: this.floorY - fridgeH,
        width: fridgeW + 4,
        height: 12,
        style: 'shelf',
      });
      this.pushCollectible('treat', fridgeX + 26, this.floorY - fridgeH - 28);
      this.pushCollectible('tangerine', fridgeX + 68, this.floorY - fridgeH - 28);
      this.nextSpawnX = fridgeX + fridgeW + 165;
      return;
    }

    const needsQuest = level.questTarget > 0 && this.questDone < level.questTarget;
    const forceQuestNow =
      needsQuest && (this.wavesSinceQuest >= 3 || this.collected >= level.targetItems - 4);

    if (level.hasIceAndSnow && !forceQuestNow && Math.random() < 0.42) {
      const isIce = Math.random() < 0.58;
      const patchW = isIce ? 170 + Math.random() * 65 : 88 + Math.random() * 30;
      this.surfaces.push({
        id: this.nextEntityId++,
        kind: isIce ? 'ice' : 'snowdrift',
        x: startX,
        y: this.floorY,
        width: patchW,
      });

      this.spawnRandomTreatPattern(startX + 30, this.floorY - (isIce ? 25 : 55));
      if (Math.random() < 0.55) {
        this.spawnHangingOrnament(startX + patchW + 55, this.floorY - 92);
      }
      this.maybeSpawnRunnerBuddyCameo(startX + patchW * 0.5);
      this.nextSpawnX = startX + patchW + 170 + Math.random() * 60;
      return;
    }

    if ((level.hasPlatforms && Math.random() < 0.46) || forceQuestNow) {
      let cursorX = startX;

      if (level.hasPillows) {
        this.pillows.push({
          id: this.nextEntityId++,
          x: cursorX,
          y: this.floorY,
          width: 76,
          height: 46,
          compressTimer: 0,
        });
        cursorX += 126;
      }

      const shelfW = 200 + Math.random() * 95;
      const shelfY = this.floorY - (level.hasPillows ? 142 + Math.random() * 20 : 104);
      const styleStyle =
        this.levelId === 1
          ? 'shelf'
          : this.levelId === 2
            ? 'rooftop'
            : this.levelId === 3
              ? 'awning'
              : 'mantel';

      this.platforms.push({
        id: this.nextEntityId++,
        x: cursorX,
        y: shelfY,
        width: shelfW,
        height: 16,
        style: styleStyle,
      });

      // Place colorful LEGO figures on apartment shelves & fireplace mantels for Kurt to knock off!
      if ((this.levelId === 1 || this.levelId === 8) && Math.random() < 0.78) {
        this.spawnQuirkProp('lego-figure', cursorX + shelfW * 0.74, shelfY, 24, 30);
      }

      if (needsQuest && (forceQuestNow || Math.random() < 0.65)) {
        this.wavesSinceQuest = 0;
        if (level.questKind === 'lantern') {
          this.questObjects.push({
            id: this.nextEntityId++,
            kind: 'lantern',
            x: cursorX + shelfW * 0.5 - 26,
            y: shelfY,
            width: 52,
            height: 64,
            activated: false,
            glowAnim: 0,
          });
        } else if (level.questKind === 'bell') {
          this.questObjects.push({
            id: this.nextEntityId++,
            kind: 'bell',
            x: cursorX + shelfW * 0.5 - 28,
            y: shelfY - 56,
            anchorY: Math.max(44, shelfY - 190),
            width: 56,
            height: 58,
            activated: false,
            glowAnim: 0,
          });
        }
      }

      this.spawnRandomTreatPattern(cursorX + 18, shelfY);

      if (Math.random() < 0.6) {
        if (Math.random() < 0.45) {
          this.spawnGroundOrnament(cursorX + 75, this.floorY);
        } else {
          this.spawnObstacle(
            cursorX + 70,
            this.floorY,
            this.levelId === 2 ? 'plant' : 'slipper',
          );
        }
      }

      this.maybeSpawnRunnerBuddyCameo(cursorX + shelfW + 65);
      this.nextSpawnX = cursorX + shelfW + 150 + Math.random() * 65;
      return;
    }

    if (level.hasStarMagnet && this.magnetTimer <= 0.5 && Math.random() < 0.24) {
      this.pushCollectible('star-magnet', startX + 36, this.floorY - 124);
      const span = this.spawnRandomTreatPattern(startX + 115, this.floorY);
      this.nextSpawnX = startX + 130 + span + 110;
      return;
    }

    // Fluffy mini Christmas tree branch for Murka's tree-chewing habit!
    if ((this.levelId === 1 || this.levelId === 3 || this.levelId === 8) && Math.random() < 0.3) {
      this.spawnQuirkProp('chew-tree', startX + 52, this.floorY, 48, 62);
      const span = this.spawnRandomTreatPattern(startX + 125, this.floorY);
      this.maybeSpawnRunnerBuddyCameo(startX + 190);
      this.nextSpawnX = startX + 140 + span + 105;
      return;
    }

    if (Math.random() < 0.36) {
      if (Math.random() < 0.62) {
        const lowHang = Math.random() < 0.5;
        this.spawnHangingOrnament(startX + 75, this.floorY - (lowHang ? 52 : 118));
      } else {
        this.spawnGroundOrnament(startX + 90, this.floorY);
      }
      const span = this.spawnRandomTreatPattern(startX + 135, this.floorY);
      this.nextSpawnX = startX + 145 + span + 110;
      return;
    }

    const obsPool: ObstacleKind[] =
      this.levelId === 1
        ? ['slipper', 'vacuum', 'gifts']
        : this.levelId === 2
          ? ['plant', 'gifts', 'slipper']
          : ['vacuum', 'gifts', 'plant'];

    const chosenObs = obsPool[Math.floor(Math.random() * obsPool.length)];
    this.spawnObstacle(startX + 60, this.floorY, chosenObs);
    const span = this.spawnRandomTreatPattern(startX + 15, this.floorY - 48);
    this.maybeSpawnRunnerBuddyCameo(startX + 185);

    this.nextSpawnX = startX + Math.max(240, span + 95) + Math.random() * 75;
  }

  private spawnHangingOrnament(x: number, baubleY: number): void {
    this.ornaments.push({
      id: this.nextEntityId++,
      x,
      y: baubleY,
      baseY: baubleY,
      radius: 20,
      anchorY: Math.max(46, this.floorY * 0.1),
      swayPhase: Math.random() * Math.PI * 2,
      rollingVx: 0,
      hitAlready: false,
    });
  }

  private spawnGroundOrnament(x: number, groundY: number): void {
    this.ornaments.push({
      id: this.nextEntityId++,
      x,
      y: groundY - 21,
      baseY: groundY - 21,
      radius: 20,
      anchorY: null,
      swayPhase: 0,
      rollingVx: 10,
      hitAlready: false,
    });
  }

  private spawnObstacle(x: number, groundY: number, kind: ObstacleKind): void {
    const dims: Record<ObstacleKind, { w: number; h: number }> = {
      slipper: { w: 72, h: 46 },
      vacuum: { w: 78, h: 48 },
      gifts: { w: 72, h: 68 },
      plant: { w: 66, h: 78 },
    };
    const d = dims[kind];
    const isSantaVac = kind === 'vacuum' && LEVELS[this.levelId].hasSantaVacuum;
    this.obstacles.push({
      id: this.nextEntityId++,
      kind,
      x,
      y: groundY,
      width: d.w,
      height: d.h,
      santaHat: isSantaVac,
      movingSpeed: isSantaVac ? 36 : 0,
    });
  }

  // ============================================================================
  // FINALE TREE CUTSCENE & PARTICLES
  // ============================================================================
  private beginTreeFinaleCutscene(): void {
    this.screen = 'finale-tree';
    this.callbacks.onEnterTreeFinale();
    this.clearEntities();

    this.catFacing = 1;
    this.treeX = this.width + 130;
    this.treeTargetX = Math.round(Math.min(this.width * 0.69, this.width - 102));
    this.treeShakeTimer = 0;
    this.finalePhase = 'approach';
    this.finaleTimer = 0;
    this.finaleGiftTriggered = false;
    this.invulnTimer = 0;
    this.startledTimer = 0;
  }

  private triggerCatJumpOntoTree(): void {
    if (this.finalePhase !== 'wait-tree-tap') return;
    triggerHaptic('medium', { skipNativeSwitch: true });
    this.finalePhase = 'jump-on-tree';
    this.finaleTimer = 0;
    this.finaleJumpStartX = this.catX;
    this.finaleJumpStartY = this.catY;
    this.finaleGiftTriggered = false;
    this.onGround = false;
    this.squashScaleY = 1.24;
    soundEngine.playJump(true);
    this.spawnSparkles(this.catX, this.catY - 16, '#ffe5a3', 14);
  }

  private updateTreeFinale(dt: number): void {
    this.finaleTimer += dt;
    if (this.treeShakeTimer > 0) {
      this.treeShakeTimer = Math.max(0, this.treeShakeTimer - dt);
    }

    if (this.finalePhase === 'approach') {
      if (this.catY < this.floorY) {
        this.catVy += GRAVITY * dt;
        this.catY = Math.min(this.floorY, this.catY + this.catVy * dt);
        if (this.catY >= this.floorY) {
          this.catVy = 0;
          this.onGround = true;
        }
      }

      this.scrollX += 150 * dt;
      this.runAnimTimer += dt * 11;
      this.treeX += (this.treeTargetX - this.treeX) * Math.min(1, dt * 3.4);

      const desiredCatX = this.treeTargetX - 114;
      this.catX += (desiredCatX - this.catX) * Math.min(1, dt * 3.2);

      this.battedGiftX = this.treeX - 18;
      this.battedGiftY = this.floorY - 148;

      if (Math.abs(this.treeX - this.treeTargetX) < 5 && Math.abs(this.catX - desiredCatX) < 7) {
        this.treeX = this.treeTargetX;
        this.catX = desiredCatX;
        this.catY = this.floorY;
        this.onGround = true;
        this.finalePhase = 'wait-tree-tap';
        this.finaleTimer = 0;
        if (this.character === 'murka') {
          soundEngine.playTreeNibble();
          this.addFloatingText(this.catX + 14, this.catY - 96, 'Хрум гілочку… Стрибаємо! 🎄😹', '#9bf6bd');
        } else {
          this.addFloatingText(this.catX + 14, this.catY - 96, 'Паркур на ялинку готовий! 🎄🐾', '#ffe59e');
        }
      }
    } else if (this.finalePhase === 'wait-tree-tap') {
      // Cat waits excitedly by the Christmas tree while tree sparkles inviting a tap!
      this.battedGiftX = this.treeX - 18;
      this.battedGiftY = this.floorY - 148;
      if (Math.random() < dt * 10) {
        this.spawnSparkles(
          this.treeX + (Math.random() - 0.5) * 90,
          this.floorY - 60 - Math.random() * 170,
          '#ffe082',
          1,
        );
      }
    } else if (this.finalePhase === 'jump-on-tree') {
      // Animated parabolic leap RIGHT ONTO the Christmas tree branches!
      const jumpDuration = 0.46;
      const targetBranchX = this.treeX - 22;
      const targetBranchY = this.floorY - 134;

      if (this.finaleTimer <= jumpDuration) {
        const t = this.finaleTimer / jumpDuration;
        this.catX = this.finaleJumpStartX + (targetBranchX - this.finaleJumpStartX) * t;
        const linearY = this.finaleJumpStartY + (targetBranchY - this.finaleJumpStartY) * t;
        const arcLift = Math.sin(t * Math.PI) * 86;
        this.catY = linearY - arcLift;
      } else {
        this.catX = targetBranchX;
        this.catY = targetBranchY;

        if (!this.finaleGiftTriggered) {
          this.finaleGiftTriggered = true;
          this.treeShakeTimer = 0.55;
          this.screenBounceY = 6;
          soundEngine.playTreeBat();
          this.addFloatingText(this.treeX, this.floorY - 225, 'Стриб на ялинку! 🎄🐾', '#ffe494');
          this.spawnSparkles(this.battedGiftX, this.battedGiftY, '#ffd666', 32);
          this.spawnSparkles(this.treeX, this.floorY - 135, '#6eeb9d', 18);
        }

        if (this.finaleTimer >= 0.82) {
          this.finalePhase = 'gift-drop';
          this.finaleTimer = 0;
          // Cat hops gracefully back down to carpet beside the falling gift box
          this.catVy = -210;
          this.battedGiftVx = -68;
          this.battedGiftVy = -250;
          this.battedGiftRot = 0;
          for (let i = 0; i < 45; i++) {
            this.particles.push({
              x: this.treeX - 20 + (Math.random() - 0.5) * 115,
              y: this.floorY - 155 + (Math.random() - 0.5) * 85,
              vx: (Math.random() - 0.5) * 240,
              vy: -120 - Math.random() * 240,
              size: 4 + Math.random() * 4,
              color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
              alpha: 1,
              life: 0,
              maxLife: 1.8 + Math.random() * 0.7,
            });
          }
        }
      }
    } else if (this.finalePhase === 'gift-drop') {
      // Settle cat smoothly back onto carpet
      if (this.catY < this.floorY) {
        this.catX += (this.treeTargetX - 108 - this.catX) * Math.min(1, dt * 4);
        this.catVy += GRAVITY * dt;
        this.catY = Math.min(this.floorY, this.catY + this.catVy * dt);
        if (this.catY >= this.floorY) {
          this.catVy = 0;
          this.onGround = true;
        }
      }

      this.battedGiftVy += 980 * dt;
      this.battedGiftX += this.battedGiftVx * dt;
      this.battedGiftY += this.battedGiftVy * dt;
      this.battedGiftRot += -3.4 * dt;

      const giftFloor = this.floorY - 26;
      if (this.battedGiftY >= giftFloor) {
        this.battedGiftY = giftFloor;
        if (Math.abs(this.battedGiftVy) > 90) {
          this.battedGiftVy = -this.battedGiftVy * 0.38;
          this.battedGiftVx *= 0.5;
          this.spawnSparkles(this.battedGiftX, giftFloor + 12, '#ffe082', 10);
        } else {
          this.battedGiftVy = 0;
          this.battedGiftVx = 0;
          this.battedGiftRot = 0;
        }
      }

      if (this.finaleTimer >= 1.4) {
        this.finalePhase = 'done';
        this.screen = 'gift-box';
        this.callbacks.onTreeFinaleComplete();
      }
    }
  }

  private spawnSparkles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 35 + Math.random() * 135;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 35,
        size: 2.2 + Math.random() * 3.2,
        color,
        alpha: 1,
        life: 0,
        maxLife: 0.45 + Math.random() * 0.35,
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -54,
      text,
      color,
      life: 0,
      maxLife: 1.0,
    });
  }

  private updateParticlesAndTexts(dt: number): void {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.alpha = Math.max(0, 1 - p.life / p.maxLife);
    }
    compactInPlace(this.particles, (p) => p.life < p.maxLife);

    for (const ft of this.floatingTexts) {
      ft.life += dt;
      ft.y += ft.vy * dt;
    }
    compactInPlace(this.floatingTexts, (ft) => ft.life < ft.maxLife);
  }

  private pushHud(force: boolean): void {
    if (!force && this.elapsed - this.lastHudPush < 0.12) return;
    this.lastHudPush = this.elapsed;

    const lvl = LEVELS[this.levelId];
    let computedHint: string | null = this.hintVisibleTimer > 0 ? lvl.startHint : null;
    if (
      !this.levelEnding &&
      this.collected >= lvl.targetItems &&
      lvl.questTarget > 0 &&
      this.questDone < lvl.questTarget
    ) {
      const rem = lvl.questTarget - this.questDone;
      if (lvl.questKind === 'lantern') {
        computedHint =
          rem === 1
            ? 'Смаколики зібрано! Запали ще 1 ліхтарик на даху 🏮'
            : `Смаколики зібрано! Запали ще ${rem} ліхтарики на дахах 🏮`;
      } else if (lvl.questKind === 'bell') {
        computedHint =
          rem === 1
            ? 'Смаколики зібрано! Дзенькни у стрибку ще по 1 дзвіночку 🔔'
            : `Смаколики зібрано! Дзенькни у стрибку ще по ${rem} дзвіночках 🔔`;
      }
    }

    const next: HudSnapshot = {
      level: this.levelId,
      mode: lvl.mode,
      collected: this.collected,
      target: lvl.targetItems,
      progressUnitIcon: lvl.progressUnitIcon,
      zoneLabel: getLevelZoneName(this.levelId, this.collected),
      magnetSecondsLeft: Math.ceil(this.magnetTimer),
      slowMoSecondsLeft: Math.ceil(this.slowMoTimer),
      comboCount: this.comboCount,
      comboActive: this.comboCount >= 8,
      questDone: this.questDone,
      questTarget: lvl.questTarget,
      questIcon: lvl.questIcon,
      stealthState: lvl.mode === 'stealth' ? this.stealthState : undefined,
      hintText: computedHint,
    };

    const prev = this.lastHudSent;
    if (
      !force &&
      prev &&
      prev.level === next.level &&
      prev.collected === next.collected &&
      prev.zoneLabel === next.zoneLabel &&
      prev.magnetSecondsLeft === next.magnetSecondsLeft &&
      prev.slowMoSecondsLeft === next.slowMoSecondsLeft &&
      prev.comboActive === next.comboActive &&
      prev.questDone === next.questDone &&
      prev.stealthState === next.stealthState &&
      prev.hintText === next.hintText
    ) {
      return;
    }

    this.lastHudSent = next;
    this.callbacks.onHudUpdate(next);
  }

  // ============================================================================
  // RENDERING DISPATCH
  // ============================================================================
  private render(): void {
    const cw = this.canvas.clientWidth;
    const ch = this.canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    if (
      cw > 0 &&
      ch > 0 &&
      (Math.abs(cw - this.width) >= 1 ||
        Math.abs(ch - this.height) >= 1 ||
        Math.abs(dpr - this.currentDpr) > 0.01)
    ) {
      this.handleResize();
    }

    const ctx = this.ctx;
    const mode = LEVELS[this.levelId].mode;
    const climbRatio =
      mode === 'doodle' && this.screen === 'playing'
        ? Math.min(1, -this.doodleMaxClimbY / -DOODLE_SUMMIT_Y)
        : 0;

    ctx.save();
    ctx.translate(0, this.screenBounceY);

    // 1. Scenic Biome Background
    this.room.render(
      ctx,
      this.width,
      this.height + 16,
      this.floorY,
      this.scrollX,
      this.elapsed,
      this.levelId,
      this.collected,
      climbRatio,
    );

    if (this.screen === 'playing' && mode === 'doodle') {
      this.renderDoodleScene(ctx);
      ctx.restore();
      return;
    }

    if (this.screen === 'playing' && mode === 'shell') {
      this.renderShellScene(ctx);
      this.renderParticlesAndTexts(ctx);
      ctx.restore();
      return;
    }

    if (this.screen === 'playing' && mode === 'stealth') {
      this.renderStealthScene(ctx);
      this.renderParticlesAndTexts(ctx);
      ctx.restore();
      return;
    }

    if (this.screen === 'playing' && mode === 'kurt-bath') {
      this.renderKurtBathScene(ctx);
      this.renderParticlesAndTexts(ctx);
      ctx.restore();
      return;
    }

    if (this.screen === 'playing' && mode === 'murka-mallorca') {
      this.renderMurkaMallorcaScene(ctx);
      this.renderParticlesAndTexts(ctx);
      ctx.restore();
      return;
    }

    // Standard Runner / Catcher / Select / Finale rendering
    this.renderBuddyCameos(ctx);
    if (this.screen === 'playing' && mode === 'catcher') {
      this.renderCatcherBuddy(ctx);
    }
    this.renderSurfaces(ctx);
    this.renderPlatforms(ctx);
    this.renderQuirkProps(ctx);
    this.renderPillows(ctx);
    this.renderQuestObjects(ctx);
    this.renderObstacles(ctx);
    this.renderOrnamentHazards(ctx);
    this.renderCollectibles(ctx);
    this.renderFallingItems(ctx);

    if (
      this.screen === 'finale-tree' ||
      this.screen === 'gift-box' ||
      this.screen === 'gift-card'
    ) {
      this.renderTreeFinaleProps(ctx);
    }

    // Hide background canvas cat on menu overlays and level-clear modal (those render foreground cat portraits)
    if (
      this.screen !== 'select' &&
      this.screen !== 'intro' &&
      this.screen !== 'level-clear'
    ) {
      this.renderCat(ctx);
    }
    this.renderParticlesAndTexts(ctx);

    ctx.restore();
  }

  // ============================================================================
  // RENDER LEVEL 6: STEALTH ("👀 Тихий тигидик" with Viktoriia!)
  // ============================================================================
  private renderStealthScene(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const vikX = this.width * 0.56;
    const vikFloorY = this.floorY - 24;

    // Spotlight inspection cone when Viktoriia is awake & looking!
    if (this.stealthState === 'looking') {
      ctx.save();
      const cone = ctx.createLinearGradient(vikX - 20, vikFloorY - 175, this.catX, this.floorY);
      cone.addColorStop(0, 'rgba(255, 118, 136, 0.34)');
      cone.addColorStop(1, 'rgba(255, 118, 136, 0.08)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(vikX - 18, vikFloorY - 155);
      ctx.lineTo(10, this.floorY + 12);
      ctx.lineTo(this.width * 0.62, this.floorY + 12);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (this.stealthState === 'stirring') {
      ctx.save();
      ctx.fillStyle = 'rgba(255, 198, 88, 0.09)';
      ctx.fillRect(0, 0, this.width, this.height);
      ctx.restore();
    }

    // Draw Viktoriia in her cozy emerald armchair!
    const vikKey: AssetKey =
      this.stealthState === 'sleeping'
        ? 'viktoriia-sleep'
        : this.stealthState === 'stirring'
          ? 'viktoriia-stir'
          : 'viktoriia-look';
    const vikImg = assets[vikKey];
    const vw = 178;
    const vh = 198;

    ctx.save();
    ctx.fillStyle = 'rgba(8, 6, 18, 0.42)';
    ctx.beginPath();
    ctx.ellipse(vikX, vikFloorY - 2, 74, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    if (vikImg) {
      ctx.drawImage(vikImg, vikX - vw / 2, vikFloorY - vh, vw, vh);
    }

    // Status bubble over Viktoriia's armchair
    const bubbleY = vikFloorY - vh - 12 + Math.sin(this.elapsed * 4) * 3;
    ctx.font = '900 15px Nunito, sans-serif';
    ctx.textAlign = 'center';
    if (this.stealthState === 'sleeping') {
      ctx.fillStyle = '#a8f0c6';
      ctx.fillText('zZz 💤', vikX + 6, bubbleY);
    } else if (this.stealthState === 'stirring') {
      ctx.fillStyle = '#ffd666';
      ctx.font = '900 18px Nunito, sans-serif';
      ctx.fillText('?! 🤫', vikX + 6, bubbleY);
    } else {
      ctx.fillStyle = '#ff7b89';
      ctx.font = '900 18px Nunito, sans-serif';
      ctx.fillText('👀 Хто там?!', vikX + 6, bubbleY);
    }
    ctx.restore();

    // Goal Christmas tree enters smoothly pixel-by-pixel from outside the right screen edge (driven by smoothed scrollX!)
    const tx = this.catX + 76 + (STEALTH_GOAL_DIST - this.scrollX);
    const treeImg = assets['prop-tree'];
    if (treeImg && tx - 92 < this.width) {
      ctx.drawImage(treeImg, tx - 85, this.floorY - 210, 170, 215);
    }

    // Buddy Cat Cameo snuggled cozily right on Viktoriia's plaid-blanketed lap — sleeps & wakes IN SYNC with Viktoriia!
    const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
    const buddySleepImg = assets[`${buddyId}-sleep`];
    const buddyAwakeImg = assets[`${buddyId}-innocent`];
    const lapX = vikX + 6;
    const lapBaseY = vikFloorY - 48;

    ctx.save();
    // Soft warm contact shadow on Viktoriia's plaid blanket
    ctx.fillStyle = 'rgba(14, 8, 12, 0.32)';
    ctx.beginPath();
    ctx.ellipse(
      lapX,
      lapBaseY - 2,
      this.stealthState === 'sleeping' ? 28 : 20,
      5.5,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    if (this.stealthState === 'sleeping') {
      // Dedicated curled-up sleeping cat sprite with gentle natural breathing!
      const breath = Math.sin(this.elapsed * 2.4) * 0.022;
      ctx.save();
      ctx.translate(lapX, lapBaseY);
      ctx.scale(1 - breath * 0.5, 1 + breath);
      if (buddySleepImg) {
        ctx.drawImage(buddySleepImg, -34, -39, 68, 39);
      } else if (buddyAwakeImg) {
        ctx.drawImage(buddyAwakeImg, -26, -58, 52, 58);
      }
      ctx.restore();

      const zBob = Math.sin(this.elapsed * 3.2 + 1.1) * 3;
      ctx.fillStyle = 'rgba(168, 240, 198, 0.9)';
      ctx.font = '800 10.5px Nunito, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('zZz', lapX + 26, lapBaseY - 36 + zBob);
    } else if (this.stealthState === 'stirring') {
      // Wakes up on Viktoriia's lap as she stirs!
      ctx.save();
      ctx.translate(lapX + 1, lapBaseY + 1);
      ctx.scale(0.98, 1.03);
      if (buddyAwakeImg) {
        ctx.drawImage(buddyAwakeImg, -26, -59, 52, 59);
      }
      ctx.restore();

      ctx.fillStyle = '#ffe59e';
      ctx.font = '800 11px Nunito, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('Мяу?! 🤫', lapX + 26, lapBaseY - 46);
    } else {
      // Wide awake sitting upright on Viktoriia's lap watching closely!
      if (buddyAwakeImg) {
        ctx.drawImage(buddyAwakeImg, lapX - 26, lapBaseY - 60, 54, 61);
      }
    }
    ctx.restore();

    // Floor treats & sneaky spruce twigs
    this.renderQuirkProps(ctx);
    this.renderCollectibles(ctx);

    // Draw Sneaking Cat OR Angelic Innocent Sitting Cat!
    const sneaking = this.isCatSneakingForward();
    if (sneaking || !this.onGround) {
      this.renderCat(ctx);
    } else {
      const innKey: AssetKey =
        this.character === 'murka' ? 'murka-innocent' : 'kurt-innocent';
      const innImg = assets[innKey];
      ctx.save();
      ctx.fillStyle = 'rgba(8, 6, 18, 0.4)';
      ctx.beginPath();
      ctx.ellipse(this.catX, this.floorY + 2, 30, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      if (innImg) {
        this.drawCatContained(ctx, innImg, this.catX, this.floorY + 4, 92, 100);
      } else {
        this.renderCat(ctx);
      }

      // Cute floating golden angel halo above innocent sitting cat!
      ctx.strokeStyle = 'rgba(255, 228, 118, 0.92)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(
        this.catX,
        this.floorY - 98 + Math.sin(this.elapsed * 4) * 2,
        18,
        5,
        0,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
      ctx.restore();
    }
  }

  // ============================================================================
  // RENDER LEVEL 7: SHELL GAME ("📦 Де сховався подарунок?")
  // ============================================================================
  private renderShellScene(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const openImg = assets['prop-box-open'];
    const closedImg = assets['prop-box-closed'];
    const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
    const buddyImg = assets[`${buddyId}-happy`];

    // Sort boxes by Y so front row draws cleanly in front of back row
    const sorted = [...this.shellBoxes].sort((a, b) => a.y - b.y);

    for (const b of sorted) {
      ctx.save();
      ctx.fillStyle = 'rgba(8, 5, 16, 0.45)';
      ctx.beginPath();
      ctx.ellipse(b.x, b.y + 4, 48, 11, 0, 0, Math.PI * 2);
      ctx.fill();

      const rot = b.wiggleTimer > 0 ? Math.sin(b.wiggleTimer * 32) * 0.12 : 0;
      const idleBob = this.shellPhase === 'guess' ? Math.sin(this.elapsed * 4 + b.id) * 3 : 0;
      ctx.translate(b.x, b.y + idleBob);
      ctx.rotate(rot);

      if (b.isOpen) {
        if (openImg) {
          ctx.drawImage(openImg, -56, -104, 112, 108);
        }
        if (b.hasCatAndGift && buddyImg) {
          ctx.drawImage(buddyImg, -40, -134, 80, 80);
        }
      } else {
        if (closedImg) {
          ctx.drawImage(closedImg, -54, -102, 108, 106);
        }
      }
      ctx.restore();
    }

    // Player's chosen cat watching curiously at bottom-left corner below the boxes
    const watcherImg =
      assets[this.character === 'murka' ? 'murka-innocent' : 'kurt-innocent'];
    if (watcherImg) {
      const catH = this.shellBoxes.length > 3 ? 64 : 78;
      const catW = Math.round(catH * 0.88);
      ctx.drawImage(watcherImg, 10, this.height - catH - 8, catW, catH);
    }

    // Cozy instruction banner pill positioned cleanly above top-row boxes even on compact screens
    if (this.shellBanner) {
      ctx.save();
      const topBoxReach =
        this.shellBoxes.length > 3 ? this.floorY + 12 - Math.min(132, Math.max(106, this.height * 0.16)) - 138 : this.floorY - 190;
      const by = Math.max(104, Math.min(topBoxReach - 20, this.floorY - 265));
      ctx.fillStyle = 'rgba(18, 22, 48, 0.88)';
      ctx.strokeStyle = 'rgba(255, 216, 138, 0.48)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(18, by - 21, this.width - 36, 42, 21);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffe5a3';
      ctx.font = '800 13px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(this.shellBanner, this.width * 0.5, by + 5, this.width - 54);
      ctx.restore();
    }
  }

  // ============================================================================
  // RENDER LEVEL 8: DOODLE JUMP GIANT CHRISTMAS TREE CLIMB
  // ============================================================================
  private renderDoodleScene(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();

    ctx.save();
    ctx.translate(0, -this.doodleCameraY);

    // 1. Branches & Shelves
    for (const b of this.doodleBranches) {
      if (b.broken) continue;
      ctx.save();
      const dip = b.bounceAnim > 0 ? Math.sin(b.bounceAnim * Math.PI * 4) * 5 : 0;
      const by = b.y + dip;

      if (b.kind === 'pine-branch' || b.kind === 'moving-branch') {
        ctx.fillStyle = b.kind === 'moving-branch' ? '#2c9c69' : '#1f7a4f';
        ctx.beginPath();
        ctx.roundRect(b.x, by, b.width, 16, 8);
        ctx.fill();
        ctx.strokeStyle = '#7bf1a8';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Warm twinkling garland dots along pine branch
        for (let lx = b.x + 16; lx < b.x + b.width - 12; lx += 26) {
          ctx.fillStyle = '#ffe082';
          ctx.beginPath();
          ctx.arc(lx, by + 8, 3, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (b.kind === 'snow-fragile') {
        ctx.fillStyle = 'rgba(218, 240, 255, 0.85)';
        ctx.beginPath();
        ctx.roundRect(b.x, by, b.width, 12, 6);
        ctx.fill();
      } else {
        ctx.fillStyle = '#8a5a3c';
        ctx.beginPath();
        ctx.roundRect(b.x, by, b.width, 15, 7);
        ctx.fill();
      }

      if (b.hasPillow && assets['prop-pillow']) {
        ctx.drawImage(assets['prop-pillow'], b.x + b.width / 2 - 28, by - 32, 56, 36);
      }
      if (b.hasLego && !b.legoKnocked) {
        this.drawMiniLegoFigure(ctx, b.x + b.width * 0.72, by, b.id % 3);
      }
      if (b.hasBuddy) {
        const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
        const buddyImg = assets[`${buddyId}-happy`];
        if (buddyImg) {
          ctx.drawImage(buddyImg, b.x + b.width - 54, by - 54, 54, 54);
        }
      }
      ctx.restore();
    }

    // 2. Summit Golden Star Topper & Secret Gift Box at DOODLE_SUMMIT_Y!
    const starImg = assets['item-star-magnet'];
    const giftImg = assets['prop-secret-gift'];
    const sumX = this.width * 0.5;
    const sumY = DOODLE_SUMMIT_Y;

    const crownGlow = ctx.createRadialGradient(sumX, sumY, 8, sumX, sumY, 95);
    crownGlow.addColorStop(0, 'rgba(255, 226, 104, 0.85)');
    crownGlow.addColorStop(1, 'rgba(255, 194, 74, 0)');
    ctx.fillStyle = crownGlow;
    ctx.beginPath();
    ctx.arc(sumX, sumY, 95, 0, Math.PI * 2);
    ctx.fill();

    if (starImg) {
      ctx.drawImage(starImg, sumX - 42, sumY - 56, 84, 84);
    }
    if (giftImg) {
      ctx.drawImage(giftImg, sumX + 22, sumY - 16, 58, 58);
    }

    // 3. Collectibles & Ornament Hazards in world-space
    this.renderCollectibles(ctx);
    this.renderOrnamentHazards(ctx);

    // 4. Climbing Cat (happy victory pose when reaching the Golden Star Summit!)
    const poseKey: AssetKey = this.levelEnding
      ? `${this.character}-happy`
      : this.catVy < 80
        ? `${this.character}-jump`
        : `${this.character}-run-2`;
    const catImg = assets[poseKey];
    ctx.save();
    ctx.translate(this.catX, this.catY);
    ctx.scale((2 - this.squashScaleY) * this.catFacing, this.squashScaleY);
    if (catImg) {
      this.drawCatContained(ctx, catImg, 0, 2, 106, 92);
    }
    ctx.restore();

    // 5. Sparkles & Floating texts in world-space
    this.renderParticlesAndTexts(ctx);

    ctx.restore();
  }

  // ============================================================================
  // SHARED ENTITY RENDERERS
  // ============================================================================
  private renderSurfaces(ctx: CanvasRenderingContext2D): void {
    for (const s of this.surfaces) {
      ctx.save();
      if (s.kind === 'ice') {
        const iceGrad = ctx.createLinearGradient(
          s.x,
          this.floorY - 4,
          s.x + s.width,
          this.floorY + 10,
        );
        iceGrad.addColorStop(0, 'rgba(155, 232, 255, 0.75)');
        iceGrad.addColorStop(0.5, 'rgba(220, 249, 255, 0.9)');
        iceGrad.addColorStop(1, 'rgba(140, 218, 255, 0.75)');
        ctx.fillStyle = iceGrad;
        ctx.beginPath();
        ctx.roundRect(s.x, this.floorY - 4, s.width, 12, 6);
        ctx.fill();
      } else {
        ctx.fillStyle = '#eef7ff';
        ctx.beginPath();
        ctx.ellipse(s.x + s.width * 0.35, this.floorY + 2, s.width * 0.36, 17, 0, Math.PI, 0);
        ctx.ellipse(s.x + s.width * 0.68, this.floorY + 2, s.width * 0.34, 21, 0, Math.PI, 0);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderPlatforms(ctx: CanvasRenderingContext2D): void {
    for (const p of this.platforms) {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 8, 22, 0.35)';
      ctx.beginPath();
      ctx.roundRect(p.x + 4, p.y + 6, p.width - 8, p.height, 8);
      ctx.fill();

      const grad = ctx.createLinearGradient(0, p.y, 0, p.y + p.height);
      if (p.style === 'rooftop') {
        grad.addColorStop(0, '#4f628e');
        grad.addColorStop(1, '#2f3c5e');
      } else if (p.style === 'awning') {
        grad.addColorStop(0, '#c83e4d');
        grad.addColorStop(1, '#8c2430');
      } else {
        grad.addColorStop(0, '#8a5a3c');
        grad.addColorStop(1, '#593722');
      }

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.roundRect(p.x, p.y, p.width, p.height, 7);
      ctx.fill();

      if (p.style === 'rooftop' || p.style === 'awning') {
        ctx.fillStyle = '#eef7ff';
        ctx.beginPath();
        ctx.roundRect(p.x - 2, p.y - 4, p.width + 4, 7, 4);
        ctx.fill();
      }

      for (let bx = p.x + 22; bx < p.x + p.width - 16; bx += 36) {
        ctx.fillStyle = 'rgba(255, 218, 130, 0.85)';
        ctx.beginPath();
        ctx.arc(bx, p.y + p.height + 2, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private renderPillows(ctx: CanvasRenderingContext2D): void {
    const img = getLoadedAssets()['prop-pillow'];

    for (const p of this.pillows) {
      ctx.save();
      const squash = p.compressTimer > 0 ? 1 + Math.sin(p.compressTimer * 24) * 0.24 : 1;
      const cx = p.x + p.width / 2;
      ctx.translate(cx, p.y);
      ctx.scale(2 - squash, squash);

      const bob = Math.sin(this.elapsed * 5) * 3;
      ctx.strokeStyle = 'rgba(255, 216, 136, 0.65)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-7, -p.height - 6 + bob);
      ctx.lineTo(0, -p.height - 13 + bob);
      ctx.lineTo(7, -p.height - 6 + bob);
      ctx.stroke();

      if (img) {
        ctx.drawImage(img, -p.width / 2, -p.height, p.width, p.height + 4);
      }
      ctx.restore();
    }
  }

  private renderQuestObjects(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    for (const q of this.questObjects) {
      ctx.save();
      const cx = q.x + q.width / 2;
      const cy = q.y - q.height / 2;

      if (q.kind === 'bell' && q.anchorY !== undefined) {
        ctx.strokeStyle = '#d63447';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(cx, q.anchorY);
        ctx.lineTo(cx, q.y - q.height + 6);
        ctx.stroke();
      }

      const auraR = q.activated ? 56 : 36 + Math.sin(this.elapsed * 5) * 4;
      const aura = ctx.createRadialGradient(cx, cy, 4, cx, cy, auraR);
      aura.addColorStop(
        0,
        q.activated ? 'rgba(255, 224, 102, 0.85)' : 'rgba(255, 200, 92, 0.35)',
      );
      aura.addColorStop(1, 'rgba(255, 200, 92, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(cx, cy, auraR, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(cx, cy);
      if (q.activated && q.kind === 'bell') {
        ctx.rotate(Math.sin(q.glowAnim * 12) * Math.exp(-q.glowAnim * 1.5) * 0.45);
      }
      if (!q.activated && q.kind === 'lantern') {
        ctx.globalAlpha = 0.72;
      }

      const img = assets[q.kind === 'lantern' ? 'prop-lantern' : 'prop-bell'];
      if (img) {
        ctx.drawImage(img, -q.width / 2, -q.height / 2, q.width, q.height);
      }
      ctx.restore();
    }
  }

  private renderObstacles(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const keyMap: Record<ObstacleKind, AssetKey> = {
      slipper: 'obstacle-slipper',
      vacuum: 'obstacle-vacuum',
      gifts: 'obstacle-gifts',
      plant: 'obstacle-plant',
    };

    for (const o of this.obstacles) {
      ctx.save();
      ctx.fillStyle = 'rgba(10, 7, 18, 0.36)';
      ctx.beginPath();
      ctx.ellipse(o.x + o.width / 2, o.y + 2, o.width * 0.44, 7, 0, 0, Math.PI * 2);
      ctx.fill();

      const img = assets[keyMap[o.kind]];
      if (img) {
        ctx.drawImage(img, o.x, o.y - o.height, o.width, o.height + 4);
      }

      if (o.kind === 'vacuum') {
        if (o.santaHat) {
          this.drawCuteSantaHat(ctx, o.x + o.width * 0.52, o.y - o.height + 6);
        } else {
          const zFloat = Math.sin(this.elapsed * 3 + o.id) * 4;
          ctx.fillStyle = 'rgba(255, 228, 174, 0.72)';
          ctx.font = '700 12px Nunito, sans-serif';
          ctx.fillText('zZz', o.x + o.width * 0.55, o.y - o.height - 4 + zFloat);
        }
      }
      ctx.restore();
    }
  }

  private renderOrnamentHazards(ctx: CanvasRenderingContext2D): void {
    const img = getLoadedAssets()['item-ornament'];

    for (const orn of this.ornaments) {
      if (orn.hitAlready) continue;
      ctx.save();

      if (orn.anchorY !== null) {
        ctx.strokeStyle = 'rgba(255, 214, 138, 0.55)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(orn.x, orn.anchorY);
        ctx.lineTo(orn.x, orn.y - orn.radius + 2);
        ctx.stroke();
      }

      const warnGlow = ctx.createRadialGradient(orn.x, orn.y, 4, orn.x, orn.y, 30);
      warnGlow.addColorStop(0, 'rgba(255, 72, 98, 0.38)');
      warnGlow.addColorStop(1, 'rgba(255, 72, 98, 0)');
      ctx.fillStyle = warnGlow;
      ctx.beginPath();
      ctx.arc(orn.x, orn.y, 30, 0, Math.PI * 2);
      ctx.fill();

      if (img) {
        ctx.drawImage(img, orn.x - 22, orn.y - 22, 44, 44);
      }
      ctx.restore();
    }
  }

  private drawCuteSantaHat(ctx: CanvasRenderingContext2D, cx: number, topY: number): void {
    ctx.save();
    ctx.fillStyle = '#e63946';
    ctx.beginPath();
    ctx.moveTo(cx - 16, topY + 6);
    ctx.quadraticCurveTo(cx + 2, topY - 18, cx + 16, topY - 6);
    ctx.lineTo(cx + 13, topY + 6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fff9f2';
    ctx.beginPath();
    ctx.roundRect(cx - 18, topY + 3, 33, 7, 4);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx + 17, topY - 5 + Math.sin(this.elapsed * 8) * 1.5, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderCollectibles(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const keyMap: Record<CollectibleKind, AssetKey> = {
      tangerine: 'item-tangerine',
      treat: 'item-treat',
      snowflake: 'item-snowflake',
      'star-magnet': 'item-star-magnet',
    };

    for (const item of this.collectibles) {
      if (item.collected) continue;
      this.drawSingleItemSprite(
        ctx,
        assets[keyMap[item.kind]],
        item.x,
        item.y,
        item.kind,
        item.phase,
      );
    }
  }

  private renderFallingItems(ctx: CanvasRenderingContext2D): void {
    if (this.fallingItems.length === 0) return;
    const assets = getLoadedAssets();

    for (const f of this.fallingItems) {
      if (f.done) continue;
      if (f.kind === 'ornament-hazard') {
        ctx.save();
        const warnGlow = ctx.createRadialGradient(f.x, f.y, 4, f.x, f.y, 32);
        warnGlow.addColorStop(0, 'rgba(255, 64, 92, 0.48)');
        warnGlow.addColorStop(1, 'rgba(255, 64, 92, 0)');
        ctx.fillStyle = warnGlow;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 32, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 96, 118, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 23, 0, Math.PI * 2);
        ctx.stroke();

        const img = assets['item-ornament'];
        if (img) ctx.drawImage(img, f.x - 22, f.y - 22, 44, 44);
        ctx.restore();
      } else {
        const keyMap: Record<Exclude<FallingKind, 'ornament-hazard'>, AssetKey> = {
          tangerine: 'item-tangerine',
          treat: 'item-treat',
          snowflake: 'item-snowflake',
          'star-magnet': 'item-star-magnet',
        };
        this.drawSingleItemSprite(ctx, assets[keyMap[f.kind]], f.x, f.y, f.kind, f.phase);
      }
    }
  }

  private drawSingleItemSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | undefined,
    x: number,
    y: number,
    kind: CollectibleKind,
    phase: number,
  ): void {
    ctx.save();
    const isStar = kind === 'star-magnet';
    const isSnow = kind === 'snowflake';
    const pulse = 1 + Math.sin(this.elapsed * 5 + phase) * (isStar ? 0.12 : 0.06);
    const glowR = isStar ? 38 : 26;

    const glow = ctx.createRadialGradient(x, y, 3, x, y, glowR);
    glow.addColorStop(
      0,
      isStar
        ? 'rgba(255, 224, 92, 0.65)'
        : isSnow
          ? 'rgba(155, 232, 255, 0.52)'
          : 'rgba(255, 206, 118, 0.38)',
    );
    glow.addColorStop(1, 'rgba(255, 198, 92, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(x, y);
    ctx.scale(pulse, pulse);

    const size = isStar ? 54 : 44;
    if (img) ctx.drawImage(img, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  private renderTreeFinaleProps(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const treeImg = assets['prop-tree'];
    const giftImg = assets['prop-secret-gift'];
    const treeW = 220;
    const treeH = 272;

    const shakeX =
      this.treeShakeTimer > 0 ? Math.sin(this.treeShakeTimer * 44) * 8 * this.treeShakeTimer : 0;
    const drawTreeX = this.treeX + shakeX;

    ctx.save();
    const pulse = this.finalePhase === 'wait-tree-tap' ? 1 + Math.sin(this.elapsed * 5) * 0.12 : 1;
    const aura = ctx.createRadialGradient(
      drawTreeX,
      this.floorY - treeH * 0.48,
      15,
      drawTreeX,
      this.floorY - treeH * 0.48,
      160 * pulse,
    );
    aura.addColorStop(
      0,
      this.finalePhase === 'wait-tree-tap'
        ? 'rgba(255, 224, 112, 0.65)'
        : 'rgba(255, 214, 108, 0.45)',
    );
    aura.addColorStop(0.55, 'rgba(255, 174, 72, 0.18)');
    aura.addColorStop(1, 'rgba(255, 174, 72, 0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(drawTreeX, this.floorY - treeH * 0.48, 160 * pulse, 0, Math.PI * 2);
    ctx.fill();

    if (treeImg) {
      ctx.drawImage(treeImg, drawTreeX - treeW / 2, this.floorY - treeH + 8, treeW, treeH);
    }

    // Pulsing tap ring & Ukrainian prompt banner during 'wait-tree-tap'
    if (this.screen === 'finale-tree' && this.finalePhase === 'wait-tree-tap') {
      const ringR = 54 + Math.sin(this.elapsed * 6) * 7;
      ctx.strokeStyle = 'rgba(255, 232, 132, 0.88)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(drawTreeX, this.floorY - 135, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      const bannerY = Math.max(92, this.floorY - 330);
      ctx.fillStyle = 'rgba(18, 22, 48, 0.9)';
      ctx.strokeStyle = 'rgba(255, 218, 130, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(18, bannerY - 24, this.width - 36, 48, 24);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff3c4';
      ctx.font = '900 14px Nunito, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        'Тапни на ялинку, щоб стрибнути на неї! 🎄🐾',
        this.width * 0.5,
        bannerY + 5,
        this.width - 52,
      );
    }

    if (this.screen === 'finale-tree' && giftImg) {
      ctx.save();
      ctx.translate(this.battedGiftX + shakeX * 0.6, this.battedGiftY);
      ctx.rotate(this.battedGiftRot);
      const wiggle =
        this.finalePhase === 'approach' || this.finalePhase === 'wait-tree-tap'
          ? Math.sin(this.elapsed * 9) * 0.1
          : 0;
      ctx.rotate(wiggle);
      ctx.drawImage(giftImg, -27, -27, 54, 54);
      ctx.restore();
    }
    ctx.restore();
  }

  private renderCat(ctx: CanvasRenderingContext2D): void {
    if (this.invulnTimer > 0 && Math.floor(this.invulnTimer * 14) % 2 === 0) {
      ctx.save();
      ctx.globalAlpha = 0.52;
      this.drawCatSprite(ctx);
      ctx.restore();
      return;
    }
    this.drawCatSprite(ctx);
  }

  private drawCatSprite(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const prefix = this.character;

    let poseKey: AssetKey;
    const isFinaleHappy =
      this.screen === 'finale-tree' &&
      (this.finalePhase === 'wait-tree-tap' ||
        (this.finalePhase === 'jump-on-tree' && this.finaleGiftTriggered) ||
        this.finalePhase === 'gift-drop');

    if (isFinaleHappy || this.screen === 'gift-box' || this.screen === 'gift-card') {
      poseKey = `${prefix}-happy`;
    } else if (
      !this.onGround ||
      this.startledTimer > 0 ||
      (this.screen === 'finale-tree' && this.finalePhase === 'jump-on-tree')
    ) {
      poseKey = `${prefix}-jump`;
    } else {
      const frame = (Math.floor(this.runAnimTimer) % 3) + 1;
      poseKey = `${prefix}-run-${frame as 1 | 2 | 3}`;
    }

    const img = assets[poseKey];
    const maxW = poseKey.endsWith('happy') ? 96 : 108;
    const maxH = poseKey.endsWith('happy') ? 96 : 92;

    ctx.save();

    const shadowY = this.getShadowSurfaceY();
    const heightAboveSurface = Math.max(0, shadowY - this.catY);
    const shadowScale = Math.max(0.38, 1 - heightAboveSurface / 240);
    ctx.fillStyle = 'rgba(8, 6, 18, 0.38)';
    ctx.beginPath();
    ctx.ellipse(this.catX, shadowY + 2, 34 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    if ((this.magnetTimer > 0 || this.comboCount >= 8) && this.screen === 'playing') {
      const auraR = 56 + Math.sin(this.elapsed * 8) * 5;
      const mg = ctx.createRadialGradient(
        this.catX,
        this.catY - 36,
        10,
        this.catX,
        this.catY - 36,
        auraR,
      );
      mg.addColorStop(
        0,
        this.magnetTimer > 0 ? 'rgba(255, 222, 102, 0.38)' : 'rgba(255, 168, 92, 0.26)',
      );
      mg.addColorStop(1, 'rgba(255, 184, 68, 0)');
      ctx.fillStyle = mg;
      ctx.beginPath();
      ctx.arc(this.catX, this.catY - 36, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.translate(this.catX, this.catY);
    const scaleX = (2 - this.squashScaleY) * this.catFacing;
    ctx.scale(scaleX, this.squashScaleY);

    if (img) {
      this.drawCatContained(ctx, img, 0, 4, maxW, maxH);
    }
    ctx.restore();
  }

  /**
   * Draws a cat sprite anchored by its horizontal center and bottom paws
   * while strictly preserving its natural PNG aspect ratio (zero stretching!).
   */
  private drawCatContained(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    cx: number,
    bottomY: number,
    maxW: number,
    maxH: number,
  ): void {
    const nw = img.naturalWidth || maxW;
    const nh = img.naturalHeight || maxH;
    const scale = Math.min(maxW / nw, maxH / nh);
    const w = nw * scale;
    const h = nh * scale;
    ctx.drawImage(img, cx - w / 2, bottomY - h, w, h);
  }

  private getShadowSurfaceY(): number {
    if (this.standingPillow) return this.standingPillow.y - 22;
    for (const p of this.platforms) {
      if (this.catX + 16 > p.x && this.catX - 16 < p.x + p.width && this.catY <= p.y + 4) {
        return p.y;
      }
    }
    return this.floorY;
  }

  private renderCatcherBuddy(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
    const buddyImg = assets[`${buddyId}-happy`];
    const postX = this.width - 36;
    const postTopY = this.floorY - 46;

    ctx.save();
    // Cozy snow-dusted wooden courtyard post
    ctx.fillStyle = '#5c3c24';
    ctx.beginPath();
    ctx.roundRect(postX - 18, postTopY, 36, 48, 5);
    ctx.fill();
    ctx.fillStyle = '#eef7ff';
    ctx.beginPath();
    ctx.roundRect(postX - 20, postTopY - 4, 40, 8, 4);
    ctx.fill();

    if (buddyImg) {
      const bob = Math.sin(this.elapsed * 3.5) * 2.5;
      ctx.translate(postX, postTopY + bob);
      ctx.scale(-1, 1);
      ctx.drawImage(buddyImg, -27, -52, 54, 54);
    }
    ctx.restore();
  }

  private renderBuddyCameos(ctx: CanvasRenderingContext2D): void {
    if (this.buddyCameos.length === 0) return;
    const assets = getLoadedAssets();
    const buddyId: CharacterId = this.character === 'murka' ? 'kurt' : 'murka';
    const buddyImg = assets[`${buddyId}-happy`];

    for (const cameo of this.buddyCameos) {
      ctx.save();
      const bob = cameo.waveAnim > 0 ? Math.sin(cameo.waveAnim * Math.PI * 3) * -6 : 0;

      if (cameo.spot === 'cabinet-lego') {
        ctx.fillStyle = '#6e472b';
        ctx.beginPath();
        ctx.roundRect(cameo.x - 36, cameo.y, 72, 11, 5);
        ctx.fill();
        this.drawMiniLegoFigure(ctx, cameo.x - 22, cameo.y, 0);
      } else if (cameo.spot === 'chimney') {
        ctx.fillStyle = '#7c362e';
        ctx.beginPath();
        ctx.roundRect(cameo.x - 26, cameo.y - 4, 52, 34, 4);
        ctx.fill();
        ctx.fillStyle = '#eef7ff';
        ctx.beginPath();
        ctx.roundRect(cameo.x - 29, cameo.y - 7, 58, 7, 3);
        ctx.fill();
      } else if (cameo.spot === 'market-window') {
        ctx.fillStyle = 'rgba(255, 198, 98, 0.24)';
        ctx.strokeStyle = '#8a5a3c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(cameo.x - 30, cameo.y - 54, 60, 58, 8);
        ctx.fill();
        ctx.stroke();
      } else if (cameo.spot === 'hearth-rug') {
        ctx.fillStyle = '#9e2a3b';
        ctx.beginPath();
        ctx.ellipse(cameo.x, cameo.y + 2, 32, 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (buddyImg) {
        ctx.drawImage(buddyImg, cameo.x - 27, cameo.y - 52 + bob, 54, 54);
      }
      if (cameo.spot === 'spruce-nibble') {
        this.drawMiniPineBush(ctx, cameo.x - 24, cameo.y + 4, 0);
      }
      if (cameo.greeted) {
        ctx.font = '800 13px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe082';
        ctx.fillText('💛', cameo.x + 20, cameo.y - 48 + bob);
      }
      ctx.restore();
    }
  }

  private renderQuirkProps(ctx: CanvasRenderingContext2D): void {
    if (this.quirkProps.length === 0) return;
    const treeImg = getLoadedAssets()['prop-tree'];

    for (const prop of this.quirkProps) {
      ctx.save();
      if (prop.kind === 'kurt-fridge') {
        // Cozy tall apartment refrigerator with magnets & top safe perch!
        const fx = prop.x;
        const fy = prop.y - prop.height;
        ctx.fillStyle = 'rgba(8, 6, 18, 0.35)';
        ctx.beginPath();
        ctx.roundRect(fx + 5, fy + 6, prop.width, prop.height - 4, 10);
        ctx.fill();

        const grad = ctx.createLinearGradient(fx, fy, fx + prop.width, fy);
        grad.addColorStop(0, '#d8e4f2');
        grad.addColorStop(0.5, '#f2f7fc');
        grad.addColorStop(1, '#bdcde0');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(fx, fy, prop.width, prop.height, 10);
        ctx.fill();
        ctx.strokeStyle = '#8fa4be';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Freezer divider & silver handles
        const splitY = fy + prop.height * 0.38;
        ctx.beginPath();
        ctx.moveTo(fx + 3, splitY);
        ctx.lineTo(fx + prop.width - 3, splitY);
        ctx.stroke();

        ctx.fillStyle = '#8298b4';
        ctx.beginPath();
        ctx.roundRect(fx + 10, fy + 16, 5, 24, 2.5);
        ctx.roundRect(fx + 10, splitY + 12, 5, 32, 2.5);
        ctx.fill();

        // Cute tangerine & paw magnets on fridge door!
        ctx.fillStyle = '#ff9234';
        ctx.beginPath();
        ctx.arc(fx + 54, fy + 26, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd166';
        ctx.fillRect(fx + 44, splitY + 20, 24, 18);
        ctx.fillStyle = '#e63946';
        ctx.beginPath();
        ctx.arc(fx + 56, splitY + 20, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (prop.kind === 'lego-figure') {
        ctx.translate(prop.x, prop.y);
        ctx.rotate(prop.rot);
        this.drawMiniLegoFigure(ctx, 0, 0, prop.colorVariant);
      } else if (prop.kind === 'chew-tree') {
        ctx.translate(prop.x, prop.y);
        ctx.rotate(prop.swingAngle * 0.45);
        if (treeImg) {
          ctx.drawImage(treeImg, -28, -64, 56, 66);
        } else {
          this.drawMiniPineBush(ctx, 0, 0, prop.swingAngle);
        }
      }
      ctx.restore();
    }
  }

  private drawMiniLegoFigure(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    variant: number,
  ): void {
    const bodyColors = ['#e63946', '#2a9d8f', '#3a86ff'];
    const legColors = ['#1d3557', '#e76f51', '#ffbe0b'];
    ctx.save();
    ctx.translate(x, baseY);
    // Legs
    ctx.fillStyle = legColors[variant % legColors.length];
    ctx.fillRect(-7, -8, 14, 8);
    // Torso brick
    ctx.fillStyle = bodyColors[variant % bodyColors.length];
    ctx.beginPath();
    ctx.roundRect(-9, -19, 18, 11, 2);
    ctx.fill();
    // Classic yellow LEGO minifigure head + top stud!
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.roundRect(-6, -28, 12, 9, 3);
    ctx.fill();
    ctx.fillRect(-3.5, -31, 7, 3);
    // Tiny eyes
    ctx.fillStyle = '#1d1e2c';
    ctx.beginPath();
    ctx.arc(-2.2, -23.5, 1.1, 0, Math.PI * 2);
    ctx.arc(2.2, -23.5, 1.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawMiniPineBush(
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    tilt: number,
  ): void {
    ctx.save();
    ctx.translate(x, baseY);
    ctx.rotate(tilt * 0.4);
    ctx.fillStyle = '#7a4c2a';
    ctx.fillRect(-5, -10, 10, 10);
    ctx.fillStyle = '#238554';
    ctx.beginPath();
    ctx.moveTo(-20, -8);
    ctx.lineTo(0, -44);
    ctx.lineTo(20, -8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.arc(-6, -20, 2.5, 0, Math.PI * 2);
    ctx.arc(7, -26, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ============================================================================
  // LEVEL 9: KURT'S SECRET BATHTUB ROUND ("🚿 Підступна Лійка у ванні!")
  // ============================================================================
  private getBathWaterY(): number {
    return Math.round(this.floorY - 38);
  }

  private getBathSlotX(slotIndex: number): number {
    const tubInnerLeft = 58;
    const tubInnerRight = this.width - 58;
    const span = Math.max(160, tubInnerRight - tubInnerLeft);
    return Math.round(tubInnerLeft + (span * slotIndex) / 3);
  }

  private initKurtBathLevel(): void {
    this.character = 'kurt';
    this.bathTargets.length = 0;
    this.bathSpawnTimer = 0.28;
    this.kurtRimX = Math.round(this.width * 0.24);
    this.kurtTargetRimX = this.kurtRimX;
    this.kurtSwatTimer = 0;
    this.catFacing = 1;
  }

  private spawnNextBathTarget(): void {
    const occupied = new Set(this.bathTargets.map((t) => t.slotIndex));
    const freeSlots: number[] = [];
    for (let s = 0; s < 4; s++) {
      if (!occupied.has(s)) freeSlots.push(s);
    }
    if (freeSlots.length === 0) return;

    const slot = freeSlots[Math.floor(Math.random() * freeSlots.length)];
    const hasShowerActive = this.bathTargets.some((t) => t.kind === 'showerhead');
    const kind: BathTarget['kind'] =
      hasShowerActive && Math.random() < 0.35 ? 'ducky' : 'showerhead';

    const speedUp = Math.min(0.32, this.collected * 0.025);
    const sprayDuration = kind === 'showerhead' ? 1.42 - speedUp : 1.5;

    this.bathTargets.push({
      id: this.nextEntityId++,
      slotIndex: slot,
      kind,
      x: this.getBathSlotX(slot),
      waterY: this.getBathWaterY(),
      phase: 'bubbling',
      timer: 0,
      duration: sprayDuration,
      popProgress: 0,
      tiltDir: slot < 2 ? 1 : -1,
      hitAngle: 0,
    });
  }

  private updateKurtBathMode(dt: number): void {
    if (this.levelEnding) {
      this.advanceLevelEnding(dt);
      return;
    }

    if (this.kurtSwatTimer > 0) {
      this.kurtSwatTimer = Math.max(0, this.kurtSwatTimer - dt);
    }

    // Smoothly move Kurt along the porcelain bathtub rim
    this.kurtRimX += (this.kurtTargetRimX - this.kurtRimX) * Math.min(1, dt * 13);

    this.bathSpawnTimer -= dt;
    if (this.bathSpawnTimer <= 0) {
      const maxConcurrent = this.collected >= 5 ? 2 : 1;
      if (this.bathTargets.length < maxConcurrent) {
        this.spawnNextBathTarget();
      }
      this.bathSpawnTimer = this.collected >= 7 ? 0.52 : 0.72;
    }

    for (const t of this.bathTargets) {
      t.x = this.getBathSlotX(t.slotIndex);
      t.waterY = this.getBathWaterY();
      t.timer += dt;

      if (t.phase === 'bubbling') {
        if (Math.random() < dt * 12) {
          this.spawnSparkles(t.x + (Math.random() - 0.5) * 26, t.waterY - 4, '#bfefff', 1);
        }
        if (t.timer >= 0.46) {
          t.phase = 'spraying';
          t.timer = 0;
          if (t.kind === 'showerhead' && this.kurtSwatTimer <= 0) {
            this.catFacing = t.x >= this.kurtRimX ? 1 : -1;
          }
        }
      } else if (t.phase === 'spraying') {
        t.popProgress = Math.min(1, t.popProgress + dt * 7.5);
        // Continuous water droplets pouring out of the active showerhead!
        if (t.kind === 'showerhead' && Math.random() < dt * 24) {
          const nozzleX = t.x + t.tiltDir * 14;
          const nozzleY = t.waterY - 68 * t.popProgress;
          this.particles.push({
            x: nozzleX + (Math.random() - 0.5) * 14,
            y: nozzleY,
            vx: t.tiltDir * (45 + Math.random() * 85),
            vy: -135 - Math.random() * 95,
            size: 2.2 + Math.random() * 2.4,
            color: Math.random() < 0.5 ? '#8be8ff' : '#e6fbff',
            alpha: 0.92,
            life: 0,
            maxLife: 0.48,
          });
        }
        if (t.timer >= t.duration) {
          t.phase = 'submerging';
          t.timer = 0;
          if (t.kind === 'showerhead') {
            this.addFloatingText(t.x, t.waterY - 56, 'Пшш! Сховалась під воду 💦', '#a8ecff');
          }
        }
      } else if (t.phase === 'submerging') {
        t.popProgress = Math.max(0, t.popProgress - dt * 5.2);
      } else if (t.phase === 'hit-sink') {
        t.hitAngle += t.tiltDir * 14 * dt;
        t.popProgress = Math.max(0, t.popProgress - dt * 4.5);
      }
    }

    compactInPlace(
      this.bathTargets,
      (t) =>
        !(
          (t.phase === 'submerging' || t.phase === 'hit-sink') &&
          t.popProgress <= 0.01
        ),
    );
  }

  private handleKurtBathTap(localX: number, localY: number): void {
    let bestTarget: BathTarget | null = null;
    let bestDist = 78;

    for (const t of this.bathTargets) {
      if (t.phase !== 'spraying' && !(t.phase === 'bubbling' && t.timer > 0.34)) continue;
      const headY = t.waterY - 58 * Math.max(0.4, t.popProgress);
      const d = Math.hypot(localX - t.x, localY - headY);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = t;
      }
    }

    if (bestTarget) {
      this.swatBathTarget(bestTarget);
    } else {
      // Playful paw splash on the bathwater if Kurt swipes empty foam!
      const waterY = this.getBathWaterY();
      if (Math.abs(localY - waterY) < 75) {
        this.catFacing = localX >= this.kurtRimX ? 1 : -1;
        this.kurtTargetRimX = Math.max(54, Math.min(this.width - 54, localX - this.catFacing * 36));
        this.kurtSwatTimer = 0.22;
        this.kurtSwatX = localX;
        this.kurtSwatY = waterY - 12;
        this.spawnSparkles(localX, waterY - 6, '#d6f6ff', 7);
      }
    }
  }

  private swatBathTarget(t: BathTarget): void {
    this.catFacing = t.x >= this.kurtRimX ? 1 : -1;
    this.kurtTargetRimX = Math.max(52, Math.min(this.width - 52, t.x - this.catFacing * 44));
    this.kurtSwatTimer = 0.36;
    this.kurtSwatX = t.x;
    this.kurtSwatY = t.waterY - 62;

    if (t.kind === 'ducky') {
      triggerHaptic('light', { skipNativeSwitch: true });
      t.phase = 'submerging';
      t.timer = 0;
      soundEngine.playRubberDuck();
      this.spawnSparkles(t.x, t.waterY - 30, '#ffe066', 14);
      this.addFloatingText(t.x, t.waterY - 68, 'Пік-кря! Це качечка, бий лійку! 🦆😸', '#ffe89e');
      return;
    }

    triggerHaptic('medium', { skipNativeSwitch: true });
    t.phase = 'hit-sink';
    t.timer = 0;
    this.screenBounceY = 6;
    soundEngine.playShowerBat();
    this.spawnSparkles(t.x, t.waterY - 58, '#8be8ff', 24);
    this.spawnSparkles(t.x, t.waterY - 40, '#ffe066', 12);

    const kurtCheers = [
      'Бемц лапою! Не лий воду! 🚿🐾 +1',
      'Отримуй по шлангу! 💦😹 +1',
      'Хто тут начальник ванни?! 🐾 +1',
      'Плюх! Прямо по лійці! 🚿✨ +1',
    ];
    const msg = kurtCheers[this.collected % kurtCheers.length];
    this.addProgress(1, t.x, t.waterY - 92, msg);
  }

  private renderKurtBathScene(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const waterY = this.getBathWaterY();
    const tubLeft = 18;
    const tubRight = this.width - 18;
    const tubW = tubRight - tubLeft;
    const rimY = waterY + 14;
    const tubBottomY = Math.min(this.height - 28, rimY + 108);

    // 1. Back inner porcelain wall of the bathtub
    ctx.save();
    const backTubGrad = ctx.createLinearGradient(0, waterY - 34, 0, waterY + 20);
    backTubGrad.addColorStop(0, '#e9f3fa');
    backTubGrad.addColorStop(1, '#bfd7ea');
    ctx.fillStyle = backTubGrad;
    ctx.beginPath();
    ctx.roundRect(tubLeft + 8, waterY - 28, tubW - 16, 48, 22);
    ctx.fill();
    ctx.strokeStyle = '#9dbbd4';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Decorative vintage golden faucet on the left tub corner (turned off — the rogue hose is underwater!)
    ctx.fillStyle = '#e0b35a';
    ctx.beginPath();
    ctx.roundRect(tubLeft + 18, waterY - 44, 14, 24, 5);
    ctx.roundRect(tubLeft + 14, waterY - 48, 28, 9, 4);
    ctx.fill();

    // 2. Shimmering turquoise bathwater inside the tub
    const waterGrad = ctx.createLinearGradient(0, waterY - 10, 0, rimY + 18);
    waterGrad.addColorStop(0, '#44d8eb');
    waterGrad.addColorStop(1, '#1b99b8');
    ctx.fillStyle = waterGrad;
    ctx.beginPath();
    ctx.roundRect(tubLeft + 14, waterY - 8, tubW - 28, 32, 12);
    ctx.fill();

    // 3. Emerging Showerheads (with pouring water jets!) & Rubber Duckies
    for (const t of this.bathTargets) {
      ctx.save();
      if (t.phase === 'bubbling') {
        // Telltale underwater bubbling rings before surfacing!
        const pulse = Math.sin(this.elapsed * 18) * 4;
        ctx.strokeStyle = 'rgba(224, 251, 255, 0.9)';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(t.x, t.waterY + 2, 22 + pulse, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (let b = -1; b <= 1; b++) {
          const by = t.waterY - 6 - ((this.elapsed * 38 + b * 9) % 18);
          ctx.fillStyle = 'rgba(235, 252, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(t.x + b * 11, by, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (t.kind === 'ducky') {
        // Cute harmless yellow rubber ducky bobbing on the foam!
        const lift = 28 * t.popProgress;
        const dy = t.waterY - lift + Math.sin(this.elapsed * 7 + t.id) * 3;
        ctx.translate(t.x, dy);
        ctx.fillStyle = '#ffd43b';
        ctx.beginPath();
        ctx.ellipse(0, 6, 18, 12, 0, 0, Math.PI * 2);
        ctx.arc(8, -6, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ff7b29';
        ctx.beginPath();
        ctx.ellipse(18, -5, 6, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#182032';
        ctx.beginPath();
        ctx.arc(10, -8, 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // THE ROGUE SHOWERHEAD emerging from under the bathwater & spraying water!
        const lift = 74 * t.popProgress;
        ctx.translate(t.x, t.waterY + 8);
        ctx.rotate(t.hitAngle);

        // Flexible ribbed silver shower hose rising out of the water
        ctx.strokeStyle = '#c9daec';
        ctx.lineWidth = 7;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 4);
        ctx.quadraticCurveTo(-t.tiltDir * 14, -lift * 0.48, t.tiltDir * 4, -lift);
        ctx.stroke();

        ctx.strokeStyle = '#7b95b2';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Chrome showerhead handle & wide spray faceplate
        ctx.save();
        ctx.translate(t.tiltDir * 4, -lift);
        const sprayWobble =
          t.phase === 'spraying' ? Math.sin(this.elapsed * 22 + t.id) * 0.08 : 0;
        ctx.rotate(t.tiltDir * 0.42 + sprayWobble);

        // Glowing tap target ring when spraying water!
        if (t.phase === 'spraying') {
          const ringR = 34 + Math.sin(this.elapsed * 9) * 4;
          ctx.strokeStyle = 'rgba(130, 238, 255, 0.78)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([6, 5]);
          ctx.beginPath();
          ctx.arc(0, -4, ringR, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        ctx.fillStyle = '#eef6fd';
        ctx.strokeStyle = '#6c87a6';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(-8, -10, 16, 24, 6);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#9ec0de';
        ctx.beginPath();
        ctx.ellipse(t.tiltDir * 6, -14, 17, 10, t.tiltDir * 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Active multi-stream animated water fountain pouring out of the showerhead!
        if (t.phase === 'spraying') {
          ctx.strokeStyle = 'rgba(176, 246, 255, 0.88)';
          ctx.lineWidth = 2.4;
          for (let j = -2; j <= 2; j++) {
            const dashOffset = (this.elapsed * 120 + j * 11) % 18;
            const spread = j * 8;
            ctx.beginPath();
            ctx.moveTo(t.tiltDir * 8 + j * 3, -18);
            ctx.quadraticCurveTo(
              t.tiltDir * (24 + j * 4) + spread,
              -52 - dashOffset * 0.5,
              t.tiltDir * (44 + j * 6) + spread * 1.4,
              -22 + Math.abs(j) * 5,
            );
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.restore();
    }

    // 4. Fluffy white bubble-bath foam puffs along the water line (hiding hose bases underwater!)
    ctx.fillStyle = '#f7fcff';
    ctx.beginPath();
    for (let fx = tubLeft + 26; fx <= tubRight - 22; fx += 24) {
      const fr = 12 + (fx % 3) * 3;
      const fy = waterY + 6 + Math.sin(this.elapsed * 3.2 + fx * 0.08) * 2.2;
      ctx.moveTo(fx + fr, fy);
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    }
    ctx.fill();

    // 5. Front white porcelain bathtub body, rolled rim & golden claw feet
    const frontTubGrad = ctx.createLinearGradient(0, rimY, 0, tubBottomY);
    frontTubGrad.addColorStop(0, '#ffffff');
    frontTubGrad.addColorStop(0.55, '#eaf2f9');
    frontTubGrad.addColorStop(1, '#c5d7e8');
    ctx.fillStyle = frontTubGrad;
    ctx.beginPath();
    ctx.roundRect(tubLeft + 10, rimY, tubW - 20, tubBottomY - rimY, [8, 8, 38, 38]);
    ctx.fill();
    ctx.strokeStyle = '#9db7cf';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Rolled porcelain top rim where Kurt sits!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(tubLeft, rimY - 8, tubW, 18, 9);
    ctx.fill();
    ctx.strokeStyle = '#b4cade';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Vintage golden claw feet
    ctx.fillStyle = '#e5b55c';
    ctx.beginPath();
    ctx.ellipse(tubLeft + 44, tubBottomY + 4, 16, 9, 0, 0, Math.PI * 2);
    ctx.ellipse(tubRight - 44, tubBottomY + 4, 16, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // 6. KURT perched proudly on the bathtub rim (lunging with paw swipe when tapping a showerhead!)
    const isSwatting = this.kurtSwatTimer > 0;
    const kurtImg =
      assets[isSwatting ? 'kurt-jump' : 'kurt-innocent'] || assets['kurt-happy'];

    ctx.save();
    ctx.fillStyle = 'rgba(12, 22, 38, 0.28)';
    ctx.beginPath();
    ctx.ellipse(this.kurtRimX, rimY + 1, 28, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const hopLift = isSwatting ? Math.sin((this.kurtSwatTimer / 0.36) * Math.PI) * 22 : 0;
    ctx.translate(this.kurtRimX, rimY + 2 - hopLift);
    if (isSwatting) {
      ctx.scale(this.catFacing, 1);
      if (kurtImg) this.drawCatContained(ctx, kurtImg, 0, 2, 104, 88);
    } else {
      const idleBob = Math.sin(this.elapsed * 4.5) * 2;
      if (kurtImg) this.drawCatContained(ctx, kurtImg, 0, 4 + idleBob, 90, 96);
    }
    ctx.restore();

    // Golden comic paw-impact swipe arc right on the swatted showerhead!
    if (isSwatting) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.kurtSwatTimer * 3.2);
      ctx.strokeStyle = '#ffd966';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(this.kurtSwatX, this.kurtSwatY, 26, -0.8, 1.3);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

  // ============================================================================
  // LEVEL 10: MURKA'S SECRET MALLORCA ROUND ("🏝️ Літо на Майорці: Оборона Сніданку")
  // ============================================================================
  private getMallorcaPlatePos(): { x: number; y: number } {
    return {
      x: Math.round(this.width * 0.56),
      y: Math.round(this.floorY - 46),
    };
  }

  private getMurkaBalconyHomePos(): { x: number; y: number } {
    const plate = this.getMallorcaPlatePos();
    return {
      x: Math.max(66, plate.x - 92),
      y: Math.round(this.floorY - 12),
    };
  }

  private initMurkaMallorcaLevel(): void {
    this.character = 'murka';
    this.mallorcaSeagulls.length = 0;
    this.mallorcaSpawnTimer = 0.42;
    this.mallorcaWaveCount = 0;
    this.mallorcaBossTriggered = false;
    this.mallorcaBossSpawned = false;
    this.mallorcaBossIntroTimer = 0;
    this.murkaHopTimer = 0;
    const home = this.getMurkaBalconyHomePos();
    this.murkaBalconyX = home.x;
    this.murkaTargetBalconyX = home.x;
    this.catX = home.x;
    this.catY = home.y;
    this.catFacing = 1;
  }

  private pickBossRoamWaypoint(currentX?: number): { x: number; y: number } {
    const marginX = 58;
    const minY = 108;
    const maxY = Math.max(190, this.floorY - 128);
    // Pick a waypoint on the opposite side of the screen so the Mega-Boss sweeps boldly across!
    const goRight =
      currentX === undefined ? Math.random() < 0.5 : currentX < this.width * 0.5;
    const halfSpan = Math.max(60, this.width * 0.5 - marginX - 16);
    const x = goRight
      ? this.width * 0.5 + 16 + Math.random() * halfSpan
      : marginX + Math.random() * halfSpan;
    const y = minY + Math.random() * (maxY - minY);
    return { x, y };
  }

  private triggerMallorcaFinalBossIntro(): void {
    if (this.mallorcaBossTriggered) return;
    this.mallorcaBossTriggered = true;
    this.mallorcaBossSpawned = false;
    this.mallorcaBossIntroTimer = 2.15;
    this.screenBounceY = 6;
    soundEngine.playBossWarning();

    // Scatter all normal seagulls in panic before the Boss arrives!
    for (const g of this.mallorcaSeagulls) {
      if (g.state === 'approaching') {
        g.state = 'fleeing';
        g.vx = g.x < this.width * 0.5 ? -260 : 260;
        g.vy = -190;
        g.facing = g.vx >= 0 ? 1 : -1;
      }
    }
  }

  private spawnMallorcaFinalBoss(): void {
    this.mallorcaBossSpawned = true;
    const fromLeft = Math.random() < 0.5;
    const startX = fromLeft ? -56 : this.width + 56;
    const startY = 140 + Math.random() * 90;
    const firstWp = this.pickBossRoamWaypoint(fromLeft ? 0 : this.width);

    this.mallorcaSeagulls.push({
      id: this.nextEntityId++,
      kind: 'final-boss',
      x: startX,
      y: startY,
      startX,
      startY,
      targetX: firstWp.x,
      targetY: firstWp.y,
      progress: 0,
      speed: 325,
      arcHeight: 0,
      wingPhase: 0,
      facing: firstWp.x >= startX ? 1 : -1,
      state: 'boss-roam',
      vx: 0,
      vy: 0,
      hp: 3,
      maxHp: 3,
      hitFlashTimer: 0,
    });
    soundEngine.playSeagullSquawk();
  }

  private spawnMallorcaEntity(): void {
    if (this.mallorcaBossTriggered) return;
    this.mallorcaWaveCount += 1;
    const plate = this.getMallorcaPlatePos();

    const activeGulls = this.mallorcaSeagulls.filter(
      (g) => g.state === 'approaching' && g.kind !== 'butterfly',
    ).length;

    const kind: MallorcaSeagull['kind'] =
      activeGulls >= 1 && Math.random() < 0.24 ? 'butterfly' : 'seagull';

    const lane = Math.floor(Math.random() * 3);
    let startX = -32;
    let startY = 135 + Math.random() * (this.floorY * 0.3);
    if (lane === 1) {
      startX = 48 + Math.random() * (this.width - 96);
      startY = 86;
    } else if (lane === 2) {
      startX = this.width + 32;
      startY = 135 + Math.random() * (this.floorY * 0.3);
    }

    const targetX =
      kind === 'butterfly'
        ? startX < this.width * 0.5
          ? this.width + 40
          : -40
        : plate.x + (Math.random() - 0.5) * 32;
    const targetY =
      kind === 'butterfly' ? 160 + Math.random() * 130 : plate.y - 14;

    const baseSpeed =
      kind === 'butterfly' ? 0.24 : 0.26 + Math.min(0.08, this.collected * 0.006);

    this.mallorcaSeagulls.push({
      id: this.nextEntityId++,
      kind,
      x: startX,
      y: startY,
      startX,
      startY,
      targetX,
      targetY,
      progress: 0,
      speed: baseSpeed,
      arcHeight: 28 + Math.random() * 18,
      wingPhase: Math.random() * Math.PI * 2,
      facing: targetX >= startX ? 1 : -1,
      state: 'approaching',
      vx: 0,
      vy: 0,
      hp: 1,
      maxHp: 1,
      hitFlashTimer: 0,
    });
  }

  private updateMurkaMallorcaMode(dt: number): void {
    if (this.levelEnding) {
      this.advanceLevelEnding(dt);
      return;
    }

    const home = this.getMurkaBalconyHomePos();

    if (this.murkaHopTimer > 0) {
      this.murkaHopTimer = Math.max(0, this.murkaHopTimer - dt);
    }

    // Smooth, unhurried horizontal gliding along the balcony terrace
    this.murkaBalconyX +=
      (this.murkaTargetBalconyX - this.murkaBalconyX) * Math.min(1, dt * 6.2);
    this.catX = this.murkaBalconyX;
    this.catY = home.y;

    // Boss Intro Countdown -> Spawns the Final Mega-Boss Seagull!
    if (this.mallorcaBossTriggered) {
      if (this.mallorcaBossIntroTimer > 0) {
        this.mallorcaBossIntroTimer = Math.max(0, this.mallorcaBossIntroTimer - dt);
        if (this.mallorcaBossIntroTimer <= 0 && !this.mallorcaBossSpawned) {
          this.spawnMallorcaFinalBoss();
        }
      }
    } else {
      this.mallorcaSpawnTimer -= dt;
      if (this.mallorcaSpawnTimer <= 0) {
        const maxApproaching = this.collected >= 7 ? 2 : 1;
        const currentApproaching = this.mallorcaSeagulls.filter(
          (g) => g.state === 'approaching' && g.kind !== 'butterfly',
        ).length;
        if (currentApproaching < maxApproaching) {
          this.spawnMallorcaEntity();
        }
        this.mallorcaSpawnTimer = this.collected >= 8 ? 0.92 : 1.15;
      }
    }

    for (const g of this.mallorcaSeagulls) {
      if (g.hitFlashTimer > 0) {
        g.hitFlashTimer = Math.max(0, g.hitFlashTimer - dt);
      }

      const isBoss = g.kind === 'final-boss';
      g.wingPhase += dt * (g.state === 'fleeing' ? 16 : isBoss ? 14.5 : 7.5);

      if (g.state === 'boss-roam') {
        // Fast across-screen flight (roams around sky/sea/balcony, does NOT dive onto the plate!)
        const dx = g.targetX - g.x;
        const dy = g.targetY - g.y;
        const dist = Math.hypot(dx, dy);
        const rageBoost = (g.maxHp - g.hp) * 58;
        const moveSpd = g.speed + rageBoost;

        if (dist <= moveSpd * dt + 10) {
          const nextWp = this.pickBossRoamWaypoint(g.x);
          g.targetX = nextWp.x;
          g.targetY = nextWp.y;
        } else {
          g.x += (dx / dist) * moveSpd * dt;
          g.y += (dy / dist) * moveSpd * dt + Math.sin(this.elapsed * 8.5) * 95 * dt;
          g.y = Math.max(94, Math.min(this.floorY - 110, g.y));
          g.facing = dx >= 0 ? 1 : -1;
        }
      } else if (g.state === 'approaching') {
        g.progress += g.speed * dt;
        const p = Math.min(1, g.progress);
        g.x = g.startX + (g.targetX - g.startX) * p;
        g.y =
          g.startY +
          (g.targetY - g.startY) * p -
          Math.sin(p * Math.PI) * g.arcHeight;
        g.facing = g.targetX >= g.x ? 1 : -1;

        if (g.progress >= 1) {
          if (g.kind === 'butterfly') {
            g.state = 'fleeing';
            g.vx = g.facing * 135;
            g.vy = -55;
          } else {
            g.state = 'snatched';
            g.vx = g.x < this.width * 0.5 ? -195 : 195;
            g.vy = -155;
            g.facing = g.vx >= 0 ? 1 : -1;
            this.collected = Math.max(0, this.collected - 1);
            this.screenBounceY = 4;
            soundEngine.playBump();
            this.spawnSparkles(g.x, g.y, '#ffb6c1', 12);
            this.addFloatingText(
              g.x,
              g.y - 24,
              'Кар-р! Поцупила крихту! -1 🐦😹',
              '#ff9aa8',
            );
            this.pushHud(true);
          }
        }
      } else {
        g.x += g.vx * dt;
        g.y += g.vy * dt;
        g.vy -= 85 * dt;
      }
    }

    // Orient Murka calmly toward the Mega-Boss or closest approaching seagull
    if (this.murkaHopTimer <= 0) {
      const boss = this.mallorcaSeagulls.find(
        (g) => g.kind === 'final-boss' && g.state === 'boss-roam',
      );
      const threat =
        boss ||
        this.mallorcaSeagulls
          .filter((g) => g.state === 'approaching' && g.kind !== 'butterfly')
          .sort((a, b) => b.progress - a.progress)[0];
      if (threat) {
        this.catFacing = threat.x >= this.murkaBalconyX ? 1 : -1;
      } else {
        this.catFacing = 1;
      }
    }

    compactInPlace(
      this.mallorcaSeagulls,
      (g) =>
        g.state === 'boss-roam' ||
        (g.x > -120 &&
          g.x < this.width + 120 &&
          g.y > -120 &&
          g.y < this.height + 120),
    );
  }

  private handleMurkaMallorcaTap(localX: number, localY: number): void {
    let best: MallorcaSeagull | null = null;
    let bestDist = 112;

    for (const g of this.mallorcaSeagulls) {
      if (g.state !== 'approaching' && g.state !== 'boss-roam') continue;
      const hitRadius = g.kind === 'final-boss' ? 112 : 86;
      const d = Math.hypot(localX - g.x, localY - g.y);
      if (d < hitRadius && d < bestDist) {
        bestDist = d;
        best = g;
      }
    }

    if (best) {
      this.pounceOnSeagull(best);
    } else {
      this.catFacing = localX >= this.murkaBalconyX ? 1 : -1;
      this.murkaTargetBalconyX = Math.max(
        56,
        Math.min(this.width - 56, localX - this.catFacing * 24),
      );
      this.murkaHopTimer = 0.44;
      this.murkaSwatX = localX;
      this.murkaSwatY = localY;
      soundEngine.playJump(false);
    }
  }

  private pounceOnSeagull(g: MallorcaSeagull): void {
    this.catFacing = g.x >= this.murkaBalconyX ? 1 : -1;
    this.murkaTargetBalconyX = Math.max(
      56,
      Math.min(this.width - 56, g.x - this.catFacing * 28),
    );
    this.murkaHopTimer = 0.54;
    this.murkaSwatX = g.x;
    this.murkaSwatY = g.y;

    if (g.kind === 'butterfly') {
      g.state = 'fleeing';
      g.vx = g.x < this.width * 0.5 ? -160 : 160;
      g.vy = -120;
      soundEngine.playSelect();
      this.spawnSparkles(g.x, g.y, '#ffe680', 12);
      this.addFloatingText(g.x, g.y - 22, 'Ой, це літній метелик! 🦋😸', '#fff2b2');
      return;
    }

    if (g.kind === 'final-boss') {
      triggerHaptic(g.hp <= 1 ? 'success' : 'medium', { skipNativeSwitch: true });
      g.hp = Math.max(0, g.hp - 1);
      g.hitFlashTimer = 0.28;
      this.screenBounceY = -6;
      soundEngine.playJump(false);
      soundEngine.playSeagullSquawk();
      this.spawnSparkles(g.x, g.y, '#ffffff', 20);
      this.spawnSparkles(g.x, g.y, '#ff6b6b', 14);

      if (g.hp > 0) {
        // Boss survives hit, gets even angrier and darts rapidly to a new side of the screen!
        const escapeWp = this.pickBossRoamWaypoint(g.x);
        g.targetX = escapeWp.x;
        g.targetY = escapeWp.y;
        const bossRageText =
          g.hp === 2
            ? 'КАР-Р?! Хто посмів?! 💢 (Ще 2 удари!)'
            : 'Я БОС МАЙОРКИ!! Не здамся! 😾💢 (Ще 1 удар!)';
        this.addFloatingText(g.x, g.y - 46, bossRageText, '#ffd166');
        return;
      }

      // Final hit — Mega-Boss Seagull is defeated!
      g.state = 'fleeing';
      g.vx = g.x < this.width * 0.5 ? -290 : 290;
      g.vy = -240;
      g.facing = g.vx >= 0 ? 1 : -1;
      soundEngine.playBossDefeat();
      this.spawnSparkles(g.x, g.y, '#ffd666', 32);
      this.addFloatingText(
        this.width * 0.5,
        g.y - 54,
        'РЯТУЙТЕ! КІШКА СИЛЬНІША! 🏳️🐦',
        '#9bf6bd',
      );
      this.addProgress(1, g.x, g.y - 24, 'МЕГА-БОСА ПЕРЕМОЖЕНО! 🏆🐾');
      return;
    }

    triggerHaptic('light', { skipNativeSwitch: true });
    g.state = 'fleeing';
    g.vx = g.x < this.width * 0.5 ? -220 : 220;
    g.vy = -165;
    g.facing = g.vx >= 0 ? 1 : -1;

    this.screenBounceY = -4;
    soundEngine.playJump(false);
    soundEngine.playSeagullSquawk();

    this.spawnSparkles(g.x, g.y, '#ffffff', 16);
    this.spawnSparkles(g.x, g.y, '#ffd166', 12);

    const cheers = [
      'Киш, чайко! Це наш круасан! 🥐🐾 +1',
      'Мої креветки! Геть на пляж! 🍤😹 +1',
      'Пухнаста охорона Майорки! 🏝️🐾 +1',
      'Не чіпай тарілку! Мяу-стрибок! ☀️✨ +1',
    ];
    const msg = cheers[this.collected % cheers.length];
    const lvlTarget = LEVELS[this.levelId].targetItems;

    // Stop regular progress at 13/14 so the 14th point is reserved for the Final Mega-Boss!
    if (this.collected + 1 >= lvlTarget - 1) {
      this.collected = lvlTarget - 1;
      soundEngine.playCollect(this.collected);
      this.addFloatingText(g.x, g.y - 26, msg, '#ffe494');
      this.pushHud(true);
      this.triggerMallorcaFinalBossIntro();
    } else {
      this.addProgress(1, g.x, g.y - 26, msg);
    }
  }

  private renderMurkaMallorcaScene(ctx: CanvasRenderingContext2D): void {
    const assets = getLoadedAssets();
    const plate = this.getMallorcaPlatePos();
    const home = this.getMurkaBalconyHomePos();
    const tableTopY = plate.y + 8;

    ctx.save();

    // 1. Cozy Mediterranean rattan balcony chair where Murka guards breakfast
    ctx.fillStyle = '#8d5634';
    ctx.beginPath();
    ctx.roundRect(home.x - 34, home.y - 52, 12, 62, 5);
    ctx.roundRect(home.x - 34, home.y - 6, 66, 12, 5);
    ctx.fill();
    ctx.fillStyle = '#ffe9c4';
    ctx.beginPath();
    ctx.roundRect(home.x - 26, home.y - 11, 56, 8, 4);
    ctx.fill();

    // 2. Hotel Restaurant Bistro Table with draped white linen tablecloth
    ctx.fillStyle = 'rgba(62, 24, 12, 0.28)';
    ctx.beginPath();
    ctx.ellipse(plate.x, this.floorY + 26, 76, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Wrought-iron table pedestal
    ctx.fillStyle = '#3b2f2f';
    ctx.fillRect(plate.x - 6, tableTopY + 14, 12, this.floorY + 24 - tableTopY);
    ctx.beginPath();
    ctx.ellipse(plate.x, this.floorY + 24, 34, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp white restaurant tablecloth
    const clothGrad = ctx.createLinearGradient(0, tableTopY - 8, 0, tableTopY + 42);
    clothGrad.addColorStop(0, '#ffffff');
    clothGrad.addColorStop(1, '#e8eef5');
    ctx.fillStyle = clothGrad;
    ctx.beginPath();
    ctx.moveTo(plate.x - 84, tableTopY + 4);
    ctx.quadraticCurveTo(plate.x, tableTopY - 12, plate.x + 84, tableTopY + 4);
    ctx.lineTo(plate.x + 76, tableTopY + 34);
    ctx.quadraticCurveTo(plate.x, tableTopY + 46, plate.x - 76, tableTopY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#cbd6e2';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 3. Porcelain Breakfast Plate with Croissant, Mediterranean Prawns & Fish + Orange Juice!
    ctx.fillStyle = '#fffdf9';
    ctx.strokeStyle = '#e0b458';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(plate.x - 10, plate.y, 46, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Golden flaky croissant on plate
    ctx.fillStyle = '#e69838';
    ctx.beginPath();
    ctx.arc(plate.x - 24, plate.y - 4, 13, Math.PI * 1.1, Math.PI * 1.95);
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#e69838';
    ctx.lineCap = 'round';
    ctx.stroke();

    // Grilled fish treat sprite & juicy prawns on the plate!
    const treatImg = assets['item-treat'];
    if (treatImg) {
      ctx.drawImage(treatImg, plate.x - 14, plate.y - 22, 34, 26);
    }
    ctx.strokeStyle = '#ff7b6b';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(plate.x + 12, plate.y - 4, 7, 0, Math.PI * 1.4);
    ctx.stroke();

    // Chilled glass of Mallorcan orange juice with orange slice & straw
    const glassX = plate.x + 54;
    const glassY = plate.y - 2;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.fillRect(glassX - 9, glassY - 24, 18, 26);
    ctx.fillStyle = '#ffa62b';
    ctx.fillRect(glassX - 7, glassY - 19, 14, 19);
    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(glassX + 2, glassY - 18);
    ctx.lineTo(glassX + 9, glassY - 34);
    ctx.stroke();

    // 4. Swooping Mallorca Seagulls (& occasional summer butterfly)!
    for (const g of this.mallorcaSeagulls) {
      this.drawMallorcaFlyer(ctx, g);
    }

    // 5. MURKA gliding smoothly along the balcony & doing a soft graceful hop (just like Kurt on the bathtub!)
    const isHopping = this.murkaHopTimer > 0;
    const murkaImg =
      assets[isHopping ? 'murka-jump' : 'murka-happy'] || assets['murka-innocent'];

    const hopLift = isHopping
      ? Math.sin((1 - this.murkaHopTimer / 0.54) * Math.PI) * 52
      : 0;
    const shadowScale = Math.max(0.55, 1 - hopLift / 115);

    ctx.save();
    ctx.fillStyle = 'rgba(60, 28, 14, 0.28)';
    ctx.beginPath();
    ctx.ellipse(
      this.murkaBalconyX,
      home.y + 2,
      26 * shadowScale,
      6 * shadowScale,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();

    ctx.translate(this.murkaBalconyX, home.y - hopLift);
    ctx.scale(this.catFacing, 1);
    if (isHopping) {
      if (murkaImg) this.drawCatContained(ctx, murkaImg, 0, 2, 104, 88);
    } else {
      const bob = Math.sin(this.elapsed * 3.8) * 2;
      if (murkaImg) this.drawCatContained(ctx, murkaImg, 0, 4 + bob, 90, 96);
    }
    ctx.restore();

    // Sunny paw-swat swoosh arc right where the seagull was shooed!
    if (isHopping && this.murkaHopTimer > 0.16) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (this.murkaHopTimer - 0.16) * 3.5);
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(this.murkaSwatX, this.murkaSwatY, 26, -0.9, 1.2);
      ctx.stroke();
      ctx.restore();
    }

    // Epic Cinematic Boss Warning Banner before the Final Mega-Seagull Boss enters!
    if (this.mallorcaBossIntroTimer > 0) {
      ctx.save();
      const pulse = 1 + Math.sin(this.elapsed * 14) * 0.035;
      const bx = this.width * 0.5;
      const by = Math.max(185, this.floorY * 0.36);
      const bw = Math.min(352, this.width - 28);
      const bh = 104;

      ctx.translate(bx, by);
      ctx.scale(pulse, pulse);

      const bg = ctx.createLinearGradient(0, -bh / 2, 0, bh / 2);
      bg.addColorStop(0, 'rgba(136, 18, 36, 0.96)');
      bg.addColorStop(1, 'rgba(54, 12, 32, 0.96)');
      ctx.fillStyle = bg;
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-bw / 2, -bh / 2, bw, bh, 22);
      ctx.fill();
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffe066';
      ctx.font = '900 12.5px Nunito, sans-serif';
      ctx.fillText('⚠️ УВАГА! ФІНАЛЬНИЙ БОС! ⚠️', 0, -24, bw - 24);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 16.5px Comfortaa, Nunito, sans-serif';
      ctx.fillText('МЕГА-ЧАЙКА: БОС УСІХ ЧАЙОК! 🐦💢', 0, 4, bw - 20);

      ctx.fillStyle = '#ffd6dc';
      ctx.font = '800 12px Nunito, sans-serif';
      ctx.fillText('Спіймай люту нахабу 3 рази у польоті! 🐾⚡', 0, 29, bw - 24);
      ctx.restore();
    }

    ctx.restore();
  }

  private drawMallorcaFlyer(ctx: CanvasRenderingContext2D, g: MallorcaSeagull): void {
    ctx.save();
    ctx.translate(g.x, g.y);

    if (g.kind === 'butterfly') {
      const flap = 0.45 + Math.abs(Math.sin(g.wingPhase * 1.4)) * 0.65;
      ctx.scale(g.facing, 1);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.ellipse(-6, -4, 10 * flap, 13, -0.3, 0, Math.PI * 2);
      ctx.ellipse(5, -2, 8 * flap, 11, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff8c42';
      ctx.beginPath();
      ctx.arc(-6, -5, 3.5 * flap, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    const isBoss = g.kind === 'final-boss';

    // Boss HP Hearts above the Mega-Seagull Boss (drawn unflipped so hearts never mirror!)
    if (isBoss && g.state === 'boss-roam') {
      const aura = ctx.createRadialGradient(0, 0, 10, 0, 0, 68);
      aura.addColorStop(0, 'rgba(255, 72, 72, 0.36)');
      aura.addColorStop(1, 'rgba(255, 72, 72, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.fill();

      const ringR = 56 + Math.sin(this.elapsed * 11) * 4;
      ctx.strokeStyle = 'rgba(255, 92, 92, 0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Boss title tag & 3 HP hearts
      ctx.font = '900 11.5px Nunito, sans-serif';
      ctx.textAlign = 'center';
      let heartsStr = '';
      for (let h = 0; h < g.maxHp; h++) {
        heartsStr += h < g.hp ? '❤️' : '🖤';
      }
      ctx.fillStyle = 'rgba(42, 10, 22, 0.85)';
      ctx.beginPath();
      ctx.roundRect(-48, -62, 96, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#ffe59e';
      ctx.fillText(`БОС ${heartsStr}`, 0, -47);
    } else if (g.state === 'approaching') {
      const ringR = 33 + Math.sin(this.elapsed * 9) * 3;
      ctx.strokeStyle = 'rgba(255, 236, 138, 0.82)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const scale = isBoss ? 1.85 : 1;
    ctx.scale(g.facing * scale, scale);
    if (g.state === 'fleeing') {
      ctx.rotate(isBoss ? -0.75 + this.elapsed * 4 : -0.35);
    }

    if (g.hitFlashTimer > 0) {
      ctx.globalAlpha = 0.65 + Math.sin(g.hitFlashTimer * 50) * 0.35;
    }

    const wingY = Math.sin(g.wingPhase) * 18;

    // Back grey-tipped seagull wing
    ctx.strokeStyle = isBoss ? '#596a7e' : '#7e93a8';
    ctx.lineWidth = isBoss ? 6 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -4);
    ctx.quadraticCurveTo(-16, -18 - wingY * 0.7, -31, -8 - wingY);
    ctx.stroke();

    // Plump white seagull body & tail (bigger muscular chest on Final Boss!)
    ctx.fillStyle = g.hitFlashTimer > 0 ? '#ffe3e3' : '#ffffff';
    ctx.strokeStyle = isBoss ? '#aebecd' : '#cfdbe6';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-2, 2, isBoss ? 22 : 20, isBoss ? 13 : 11, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Grey saddle feather patch
    ctx.fillStyle = isBoss ? '#6d8299' : '#90a4b8';
    ctx.beginPath();
    ctx.ellipse(-4, -2, 13.5, 6.5, -0.1, 0, Math.PI);
    ctx.fill();

    // Seagull head
    ctx.fillStyle = g.hitFlashTimer > 0 ? '#ffe3e3' : '#ffffff';
    ctx.beginPath();
    ctx.arc(16, -5, isBoss ? 10.5 : 9.5, 0, Math.PI * 2);
    ctx.fill();

    if (isBoss) {
      // Tiny golden King-of-Seagulls crown!
      ctx.fillStyle = '#ffca3a';
      ctx.strokeStyle = '#b87d00';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(10, -14);
      ctx.lineTo(11, -21);
      ctx.lineTo(14.5, -16.5);
      ctx.lineTo(17, -22);
      ctx.lineTo(19.5, -16.5);
      ctx.lineTo(22.5, -20.5);
      ctx.lineTo(22, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Menacing open screeching hooked beak on Final Boss!
      ctx.fillStyle = '#ff7b00';
      ctx.beginPath();
      ctx.moveTo(24, -8);
      ctx.lineTo(38, -5);
      ctx.lineTo(24, -3);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(24, -3);
      ctx.lineTo(35, 1.5);
      ctx.lineTo(23, 0);
      ctx.closePath();
      ctx.fill();

      // Fierce glowing red-amber eye + thick angry scowling eyebrow!
      ctx.fillStyle = '#e6192e';
      ctx.beginPath();
      ctx.arc(19.5, -6.2, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = '#18141c';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(14.5, -10.5);
      ctx.lineTo(23.5, -7.2);
      ctx.stroke();
    } else {
      // Standard hooked yellow-orange seagull beak & eye
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(24, -7);
      ctx.lineTo(36, -3);
      ctx.lineTo(24, -1);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1a1e2e';
      ctx.beginPath();
      ctx.arc(19, -6.5, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Front flapping white-and-slate wing
    ctx.strokeStyle = '#f8fbff';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-10, -14 + wingY * 0.8, -24, -4 + wingY);
    ctx.stroke();
    ctx.strokeStyle = isBoss ? '#243040' : '#3d4f63';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-20, -5 + wingY * 0.9);
    ctx.lineTo(-27, -2 + wingY);
    ctx.stroke();

    ctx.restore();
  }

  private renderParticlesAndTexts(ctx: CanvasRenderingContext2D): void {
    if (this.particles.length > 0) {
      for (const p of this.particles) {
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    for (const ft of this.floatingTexts) {
      const progress = ft.life / ft.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress * progress);
      ctx.font = '900 14.5px Nunito, sans-serif';
      ctx.textAlign = 'center';
      const maxDrawW = Math.max(120, this.width - 24);
      const measuredW = Math.min(ctx.measureText(ft.text).width, maxDrawW);
      const halfW = measuredW * 0.5;
      const clampedX = Math.max(12 + halfW, Math.min(this.width - 12 - halfW, ft.x));
      const clampedY = Math.max(24, Math.min(this.height - 16, ft.y));
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(14, 16, 36, 0.88)';
      ctx.strokeText(ft.text, clampedX, clampedY, maxDrawW);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, clampedX, clampedY, maxDrawW);
      ctx.restore();
    }
  }
}
