import { LEVELS } from './levels';
import type { BiomeId, LevelId } from './types';

interface Snowflake {
  x: number;
  y: number;
  r: number;
  speedY: number;
  drift: number;
  phase: number;
}

interface FireworkSpark {
  x: number;
  y: number;
  color: string;
  secondaryColor: string;
  scale: number;
  born: number;
  duration: number;
}

const GARLAND_COLORS = ['#ffd97d', '#ff9b54', '#ff6b7a', '#6eeb9d', '#ffe8a3'];
const FIREWORK_COLORS = ['#ffd966', '#ff7b89', '#7bf1a8', '#7ce8ff', '#ffb347', '#f79eff'];

export class CozyRoomRenderer {
  private snowflakes: Snowflake[] = [];
  private fireworks: FireworkSpark[] = [];
  private nextFireworkTime = 1.0;

  constructor() {
    for (let i = 0; i < 64; i++) {
      this.snowflakes.push({
        x: Math.random(),
        y: Math.random(),
        r: 1.3 + Math.random() * 2.5,
        speedY: 0.045 + Math.random() * 0.08,
        drift: 0.015 + Math.random() * 0.03,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  public update(
    dt: number,
    time: number,
    levelId: LevelId,
    isFinaleCelebration = false,
  ): void {
    for (const f of this.snowflakes) {
      f.y += f.speedY * dt;
      f.x += Math.sin(time * 1.1 + f.phase) * f.drift * dt;
      if (f.y > 1.04) {
        f.y = -0.04;
        f.x = Math.random();
      }
      if (f.x < -0.04) f.x = 1.04;
      if (f.x > 1.04) f.x = -0.04;
    }

    if (LEVELS[levelId].hasFireworks || isFinaleCelebration) {
      if (time >= this.nextFireworkTime) {
        const burstCount = isFinaleCelebration && Math.random() < 0.45 ? 2 : 1;
        for (let b = 0; b < burstCount; b++) {
          const c1 = FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)];
          const c2 = FIREWORK_COLORS[(FIREWORK_COLORS.indexOf(c1) + 2) % FIREWORK_COLORS.length];
          this.fireworks.push({
            x: 0.16 + Math.random() * 0.68,
            y: 0.18 + Math.random() * 0.34,
            color: c1,
            secondaryColor: c2,
            scale: isFinaleCelebration ? 1.05 + Math.random() * 0.3 : 0.88 + Math.random() * 0.22,
            born: time + b * 0.14,
            duration: isFinaleCelebration ? 1.65 : 1.45,
          });
        }
        this.nextFireworkTime = isFinaleCelebration
          ? time + 0.52 + Math.random() * 0.62
          : time + 1.1 + Math.random() * 1.15;
      }

      let writeIdx = 0;
      for (let i = 0; i < this.fireworks.length; i++) {
        const fw = this.fireworks[i];
        if (time - fw.born < fw.duration) {
          this.fireworks[writeIdx++] = fw;
        }
      }
      this.fireworks.length = writeIdx;
    } else {
      this.fireworks.length = 0;
    }
  }

  public render(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
    levelId: LevelId,
    collectedInLevel: number,
    verticalClimbRatio = 0,
  ): void {
    const biome: BiomeId = LEVELS[levelId].biome;

    switch (biome) {
      case 'apartment':
        this.renderApartmentBiome(ctx, width, height, floorY, scrollX, time, collectedInLevel);
        break;
      case 'rooftops':
        this.renderRooftopsBiome(ctx, width, height, floorY, scrollX, time);
        break;
      case 'snowy-street':
        this.renderSnowyStreetBiome(ctx, width, height, floorY, scrollX, time);
        break;
      case 'winter-courtyard':
        this.renderWinterCourtyardBiome(ctx, width, height, floorY, time);
        break;
      case 'fireplace-hall':
        this.renderFireplaceHallBiome(ctx, width, height, floorY, scrollX, time);
        break;
      case 'stealth-bedroom':
        this.renderStealthBedroomBiome(ctx, width, height, floorY, scrollX, time);
        break;
      case 'tree-gifts-rug':
        this.renderTreeGiftsRugBiome(ctx, width, height, floorY, time);
        break;
      case 'giant-tree-climb':
        this.renderGiantTreeClimbBiome(ctx, width, height, time, verticalClimbRatio);
        break;
      case 'kurt-bathroom':
        this.renderKurtBathroomBiome(ctx, width, height, floorY, time);
        break;
      case 'mallorca-balcony':
        this.renderMallorcaBalconyBiome(ctx, width, height, floorY, time);
        break;
    }
  }

  // ============================================================================
  // BIOME 1: COZY NIGHT APARTMENT
  // ============================================================================
  private renderApartmentBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
    collectedInLevel: number,
  ): void {
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, '#171b38');
    wallGrad.addColorStop(1, '#282446');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, floorY);

