import { soundEngine } from '../audio/soundEngine';
import { getLoadedAssets, type AssetKey } from './assets';
import { CHARACTERS } from './characters';
import { getLevelZoneName, LEVELS, TOTAL_LEVELS } from './levels';
import { CozyRoomRenderer } from './roomRenderer';
import type {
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

const STEALTH_GOAL_DIST = 2450;
const DOODLE_SUMMIT_Y = -4100;

const BUMP_REACTIONS = ['Мяу! 🐾', 'Оп! Пухнастий маневр 💫', 'Ой, перешкода! 😸', 'Тигидик триває! ✨'];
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

  private screen: GameScreen = 'intro';
  private character: CharacterId = 'murka';
  private previewLevelId: LevelId = 1;
  private levelId: LevelId = 1;

  // World & camera
  private scrollX = 0;
  private screenBounceY = 0;
  private nextEntityId = 1;
  private nextSpawnX = 480;
  private wavesSinceQuest = 0;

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

  // Level 8 Doodle Jump ("🎄 Підкорення ялинки") state
  private doodleCameraY = 0;
  private doodleMaxClimbY = 0;
  private doodleHighestSpawnY = 0;
  private doodleBranches: DoodleBranch[] = [];
  private doodleTreatsCount = 0;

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
    const w = Math.max(300, Math.round(rect.width || window.innerWidth));
    const h = Math.max(480, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 3);

    this.width = w;
    this.height = h;
    this.floorY = Math.round(h * 0.77);

    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';

    if (this.screen === 'select' || this.screen === 'intro') {
      this.catY = this.floorY;
      this.catX = Math.round(w * 0.5);
    } else if (LEVELS[this.levelId].mode === 'shell') {
      this.relayoutShellBoxes();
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

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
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
    this.levelId = levelId;
    this.screen = 'playing';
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
        }
      }
    } else if (
      pressed &&
      this.screen === 'playing' &&
      LEVELS[this.levelId].mode === 'shell' &&
      (code === 'Digit1' || code === 'Digit2' || code === 'Digit3' || code === 'Digit4')
    ) {
      const idx = Number(code.replace('Digit', '')) - 1;
      const targetBox = this.shellBoxes.find((b) => b.slotIndex === idx);
      if (targetBox) {
        this.pickShellBox(targetBox);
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
    this.doodleBranches.length = 0;
    this.shellBoxes.length = 0;
    this.particles.length = 0;
    this.floatingTexts.length = 0;
  }

  private update(dt: number): void {
    this.elapsed += dt;
    this.room.update(dt, this.elapsed, this.levelId);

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

      // Spawn floor treats along the stealth path
      if (this.stealthDistance >= this.nextStealthTreatDist) {
        this.nextStealthTreatDist = this.stealthDistance + 145 + Math.random() * 90;
        const kind: CollectibleKind = Math.random() < 0.55 ? 'treat' : 'tangerine';
        this.pushCollectible(kind, this.width + 40, this.floorY - 26);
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
          this.shellBanner = `Де сховався ${buddyName}? Тапни по коробці! 🎁`;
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
      soundEngine.playBoxCorrect();
      this.spawnSparkles(box.x, box.y - 54, '#ffd666', 26);
      this.addFloatingText(box.x, box.y - 102, 'Мур-р! Знайшла! 🎉', '#8bf0be');
      this.shellBanner =
        this.collected >= 3 ? 'Усі 3 раунди виграно! Ура! 🐾🎄' : 'Правильно! Готуємо наступний раунд ✨';
      this.pushHud(true);
    } else {
      this.shellWasCorrect = false;
      this.shellTimer = 1.35;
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
  // LEVEL 8: DOODLE JUMP VERTICAL TREE CLIMB ("🎄 Підкорення ялинки")
  // ============================================================================
  private initDoodleLevel(): void {
    this.doodleCameraY = 0;
    this.doodleMaxClimbY = 0;
    this.doodleTreatsCount = 0;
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

      this.doodleBranches.push({
        id: this.nextEntityId++,
        x: bx,
        y: nextY,
        width: branchW,
        kind,
        vx,
        hasPillow,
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
            this.catVy = -745;
            soundEngine.playJump(false);
            this.spawnSparkles(this.catX, b.y, '#9be4a8', 7);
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
      soundEngine.playPillowBounce();
      this.spawnSparkles(pillow.x + pillow.width / 2, pillow.y - 16, '#ff8da1', 16);
      this.addFloatingText(this.catX, this.catY - 56, 'Супер-стрибок! 🐾', '#ffb6c1');
      if (this.hintVisibleTimer > 1.0) this.hintVisibleTimer = 1.0;
      this.pushHud(true);
      return;
    }

    if (this.onGround || this.coyoteTimer > 0) {
      const iceBoost = this.activeSurface === 'ice' ? 1.1 : 1.0;
      this.catVy = JUMP_VY * iceBoost;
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
      this.catVy = DOUBLE_JUMP_VY;
      this.jumpsUsed = 2;
      this.jumpBufferTimer = 0;
      this.squashScaleY = 1.2;
      soundEngine.playJump(true);
      this.spawnSparkles(this.catX, this.catY - 14, CHARACTERS[this.character].sparkleColor, 12);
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
    const effGravity = isGliding ? GRAVITY * GLIDE_GRAVITY_FACTOR : GRAVITY;
    this.catVy += effGravity * dt;
    if (isGliding && this.catVy > GLIDE_MAX_FALL_VY) {
      this.catVy = GLIDE_MAX_FALL_VY;
      if (Math.random() < dt * 20) {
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

      if (this.levelId < TOTAL_LEVELS) {
        soundEngine.playLevelClear();
        const fxY = lvl.mode === 'doodle' ? this.catY - 45 : this.floorY - 120;
        this.addFloatingText(this.width * 0.5, fxY, 'Рівень пройдено! 🎉', '#8bf0be');
      }
    }
  }

  private advanceLevelEnding(dt: number): void {
    this.levelEndTimer -= dt;
    if (this.levelEndTimer <= 0) {
      if (this.levelId < TOTAL_LEVELS) {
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
    this.spawnSparkles(x, y, '#ff5c72', 16);
    this.addFloatingText(this.catX, this.catY - 66, 'Дзинь! Іграшка -1 😹', '#ff9aa8');
    this.pushHud(true);
  }

  private triggerCuteBump(): void {
    this.comboCount = 0;
    this.catVy = -360;
    this.onGround = false;
    this.invulnTimer = 1.2;
    this.startledTimer = 0.45;
    this.squashScaleY = 1.18;
    this.screenBounceY = 5.5;
    soundEngine.playBump();
    const msg = BUMP_REACTIONS[Math.floor(Math.random() * BUMP_REACTIONS.length)];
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

  private spawnNextRunnerWave(): void {
    const level = LEVELS[this.levelId];
    const startX = Math.max(this.width + 75, this.nextSpawnX);
    this.wavesSinceQuest += 1;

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
      const shelfY = this.floorY - (level.hasPillows ? 142 + Math.random() * 20 : 108);
      const styleStyle =
        this.levelId === 2 ? 'rooftop' : this.levelId === 3 ? 'awning' : 'mantel';

      this.platforms.push({
        id: this.nextEntityId++,
        x: cursorX,
        y: shelfY,
        width: shelfW,
        height: 16,
        style: styleStyle,
      });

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

      this.nextSpawnX = cursorX + shelfW + 150 + Math.random() * 65;
      return;
    }

    if (level.hasStarMagnet && this.magnetTimer <= 0.5 && Math.random() < 0.24) {
      this.pushCollectible('star-magnet', startX + 36, this.floorY - 124);
      const span = this.spawnRandomTreatPattern(startX + 115, this.floorY);
      this.nextSpawnX = startX + 130 + span + 110;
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
      hintText: this.hintVisibleTimer > 0 ? lvl.startHint : null,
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

    // Standard Runner / Catcher / Select / Finale rendering
    this.renderSurfaces(ctx);
    this.renderPlatforms(ctx);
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

    this.renderCat(ctx);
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

    // Goal Christmas tree peeking in on the right as cat gets close (> 78%)
    if (this.stealthDistance > STEALTH_GOAL_DIST * 0.72) {
      const rem = STEALTH_GOAL_DIST - this.stealthDistance;
      const tx = this.catX + rem * 0.92;
      const treeImg = assets['prop-tree'];
      if (treeImg && tx < this.width + 120) {
        ctx.drawImage(treeImg, tx - 85, this.floorY - 210, 170, 215);
      }
    }

    // Floor treats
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
        ctx.drawImage(innImg, this.catX - 44, this.floorY - 96, 88, 100);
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
      ctx.drawImage(catImg, -52, -82, 104, 84);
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
    const drawW = poseKey.endsWith('happy') ? 96 : 108;
    const drawH = poseKey.endsWith('happy') ? 96 : 86;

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
      ctx.drawImage(img, -drawW / 2, -drawH + 4, drawW, drawH);
    }
    ctx.restore();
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
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(14, 16, 36, 0.88)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }
  }
}