    ctx.strokeStyle = 'rgba(255, 224, 172, 0.028)';
    ctx.lineWidth = 2;
    const stripeSpacing = 38;
    const wallOffset = -((scrollX * 0.22) % stripeSpacing);
    for (let x = wallOffset; x < width + stripeSpacing; x += stripeSpacing) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, floorY);
      ctx.stroke();
    }

    this.renderIndoorWindows(ctx, width, floorY, scrollX, time, false);
    this.renderApartmentFurniture(ctx, width, floorY, scrollX, collectedInLevel, time);
    this.renderFairyGarland(ctx, width, Math.max(48, floorY * 0.09), scrollX * 0.34, time, 4);
    this.renderWoodFloor(
      ctx,
      width,
      height,
      floorY,
      scrollX,
      '#4a352c',
      '#2e201b',
      'rgba(116, 46, 62, 0.48)',
    );
  }

  private renderApartmentFurniture(
    ctx: CanvasRenderingContext2D,
    width: number,
    floorY: number,
    scrollX: number,
    collectedInLevel: number,
    time: number,
  ): void {
    const segW = 340;
    const parallaxX = scrollX * 0.46;
    const firstSeg = Math.floor(parallaxX / segW) - 1;
    const lastSeg = firstSeg + Math.ceil(width / segW) + 3;

    const motif: 'kitchen' | 'hallway' | 'living' =
      collectedInLevel < 12 ? 'kitchen' : collectedInLevel < 24 ? 'hallway' : 'living';

    ctx.save();
    for (let seg = firstSeg; seg <= lastSeg; seg++) {
      const baseX = seg * segW - parallaxX;

      if (motif === 'kitchen') {
        const fx = baseX + 44;
        const fh = Math.min(185, floorY * 0.44);
        const fy = floorY - fh;
        ctx.fillStyle = 'rgba(26, 29, 54, 0.86)';
        ctx.beginPath();
        ctx.roundRect(fx, fy, 84, fh, 10);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 214, 140, 0.18)';
        ctx.fillRect(fx + 6, fy + fh * 0.36, 72, 2);
        ctx.fillRect(fx + 68, fy + 18, 4, 28);
        ctx.fillRect(fx + 68, fy + fh * 0.44, 4, 38);
        ctx.fillStyle = '#ff9f43';
        ctx.beginPath();
        ctx.arc(fx + 26, fy + 30, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd97d';
        ctx.fillRect(fx + 38, fy + 24, 14, 11);

        ctx.fillStyle = 'rgba(28, 25, 48, 0.78)';
        ctx.beginPath();
        ctx.roundRect(baseX + 165, floorY - 82, 120, 82, 8);
        ctx.fill();
      } else if (motif === 'hallway') {
        const dx = baseX + 60;
        const dh = 86;
        ctx.fillStyle = 'rgba(31, 26, 52, 0.82)';
        ctx.beginPath();
        ctx.roundRect(dx, floorY - dh, 130, dh, 9);
        ctx.fill();

        const lx = dx + 92;
        const ly = floorY - dh - 22;
        const pulse = 0.85 + 0.15 * Math.sin(time * 3 + seg);
        const lampGlow = ctx.createRadialGradient(lx, ly, 3, lx, ly, 44 * pulse);
        lampGlow.addColorStop(0, 'rgba(255, 214, 125, 0.55)');
        lampGlow.addColorStop(1, 'rgba(255, 180, 75, 0)');
        ctx.fillStyle = lampGlow;
        ctx.beginPath();
        ctx.arc(lx, ly, 44 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ffe39f';
        ctx.beginPath();
        ctx.roundRect(lx - 9, ly - 10, 18, 22, 5);
        ctx.fill();
      } else {
        const sx = baseX + 36;
        const sh = 86;
        ctx.fillStyle = 'rgba(36, 28, 58, 0.82)';
        ctx.beginPath();
        ctx.roundRect(sx + 10, floorY - sh, 155, sh * 0.65, 18);
        ctx.fill();
        ctx.fillStyle = 'rgba(45, 34, 68, 0.88)';
        ctx.beginPath();
        ctx.roundRect(sx, floorY - sh * 0.52, 175, sh * 0.52, 14);
        ctx.fill();

        const shY = floorY - Math.min(205, floorY * 0.48);
        ctx.fillStyle = 'rgba(56, 40, 66, 0.82)';
        ctx.beginPath();
        ctx.roundRect(baseX + 215, shY, 96, 8, 4);
        ctx.fill();
        ctx.fillStyle = 'rgba(72, 148, 104, 0.55)';
        ctx.beginPath();
        ctx.arc(baseX + 282, shY - 14, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // ============================================================================
  // BIOME 2: STARRY WINTER ROOFTOPS & BALCONIES
  // ============================================================================
  private renderRooftopsBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
  ): void {
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#061028');
    sky.addColorStop(0.55, '#132856');
    sky.addColorStop(1, '#26457a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, floorY);

    ctx.fillStyle = '#fff9e6';
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 89 - scrollX * 0.05) % (width + 40) + (width + 40)) % (width + 40) - 20;
      const sy = 38 + ((i * 47) % Math.max(120, floorY * 0.48));
      ctx.globalAlpha = 0.45 + 0.55 * Math.sin(time * 2.5 + i * 1.9);
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) * 0.6 + 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    const moonX = width * 0.76;
    const moonY = Math.max(96, floorY * 0.22);
    const halo = ctx.createRadialGradient(moonX, moonY, 12, moonX, moonY, 95);
    halo.addColorStop(0, 'rgba(255, 246, 200, 0.95)');
    halo.addColorStop(0.38, 'rgba(255, 224, 148, 0.32)');
    halo.addColorStop(1, 'rgba(255, 224, 148, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, 95, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff7d6';
    ctx.beginPath();
    ctx.arc(moonX, moonY, 34, 0, Math.PI * 2);
    ctx.fill();

    const towerW = 86;
    const tOff = -((scrollX * 0.18) % towerW);
    for (let x = tOff - towerW; x < width + towerW; x += towerW) {
      const idx = Math.abs(Math.round((x + scrollX * 0.18) / towerW));
      const th = 110 + (idx % 4) * 38;
      ctx.fillStyle = '#0e1d40';
      ctx.fillRect(x, floorY - th, towerW - 8, th);
      ctx.fillStyle = 'rgba(255, 212, 124, 0.52)';
      for (let wy = floorY - th + 16; wy < floorY - 24; wy += 20) {
        ctx.fillRect(x + 14, wy, 7, 9);
        ctx.fillRect(x + 36, wy + 4, 7, 9);
        ctx.fillRect(x + 56, wy, 7, 9);
      }
    }

    const roofSpan = 260;
    const rPar = scrollX * 0.45;
    const firstR = Math.floor(rPar / roofSpan) - 1;
    const lastR = firstR + Math.ceil(width / roofSpan) + 3;

    for (let r = firstR; r <= lastR; r++) {
      const rx = r * roofSpan - rPar;
      const peakH = 118 + (Math.abs(r) % 2) * 26;

      const chX = rx + 178;
      const chY = floorY - peakH - 18;
      ctx.fillStyle = '#4a2c35';
      ctx.fillRect(chX, chY, 28, 60);
      ctx.fillStyle = '#dcebfa';
      ctx.beginPath();
      ctx.roundRect(chX - 3, chY - 3, 34, 8, 4);
      ctx.fill();

      for (let s = 0; s < 3; s++) {
        const age = (time * 0.55 + s * 0.33 + (r % 3) * 0.2) % 1;
        ctx.save();
        ctx.globalAlpha = (1 - age) * 0.32;
        ctx.fillStyle = '#e4efff';
        ctx.beginPath();
        ctx.arc(chX + 14 + age * 22, chY - 10 - age * 52, 7 + age * 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.fillStyle = '#1b2c52';
      ctx.beginPath();
      ctx.moveTo(rx - 12, floorY);
      ctx.lineTo(rx + roofSpan * 0.46, floorY - peakH);
      ctx.lineTo(rx + roofSpan + 12, floorY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#dbeeff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx - 6, floorY - 2);
      ctx.lineTo(rx + roofSpan * 0.46, floorY - peakH);
      ctx.lineTo(rx + roofSpan + 6, floorY - 2);
      ctx.stroke();

      const wx = rx + roofSpan * 0.46 - 14;
      const wy = floorY - peakH * 0.55;
      ctx.fillStyle = '#ffd57e';
      ctx.beginPath();
      ctx.roundRect(wx, wy, 28, 32, [12, 12, 3, 3]);
      ctx.fill();
    }

    this.renderFairyGarland(ctx, width, Math.max(54, floorY * 0.11), scrollX * 0.38, time, 4);
    this.renderFullSkySnow(ctx, width, floorY);

    const parapetGrad = ctx.createLinearGradient(0, floorY, 0, height);
    parapetGrad.addColorStop(0, '#363d5c');
    parapetGrad.addColorStop(1, '#1d2238');
    ctx.fillStyle = parapetGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    ctx.fillStyle = '#eef6ff';
    ctx.fillRect(0, floorY - 6, width, 15);
    ctx.fillStyle = '#c5dcf5';
    ctx.fillRect(0, floorY + 6, width, 5);
  }

  // ============================================================================
  // BIOME 3: SNOWY FESTIVE STREET & CHRISTMAS MARKET
  // ============================================================================
  private renderSnowyStreetBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
  ): void {
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#0d1b36');
    sky.addColorStop(0.65, '#1f3963');
    sky.addColorStop(1, '#474368');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, floorY);

    const treeStep = 74;
    const treePar = scrollX * 0.24;
    const t0 = Math.floor(treePar / treeStep) - 1;
    const t1 = t0 + Math.ceil(width / treeStep) + 3;
    for (let i = t0; i <= t1; i++) {
      const tx = i * treeStep - treePar;
      const th = 105 + (Math.abs(i * 7) % 55);
      this.drawSnowyPine(ctx, tx, floorY - 12, th, '#17304a', 'rgba(218, 236, 255, 0.35)');
    }

    const blockW = 330;
    const mPar = scrollX * 0.5;
    const b0 = Math.floor(mPar / blockW) - 1;
    const b1 = b0 + Math.ceil(width / blockW) + 3;

    for (let b = b0; b <= b1; b++) {
      const bx = b * blockW - mPar;
      const stallX = bx + 26;
      const stallW = 138;
      const stallH = 112;
      const stallY = floorY - stallH;

      ctx.fillStyle = '#4e3124';
      ctx.beginPath();
      ctx.roundRect(stallX, stallY + 20, stallW, stallH - 20, 6);
      ctx.fill();

      const winGlow = ctx.createRadialGradient(
        stallX + stallW / 2,
        stallY + 56,
        8,
        stallX + stallW / 2,
        stallY + 56,
        85,
      );
      winGlow.addColorStop(0, 'rgba(255, 218, 128, 0.5)');
      winGlow.addColorStop(1, 'rgba(255, 182, 72, 0)');
      ctx.fillStyle = winGlow;
      ctx.beginPath();
      ctx.arc(stallX + stallW / 2, stallY + 56, 85, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffe29a';
      ctx.beginPath();
      ctx.roundRect(stallX + 16, stallY + 34, stallW - 32, 42, 5);
      ctx.fill();

      ctx.fillStyle = '#b63442';
      ctx.beginPath();
      ctx.moveTo(stallX - 12, stallY + 26);
      ctx.lineTo(stallX + stallW / 2, stallY - 4);
      ctx.lineTo(stallX + stallW + 12, stallY + 26);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#eef7ff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(stallX - 10, stallY + 25);
      ctx.lineTo(stallX + stallW / 2, stallY - 4);
      ctx.lineTo(stallX + stallW + 10, stallY + 25);
      ctx.stroke();

      const lampX = bx + 218;
      const lampTopY = floorY - 178;
      ctx.fillStyle = '#24293d';
      ctx.fillRect(lampX - 3, lampTopY, 6, 178);

      const lPulse = 0.88 + 0.12 * Math.sin(time * 3.4 + b);
      const lGlow = ctx.createRadialGradient(lampX, lampTopY, 4, lampX, lampTopY, 64 * lPulse);
      lGlow.addColorStop(0, 'rgba(255, 232, 152, 0.85)');
      lGlow.addColorStop(0.45, 'rgba(255, 196, 92, 0.25)');
      lGlow.addColorStop(1, 'rgba(255, 196, 92, 0)');
      ctx.fillStyle = lGlow;
      ctx.beginPath();
      ctx.arc(lampX, lampTopY, 64 * lPulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.roundRect(lampX - 11, lampTopY - 12, 22, 24, 6);
      ctx.fill();

      ctx.strokeStyle = '#2f8f5b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(lampX, lampTopY + 26, 9, 0, Math.PI * 2);
      ctx.stroke();

      const smX = bx + 276;
      ctx.fillStyle = '#e8f3ff';
      ctx.beginPath();
      ctx.arc(smX, floorY - 18, 19, 0, Math.PI * 2);
      ctx.arc(smX, floorY - 44, 14, 0, Math.PI * 2);
      ctx.arc(smX, floorY - 64, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e63946';
      ctx.fillRect(smX - 10, floorY - 56, 20, 5);
      ctx.fillStyle = '#ff8c24';
      ctx.beginPath();
      ctx.moveTo(smX + 2, floorY - 64);
      ctx.lineTo(smX + 12, floorY - 62);
      ctx.lineTo(smX + 2, floorY - 60);
      ctx.fill();
    }

    this.renderFullSkySnow(ctx, width, floorY);

    const streetGrad = ctx.createLinearGradient(0, floorY, 0, height);
    streetGrad.addColorStop(0, '#dbe9f8');
    streetGrad.addColorStop(0.16, '#9cb4cf');
    streetGrad.addColorStop(0.22, '#3d455e');
    streetGrad.addColorStop(1, '#23283b');
    ctx.fillStyle = streetGrad;
    ctx.fillRect(0, floorY - 4, width, height - floorY + 4);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      const cobW = 44;
      const cOff = -(scrollX % cobW);
      ctx.beginPath();
      for (let x = cOff; x < width + cobW; x += cobW) {
        ctx.roundRect(x, floorY + 26, 30, 12, 6);
        ctx.roundRect(x + 18, floorY + 44, 30, 12, 6);
      }
      ctx.fill();
  }

  // ============================================================================
  // BIOME 4: WINTER COURTYARD PORCH
  // ============================================================================
  private renderWinterCourtyardBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    time: number,
  ): void {
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#071529');
    sky.addColorStop(0.45, '#123152');
    sky.addColorStop(1, '#234c6e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, floorY);

    const aurora = ctx.createLinearGradient(0, floorY * 0.14, width, floorY * 0.36);
    aurora.addColorStop(0, 'rgba(72, 219, 172, 0)');
    aurora.addColorStop(0.5, `rgba(82, 232, 178, ${0.13 + Math.sin(time * 1.4) * 0.04})`);
    aurora.addColorStop(1, 'rgba(255, 206, 112, 0)');
    ctx.fillStyle = aurora;
    ctx.fillRect(0, floorY * 0.08, width, floorY * 0.35);

    const houseW = Math.min(250, width * 0.64);
    const houseX = (width - houseW) / 2;
    const houseH = 140;
    const houseY = floorY - houseH;

    ctx.fillStyle = 'rgba(25, 34, 58, 0.72)';
    ctx.beginPath();
    ctx.moveTo(houseX - 18, houseY + 34);
    ctx.lineTo(width / 2, houseY - 22);
    ctx.lineTo(houseX + houseW + 18, houseY + 34);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(houseX, houseY + 32, houseW, houseH - 32);

    ctx.fillStyle = 'rgba(255, 214, 126, 0.68)';
    ctx.beginPath();
    ctx.roundRect(houseX + 34, houseY + 54, 46, 52, 8);
    ctx.roundRect(houseX + houseW - 80, houseY + 54, 46, 52, 8);
    ctx.fill();

    this.drawSnowyPine(ctx, 26, floorY, 195, '#173b47', 'rgba(232, 245, 255, 0.7)');
    this.drawSnowyPine(ctx, width - 26, floorY, 195, '#173b47', 'rgba(232, 245, 255, 0.7)');

    this.renderFairyGarland(ctx, width, Math.max(58, floorY * 0.1), 0, time, 5);
    this.renderFullSkySnow(ctx, width, floorY);

    const deckGrad = ctx.createLinearGradient(0, floorY, 0, height);
    deckGrad.addColorStop(0, '#eef7ff');
    deckGrad.addColorStop(0.1, '#6d4934');
    deckGrad.addColorStop(1, '#3b2519');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, floorY - 4, width, height - floorY + 4);
  }

  // ============================================================================
  // BIOME 5: GRAND FESTIVE FIREPLACE HALL
  // ============================================================================
  private renderFireplaceHallBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
  ): void {
    const wall = ctx.createLinearGradient(0, 0, 0, floorY);
    wall.addColorStop(0, '#231122');
    wall.addColorStop(0.6, '#3b1a2d');
    wall.addColorStop(1, '#4c2233');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, floorY);

    this.renderIndoorWindows(ctx, width, floorY, scrollX, time, true);

    const segW = 380;
    const fPar = scrollX * 0.46;
    const s0 = Math.floor(fPar / segW) - 1;
    const s1 = s0 + Math.ceil(width / segW) + 3;

    for (let s = s0; s <= s1; s++) {
      const fpX = s * segW - fPar + 70;
      const fpW = 148;
      const fpH = 132;
      const fpY = floorY - fpH;

      const flicker = 0.88 + 0.12 * Math.sin(time * 11 + s * 2);
      const fireAura = ctx.createRadialGradient(
        fpX + fpW / 2,
        floorY - 34,
        10,
        fpX + fpW / 2,
        floorY - 34,
        135 * flicker,
      );
      fireAura.addColorStop(0, 'rgba(255, 168, 62, 0.45)');
      fireAura.addColorStop(0.6, 'rgba(255, 112, 42, 0.14)');
      fireAura.addColorStop(1, 'rgba(255, 112, 42, 0)');
      ctx.fillStyle = fireAura;
      ctx.beginPath();
      ctx.arc(fpX + fpW / 2, floorY - 34, 135 * flicker, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#5c342e';
      ctx.beginPath();
      ctx.roundRect(fpX, fpY, fpW, fpH, 8);
      ctx.fill();

      ctx.fillStyle = '#7d4b38';
      ctx.beginPath();
      ctx.roundRect(fpX - 12, fpY - 8, fpW + 24, 14, 6);
      ctx.fill();

      ctx.fillStyle = '#1c0d12';
      ctx.beginPath();
      ctx.roundRect(fpX + 26, fpY + 38, fpW - 52, fpH - 38, [36, 36, 0, 0]);
      ctx.fill();

      const cx = fpX + fpW / 2;
      const baseFireY = floorY - 4;
      const flameH1 = 36 + Math.sin(time * 13 + s) * 7;
      const flameH2 = 28 + Math.cos(time * 16 + s) * 6;

      ctx.fillStyle = '#ff6b2b';
      ctx.beginPath();
      ctx.ellipse(cx - 12, baseFireY - 14, 14, flameH2 * 0.6, -0.15, 0, Math.PI * 2);
      ctx.ellipse(cx + 12, baseFireY - 14, 14, flameH2 * 0.6, 0.15, 0, Math.PI * 2);
      ctx.ellipse(cx, baseFireY - 18, 17, flameH1 * 0.65, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffd65c';
      ctx.beginPath();
      ctx.ellipse(cx, baseFireY - 13, 10, flameH1 * 0.42, 0, 0, Math.PI * 2);
      ctx.fill();

      for (let k = 0; k < 3; k++) {
        const stX = fpX + 24 + k * 44;
        const stY = fpY + 4;
        ctx.fillStyle = '#d63447';
        ctx.beginPath();
        ctx.roundRect(stX, stY, 12, 22, 5);
        ctx.roundRect(stX, stY + 15, 18, 9, 4);
        ctx.fill();
        ctx.fillStyle = '#fff8ee';
        ctx.fillRect(stX - 1, stY, 14, 6);
      }
    }

    this.renderFairyGarland(ctx, width, Math.max(48, floorY * 0.08), scrollX * 0.34, time, 5);
    this.renderWoodFloor(
      ctx,
      width,
      height,
      floorY,
      scrollX,
      '#563428',
      '#331c15',
      'rgba(34, 106, 76, 0.62)',
    );
  }

  // ============================================================================
  // BIOME 6: STEALTH COZY LOUNGE ("👀 Тихий тигидик")
  // ============================================================================
  private renderStealthBedroomBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
  ): void {
    const wall = ctx.createLinearGradient(0, 0, 0, floorY);
    wall.addColorStop(0, '#0f162e');
    wall.addColorStop(0.65, '#192242');
    wall.addColorStop(1, '#23284a');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, floorY);

    // Moonlit window on left background
    this.renderIndoorWindows(ctx, width, floorY, scrollX * 0.6, time, false);

    // Hushed night-light garland
    this.renderFairyGarland(ctx, width, Math.max(48, floorY * 0.09), scrollX * 0.3, time, 3);

    // Soft teal-plum bedroom carpet & parquet floor
    this.renderWoodFloor(
      ctx,
      width,
      height,
      floorY,
      scrollX,
      '#3d2d38',
      '#241922',
      'rgba(52, 86, 112, 0.52)',
    );
  }

  // ============================================================================
  // BIOME 7: FESTIVE RUG UNDER THE CHRISTMAS TREE ("📦 Де сховався подарунок?")
  // ============================================================================
  private renderTreeGiftsRugBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    time: number,
  ): void {
    const bg = ctx.createRadialGradient(
      width * 0.5,
      floorY * 0.62,
      30,
      width * 0.5,
      floorY * 0.62,
      height * 0.78,
    );
    bg.addColorStop(0, '#3a1f34');
    bg.addColorStop(0.55, '#221429');
    bg.addColorStop(1, '#110b1c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Soft warm bokeh light circles floating in background
    for (let i = 0; i < 16; i++) {
      const bx = ((i * 73) % width);
      const by = 70 + ((i * 59) % Math.max(140, floorY - 120));
      const pulse = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.save();
      ctx.globalAlpha = 0.09 + pulse * 0.09;
      ctx.fillStyle = GARLAND_COLORS[i % GARLAND_COLORS.length];
      ctx.beginPath();
      ctx.arc(bx, by, 16 + (i % 4) * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Lush pine boughs draping across the top corners
    this.renderFairyGarland(ctx, width, 64, 0, time, 5);

    // Warm wooden floor & large ornate oval festive rug stage!
    const floorStart = floorY - 65;
    const wood = ctx.createLinearGradient(0, floorStart, 0, height);
    wood.addColorStop(0, '#4c3024');
    wood.addColorStop(1, '#291711');
    ctx.fillStyle = wood;
    ctx.fillRect(0, floorStart, width, height - floorStart);

    // Plush circular/oval crimson & gold Christmas rug
    const rugCx = width * 0.5;
    const rugCy = floorY + 12;
    const rugRx = Math.min(210, width * 0.48);
    const rugRy = 86;

    ctx.save();
    ctx.fillStyle = '#7c2234';
    ctx.beginPath();
    ctx.ellipse(rugCx, rugCy, rugRx, rugRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#ffd275';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(rugCx, rugCy, rugRx - 10, rugRy - 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ============================================================================
  // BIOME 8: GIANT CHRISTMAS TREE VERTICAL CLIMB ("🎄 Підкорення ялинки")
  // ============================================================================
  private renderGiantTreeClimbBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    time: number,
    climbRatio: number,
  ): void {
    // Sky/Room transitions smoothly as you climb toward the starry skylight crown!
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#08122b');
    bg.addColorStop(0.55, '#16284c');
    bg.addColorStop(1, '#271e3d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);

    // Twinkling stars & New Year fireworks visible through high skylight windows
    for (let i = 0; i < 26; i++) {
      const sx = (i * 67) % width;
      const sy = ((i * 97 + climbRatio * 340) % height);
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.45 * Math.sin(time * 2.8 + i);
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath();
      ctx.arc(sx, sy, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const fw of this.fireworks) {
      const rawAge = (time - fw.born) / fw.duration;
      if (rawAge < 0 || rawAge >= 1) continue;
      this.drawFestiveFireworkBurst(
        ctx,
        fw.x * width,
        fw.y * height * 0.7,
        rawAge,
        fw.color,
        fw.secondaryColor,
        fw.scale,
      );
    }

    // Giant Evergreen Christmas Tree Silhouette running up the center!
    // Tapers gently as climbRatio approaches 1.0 (the golden star summit!)
    const center = width * 0.5;
    const taper = 1 - climbRatio * 0.58;
    const halfTreeW = Math.max(68, width * 0.46 * taper);

    // Tree trunk core
    ctx.fillStyle = '#3b2318';
    const trunkW = Math.max(22, 46 * taper);
    ctx.fillRect(center - trunkW / 2, 0, trunkW, height);

    // Layered deep pine foliage tiers scrolling vertically
    const tierH = 140;
    const vOffset = (climbRatio * 2400) % tierH;
    for (let y = -tierH + vOffset; y < height + tierH; y += tierH) {
      ctx.fillStyle = 'rgba(20, 74, 52, 0.78)';
      ctx.beginPath();
      ctx.moveTo(center, y - 45);
      ctx.lineTo(center - halfTreeW, y + tierH * 0.85);
      ctx.lineTo(center + halfTreeW, y + tierH * 0.85);
      ctx.closePath();
      ctx.fill();

      // Diagonal warm fairy-light strand across tree foliage
      for (let b = 0; b < 5; b++) {
        const t = (b + 0.5) / 5;
        const bx = center - halfTreeW * 0.72 + t * halfTreeW * 1.44;
        const by = y + 18 + t * 44;
        const colorIndex =
          ((b + Math.floor(y / 50)) % GARLAND_COLORS.length + GARLAND_COLORS.length) %
          GARLAND_COLORS.length;
        const col = GARLAND_COLORS[colorIndex];
        const glow = ctx.createRadialGradient(bx, by, 1.5, bx, by, 14);
        glow.addColorStop(0, col);
        glow.addColorStop(1, 'rgba(255, 200, 90, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ============================================================================
  // SHARED SCENIC HELPERS
  // ============================================================================
  private renderIndoorWindows(
    ctx: CanvasRenderingContext2D,
    width: number,
    floorY: number,
    scrollX: number,
    time: number,
    withFireworks: boolean,
  ): void {
    const winW = Math.min(200, Math.max(145, width * 0.44));
    const winH = Math.min(245, Math.max(160, floorY * 0.42));
    const winY = Math.max(58, floorY * 0.15);
    const period = winW + 175;
    const offset = -((scrollX * 0.18) % period);

    for (let startX = offset - period; startX < width + period; startX += period) {
      if (startX + winW < -20 || startX > width + 20) continue;

      ctx.save();
      ctx.beginPath();
      ctx.roundRect(startX, winY, winW, winH, withFireworks ? [70, 70, 10, 10] : 12);
      ctx.clip();

      const skyGrad = ctx.createLinearGradient(0, winY, 0, winY + winH);
      skyGrad.addColorStop(0, '#0a1026');
      skyGrad.addColorStop(1, '#1d2856');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(startX, winY, winW, winH);

      const moonX = startX + winW * 0.72;
      const moonY = winY + winH * 0.24;
      ctx.fillStyle = '#fff6d1';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 12, 0, Math.PI * 2);
      ctx.fill();

      if (withFireworks) {
        for (const fw of this.fireworks) {
          const rawAge = (time - fw.born) / fw.duration;
          if (rawAge < 0 || rawAge >= 1) continue;
          this.drawFestiveFireworkBurst(
            ctx,
            startX + fw.x * winW,
            winY + fw.y * winH,
            rawAge,
            fw.color,
            fw.secondaryColor,
            fw.scale,
          );
        }
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      for (let i = 0; i < 32; i++) {
        const f = this.snowflakes[i];
        const sx = startX + f.x * winW;
        const sy = winY + f.y * winH;
        ctx.moveTo(sx + f.r, sy);
        ctx.arc(sx, sy, f.r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = withFireworks ? '#6e453b' : '#3b2e4a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(startX, winY, winW, winH, withFireworks ? [70, 70, 10, 10] : 12);
      ctx.stroke();
    }
  }

  private drawFestiveFireworkBurst(
    ctx: CanvasRenderingContext2D,
    fx: number,
    fy: number,
    age: number,
    primaryColor: string,
    secondaryColor: string,
    scale: number,
  ): void {
    const easeOut = 1 - Math.pow(1 - age, 2.3);
    const fade = Math.max(0, 1 - Math.pow(age, 1.55));
    const outerR = (7 + easeOut * 44) * scale;
    const innerR = outerR * 0.56;
    const droop = age * age * 14 * scale;

    ctx.save();

    // Soft sky illumination halo behind the burst
    const skyGlow = ctx.createRadialGradient(fx, fy, 2, fx, fy, outerR * 1.35);
    skyGlow.addColorStop(0, primaryColor);
    skyGlow.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.globalAlpha = fade * 0.28;
    ctx.fillStyle = skyGlow;
    ctx.beginPath();
    ctx.arc(fx, fy, outerR * 1.35, 0, Math.PI * 2);
    ctx.fill();

    // Outer chrysanthemum rays + bright tips
    ctx.globalAlpha = fade * 0.92;
    ctx.strokeStyle = primaryColor;
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const r0 = outerR * (0.34 + age * 0.28);
      const x0 = fx + Math.cos(ang) * r0;
      const y0 = fy + Math.sin(ang) * r0 + droop * 0.45;
      const x1 = fx + Math.cos(ang) * outerR;
      const y1 = fy + Math.sin(ang) * outerR + droop;
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
    }
    ctx.stroke();

    ctx.fillStyle = primaryColor;
    ctx.beginPath();
    for (let k = 0; k < 12; k++) {
      const ang = (k / 12) * Math.PI * 2;
      const px = fx + Math.cos(ang) * outerR;
      const py = fy + Math.sin(ang) * outerR + droop;
      ctx.moveTo(px + 2.4 * scale, py);
      ctx.arc(px, py, 2.4 * scale, 0, Math.PI * 2);
    }
    ctx.fill();

    // Inner golden-pastel ring
    ctx.fillStyle = secondaryColor;
    ctx.globalAlpha = fade * 0.88;
    ctx.beginPath();
    for (let k = 0; k < 8; k++) {
      const ang = ((k + 0.5) / 8) * Math.PI * 2;
      const px = fx + Math.cos(ang) * innerR;
      const py = fy + Math.sin(ang) * innerR + droop * 0.55;
      ctx.moveTo(px + 1.9 * scale, py);
      ctx.arc(px, py, 1.9 * scale, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.restore();
  }

  private renderFullSkySnow(ctx: CanvasRenderingContext2D, width: number, floorY: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    for (const f of this.snowflakes) {
      const sx = f.x * width;
      const sy = f.y * floorY;
      ctx.moveTo(sx + f.r, sy);
      ctx.arc(sx, sy, f.r, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }

  private drawSnowyPine(
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    height: number,
    needleColor: string,
    snowColor: string,
  ): void {
    ctx.save();
    for (let tier = 0; tier < 3; tier++) {
      const tTop = baseY - height + tier * (height * 0.24);
      const tBot = tTop + height * 0.46;
      const halfW = 24 + tier * 14;

      ctx.fillStyle = needleColor;
      ctx.beginPath();
      ctx.moveTo(cx, tTop);
      ctx.lineTo(cx - halfW, tBot);
      ctx.lineTo(cx + halfW, tBot);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = snowColor;
      ctx.beginPath();
      ctx.moveTo(cx, tTop);
      ctx.lineTo(cx - halfW * 0.48, tTop + (tBot - tTop) * 0.42);
      ctx.lineTo(cx + halfW * 0.48, tTop + (tBot - tTop) * 0.42);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  private renderFairyGarland(
    ctx: CanvasRenderingContext2D,
    width: number,
    topY: number,
    parallaxX: number,
    time: number,
    bulbsPerArch: number,
  ): void {
    const span = 152;
    const startIdx = Math.floor(parallaxX / span) - 1;
    const endIdx = startIdx + Math.ceil(width / span) + 3;

    ctx.save();
    for (let idx = startIdx; idx < endIdx; idx++) {
      const x0 = idx * span - parallaxX;
      const x1 = x0 + span;
      const sag = 24 + (Math.abs(idx) % 2) * 6;

      ctx.strokeStyle = 'rgba(20, 18, 30, 0.72)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x0, topY);
      ctx.quadraticCurveTo((x0 + x1) / 2, topY + sag * 2, x1, topY);
      ctx.stroke();

      for (let b = 1; b <= bulbsPerArch; b++) {
        const t = b / (bulbsPerArch + 1);
        const bx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
        const by =
          (1 - t) * (1 - t) * topY + 2 * (1 - t) * t * (topY + sag * 2) + t * t * topY + 3;

        const color = GARLAND_COLORS[Math.abs(idx * 5 + b) % GARLAND_COLORS.length];
        const twinkle = 0.68 + 0.32 * Math.sin(time * 3.1 + idx * 1.7 + b * 1.1);
        const glowR = 19 * twinkle;

        const g = ctx.createRadialGradient(bx, by, 1.5, bx, by, glowR);
        g.addColorStop(0, color);
        g.addColorStop(0.38, 'rgba(255, 205, 112, 0.32)');
        g.addColorStop(1, 'rgba(255, 190, 90, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fffbe8';
        ctx.beginPath();
        ctx.arc(bx, by, 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private renderWoodFloor(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    topColor: string,
    bottomColor: string,
    rugColor: string,
  ): void {
    ctx.fillStyle = '#2d2033';
    ctx.fillRect(0, floorY - 9, width, 9);

    const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
    floorGrad.addColorStop(0, topColor);
    floorGrad.addColorStop(1, bottomColor);
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    ctx.strokeStyle = 'rgba(20, 10, 8, 0.35)';
    ctx.lineWidth = 2;
    const plankW = 92;
    const offset = -(scrollX % plankW);
    for (let x = offset; x < width + plankW; x += plankW) {
      ctx.beginPath();
      ctx.moveTo(x, floorY);
      ctx.lineTo(x - 26, height);
      ctx.stroke();
    }

    const rugY = floorY + 12;
    const rugH = Math.min(34, Math.max(20, (height - floorY) * 0.28));
    ctx.fillStyle = rugColor;
    ctx.fillRect(0, rugY, width, rugH);
    ctx.fillStyle = 'rgba(255, 214, 128, 0.32)';
    ctx.fillRect(0, rugY, width, 2);
    ctx.fillRect(0, rugY + rugH - 2, width, 2);
  }

  // ============================================================================
  // BIOME 9: KURT'S COZY EVENING BATHROOM ("Таємна операція: Підступна Лійка")
  // ============================================================================
  private renderKurtBathroomBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    time: number,
  ): void {
    // Deep twilight-teal glossy ceramic wall tiles
    const wallGrad = ctx.createLinearGradient(0, 0, 0, floorY);
    wallGrad.addColorStop(0, '#102438');
    wallGrad.addColorStop(0.55, '#173852');
    wallGrad.addColorStop(1, '#1e4864');
    ctx.fillStyle = wallGrad;
    ctx.fillRect(0, 0, width, floorY);

    // Subtle ceramic tile grid
    ctx.strokeStyle = 'rgba(174, 232, 248, 0.08)';
    ctx.lineWidth = 1.5;
    const tileW = 46;
    const tileH = 38;
    ctx.beginPath();
    for (let x = 0; x <= width; x += tileW) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, floorY);
    }
    for (let y = 56; y <= floorY; y += tileH) {
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.stroke();

    // Warm bathroom floor tiles & plush coral-gold bathmat
    const floorGrad = ctx.createLinearGradient(0, floorY, 0, height);
    floorGrad.addColorStop(0, '#183046');
    floorGrad.addColorStop(1, '#0e1e2e');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    ctx.fillStyle = 'rgba(255, 168, 112, 0.22)';
    ctx.beginPath();
    ctx.roundRect(width * 0.14, floorY + 56, width * 0.72, 30, 15);
    ctx.fill();

    // Glowing round steamed-up bathroom mirror in center background
    const mirrorX = width * 0.5;
    const mirrorY = Math.max(175, floorY * 0.34);
    const mirrorR = Math.min(78, width * 0.19);

    const mirrorAura = ctx.createRadialGradient(
      mirrorX,
      mirrorY,
      mirrorR * 0.4,
      mirrorX,
      mirrorY,
      mirrorR * 1.65,
    );
    mirrorAura.addColorStop(0, 'rgba(255, 220, 138, 0.36)');
    mirrorAura.addColorStop(1, 'rgba(255, 220, 138, 0)');
    ctx.fillStyle = mirrorAura;
    ctx.beginPath();
    ctx.arc(mirrorX, mirrorY, mirrorR * 1.65, 0, Math.PI * 2);
    ctx.fill();

    const glassGrad = ctx.createLinearGradient(
      mirrorX - mirrorR,
      mirrorY - mirrorR,
      mirrorX + mirrorR,
      mirrorY + mirrorR,
    );
    glassGrad.addColorStop(0, 'rgba(195, 238, 252, 0.32)');
    glassGrad.addColorStop(0.5, 'rgba(235, 250, 255, 0.45)');
    glassGrad.addColorStop(1, 'rgba(164, 218, 240, 0.26)');
    ctx.fillStyle = glassGrad;
    ctx.beginPath();
    ctx.arc(mirrorX, mirrorY, mirrorR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e5b869';
    ctx.lineWidth = 5;
    ctx.stroke();

    // Cute cat paw-print drawn in the mirror steam!
    ctx.fillStyle = 'rgba(32, 74, 98, 0.35)';
    ctx.beginPath();
    ctx.ellipse(mirrorX + 16, mirrorY + 12, 9, 7, -0.2, 0, Math.PI * 2);
    ctx.arc(mirrorX + 7, mirrorY + 1, 3.5, 0, Math.PI * 2);
    ctx.arc(mirrorX + 14, mirrorY - 2, 3.8, 0, Math.PI * 2);
    ctx.arc(mirrorX + 22, mirrorY - 1, 3.8, 0, Math.PI * 2);
    ctx.arc(mirrorX + 27, mirrorY + 5, 3.3, 0, Math.PI * 2);
    ctx.fill();

    // Cozy bathroom wooden shelf on the left with folded pastel towels
    const shX = 24;
    const shY = mirrorY + 18;
    ctx.fillStyle = '#7c5236';
    ctx.beginPath();
    ctx.roundRect(shX, shY, 68, 9, 4);
    ctx.fill();
    ctx.fillStyle = '#ff9aa8';
    ctx.beginPath();
    ctx.roundRect(shX + 8, shY - 13, 46, 13, 5);
    ctx.fill();
    ctx.fillStyle = '#ffe59e';
    ctx.beginPath();
    ctx.roundRect(shX + 10, shY - 24, 42, 11, 5);
    ctx.fill();

    // Gently rising iridescent soap bubbles across the bathroom air
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const bx = ((i * 73 + Math.sin(time * 1.4 + i) * 18) % (width - 36)) + 18;
      const cycle = ((time * (22 + (i % 4) * 7) + i * 54) % (floorY - 90));
      const by = floorY - 40 - cycle;
      const br = 5 + (i % 4) * 3;
      ctx.strokeStyle = 'rgba(205, 246, 255, 0.42)';
      ctx.fillStyle = 'rgba(180, 238, 255, 0.1)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Warm festive garland lights overhead
    this.renderFairyGarland(ctx, width, 58, 0, time, 4);
  }

  // ============================================================================
  // BIOME 10: SUNNY SUMMER MALLORCA HOTEL RESTAURANT BALCONY (Murka's Secret!)
  // ============================================================================
  private renderMallorcaBalconyBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    time: number,
  ): void {
    const seaTopY = Math.round(floorY * 0.48);
    const beachTopY = Math.round(floorY * 0.72);
    const terraceTopY = Math.round(floorY * 0.8);

    // 1. Clear Mediterranean Summer Sky
    const skyGrad = ctx.createLinearGradient(0, 0, 0, seaTopY);
    skyGrad.addColorStop(0, '#2a8fe8');
    skyGrad.addColorStop(0.58, '#6ec8ff');
    skyGrad.addColorStop(1, '#fff3c8');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, width, seaTopY + 4);

    // Glowing summer sun & rays
    const sunX = width * 0.8;
    const sunY = Math.max(118, seaTopY * 0.36);
    const sunPulse = 1 + Math.sin(time * 2.2) * 0.06;
    const sunHalo = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 110 * sunPulse);
    sunHalo.addColorStop(0, 'rgba(255, 246, 178, 0.95)');
    sunHalo.addColorStop(0.4, 'rgba(255, 218, 108, 0.38)');
    sunHalo.addColorStop(1, 'rgba(255, 218, 108, 0)');
    ctx.fillStyle = sunHalo;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 110 * sunPulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9d6';
    ctx.beginPath();
    ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
    ctx.fill();

    // Soft drifting summer clouds
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    for (let c = 0; c < 2; c++) {
      const cx = ((c * 210 + time * (10 + c * 4)) % (width + 120)) - 60;
      const cy = 115 + c * 46;
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.arc(cx + 18, cy - 6, 22, 0, Math.PI * 2);
      ctx.arc(cx + 38, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant Tramuntana Mallorca coastal headland silhouette
    ctx.fillStyle = '#6da48c';
    ctx.beginPath();
    ctx.moveTo(0, seaTopY + 2);
    ctx.quadraticCurveTo(width * 0.14, seaTopY - 38, width * 0.32, seaTopY - 12);
    ctx.quadraticCurveTo(width * 0.42, seaTopY - 2, width * 0.48, seaTopY + 2);
    ctx.closePath();
    ctx.fill();

    // 2. Turquoise-Azure Mediterranean Sea & sparkling waves
    const seaGrad = ctx.createLinearGradient(0, seaTopY, 0, beachTopY);
    seaGrad.addColorStop(0, '#0c7fb5');
    seaGrad.addColorStop(0.55, '#19aecb');
    seaGrad.addColorStop(1, '#4be2df');
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, seaTopY, width, beachTopY - seaTopY + 4);

    // Animated sun-glitter wave lines
    ctx.strokeStyle = 'rgba(255, 252, 224, 0.58)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let w = 0; w < 14; w++) {
      const wy = seaTopY + 14 + (w % 5) * ((beachTopY - seaTopY - 24) / 5);
      const wx = ((w * 67 + Math.sin(time * 1.8 + w) * 16) % (width - 30)) + 10;
      ctx.moveTo(wx, wy);
      ctx.lineTo(wx + 18 + (w % 3) * 7, wy);
    }
    ctx.stroke();

    // Little white Mediterranean sailboat gliding on the bay
    const boatX = ((width * 0.62 + time * 11) % (width - 60)) + 30;
    const boatY = seaTopY + 28 + Math.sin(time * 2.3) * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(boatX, boatY - 22);
    ctx.lineTo(boatX + 13, boatY - 3);
    ctx.lineTo(boatX - 2, boatY - 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#d95d39';
    ctx.beginPath();
    ctx.moveTo(boatX - 10, boatY - 1);
    ctx.lineTo(boatX + 15, boatY - 1);
    ctx.lineTo(boatX + 10, boatY + 5);
    ctx.lineTo(boatX - 6, boatY + 5);
    ctx.closePath();
    ctx.fill();

    // 3. Golden Sandy Mallorca Beach & white sea foam shoreline
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    ctx.beginPath();
    for (let fx = 0; fx <= width; fx += 28) {
      const waveY = beachTopY + Math.sin(time * 2.6 + fx * 0.05) * 3;
      ctx.arc(fx, waveY, 15, 0, Math.PI * 2);
    }
    ctx.fill();

    const sandGrad = ctx.createLinearGradient(0, beachTopY, 0, terraceTopY);
    sandGrad.addColorStop(0, '#fae09e');
    sandGrad.addColorStop(1, '#ecc273');
    ctx.fillStyle = sandGrad;
    ctx.fillRect(0, beachTopY, width, terraceTopY - beachTopY + 6);

    // Swaying Mediterranean palm fronds at left & right edges
    ctx.save();
    const sway = Math.sin(time * 2.0) * 0.05;
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.translate(side === -1 ? -6 : width + 6, seaTopY + 26);
      ctx.scale(side === -1 ? 1 : -1, 1);
      ctx.rotate(sway);
      ctx.fillStyle = '#248248';
      for (let f = 0; f < 4; f++) {
        ctx.save();
        ctx.rotate(-0.38 + f * 0.24);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(48, -18, 92, 6);
        ctx.quadraticCurveTo(46, 4, 0, 6);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();

    // 4. Hotel Restaurant Stone Balustrade Railing overlooking the beach!
    const railTopY = terraceTopY - 38;
    ctx.fillStyle = '#f4ead8';
    ctx.strokeStyle = '#cbb99c';
    ctx.lineWidth = 1.5;
    for (let bx = 18; bx < width; bx += 34) {
      ctx.beginPath();
      ctx.roundRect(bx, railTopY + 8, 12, 30, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#fbf5ea';
    ctx.beginPath();
    ctx.roundRect(0, railTopY, width, 10, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e6d7be';
    ctx.fillRect(0, terraceTopY - 4, width, 7);

    // 5. Spacious Warm Terracotta Hotel Balcony Floor
    const floorGrad = ctx.createLinearGradient(0, terraceTopY, 0, height);
    floorGrad.addColorStop(0, '#d8825b');
    floorGrad.addColorStop(1, '#a95436');
    ctx.fillStyle = floorGrad;
    ctx.fillRect(0, terraceTopY, width, height - terraceTopY);

    ctx.strokeStyle = 'rgba(110, 42, 22, 0.26)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let tx = -40; tx < width + 60; tx += 54) {
      ctx.moveTo(tx, terraceTopY);
      ctx.lineTo(tx - 36, height);
    }
    for (let ty = terraceTopY + 26; ty < height; ty += 34) {
      ctx.moveTo(0, ty);
      ctx.lineTo(width, ty);
    }
    ctx.stroke();

    // 6. Striped Coral & Cream Hotel Restaurant Sun-Awning across the top!
    const awningH = 54;
    const stripeW = 34;
    const count = Math.ceil(width / stripeW) + 1;
    for (let i = 0; i < count; i++) {
      const sx = i * stripeW;
      ctx.fillStyle = i % 2 === 0 ? '#e75a4d' : '#fff8eb';
      ctx.beginPath();
      ctx.rect(sx, 0, stripeW, awningH - 10);
      ctx.arc(sx + stripeW / 2, awningH - 10, stripeW / 2, 0, Math.PI);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(120, 30, 22, 0.22)';
    ctx.fillRect(0, awningH - 12, width, 3);
  }
}
