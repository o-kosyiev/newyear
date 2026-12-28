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
  born: number;
  duration: number;
}

const GARLAND_COLORS = ['#ffd97d', '#ff9b54', '#ff6b7a', '#6eeb9d', '#ffe8a3'];
const FIREWORK_COLORS = ['#ffd966', '#ff7b89', '#7bf1a8', '#ffb347'];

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

  public update(dt: number, time: number, levelId: LevelId): void {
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

    if (LEVELS[levelId].hasFireworks) {
      if (time >= this.nextFireworkTime) {
        this.fireworks.push({
          x: 0.15 + Math.random() * 0.7,
          y: 0.16 + Math.random() * 0.26,
          color: FIREWORK_COLORS[Math.floor(Math.random() * FIREWORK_COLORS.length)],
          born: time,
          duration: 1.45,
        });
        this.nextFireworkTime = time + 1.2 + Math.random() * 1.3;
      }
      this.fireworks = this.fireworks.filter((fw) => time - fw.born < fw.duration);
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
    }
  }

  // ============================================================================
  // BIOME 1: COZY NIGHT APARTMENT (Kitchen -> Hallway -> Living Room)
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

    // Subtle vertical wallpaper stripes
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
    this.renderWoodFloor(ctx, width, height, floorY, scrollX, '#4a352c', '#2e201b', 'rgba(116, 46, 62, 0.48)');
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
  // BIOME 2: STARRY WINTER ROOFTOPS & BALCONIES (Outdoor Moonlight!)
  // ============================================================================
  private renderRooftopsBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
  ): void {
    // Deep open starry winter sky
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#061028');
    sky.addColorStop(0.55, '#132856');
    sky.addColorStop(1, '#26457a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, floorY);

    // Twinkling stars
    ctx.fillStyle = '#fff9e6';
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 89 - scrollX * 0.05) % (width + 40) + (width + 40)) % (width + 40) - 20;
      const sy = 38 + ((i * 47) % Math.max(120, floorY * 0.48));
      const tw = 0.45 + 0.55 * Math.sin(time * 2.5 + i * 1.9);
      ctx.globalAlpha = tw;
      ctx.beginPath();
      ctx.arc(sx, sy, (i % 3) * 0.6 + 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Giant Golden Winter Full Moon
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

    // Distant city towers silhouette (0.18x)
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

    // Midground pitched snowy rooftops & smoking brick chimneys (0.45x)
    const roofSpan = 260;
    const rPar = scrollX * 0.45;
    const firstR = Math.floor(rPar / roofSpan) - 1;
    const lastR = firstR + Math.ceil(width / roofSpan) + 3;

    for (let r = firstR; r <= lastR; r++) {
      const rx = r * roofSpan - rPar;
      const peakH = 118 + (Math.abs(r) % 2) * 26;

      // Brick chimney with rising smoke puffs
      const chX = rx + 178;
      const chY = floorY - peakH - 18;
      ctx.fillStyle = '#4a2c35';
      ctx.fillRect(chX, chY, 28, 60);
      ctx.fillStyle = '#dcebfa';
      ctx.beginPath();
      ctx.roundRect(chX - 3, chY - 3, 34, 8, 4);
      ctx.fill();

      // Cozy smoke rings drifting up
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

      // Pitched roof silhouette
      ctx.fillStyle = '#1b2c52';
      ctx.beginPath();
      ctx.moveTo(rx - 12, floorY);
      ctx.lineTo(rx + roofSpan * 0.46, floorY - peakH);
      ctx.lineTo(rx + roofSpan + 12, floorY);
      ctx.closePath();
      ctx.fill();

      // Snow ridge along roof slope
      ctx.strokeStyle = '#dbeeff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx - 6, floorY - 2);
      ctx.lineTo(rx + roofSpan * 0.46, floorY - peakH);
      ctx.lineTo(rx + roofSpan + 6, floorY - 2);
      ctx.stroke();

      // Glowing attic dormer window
      const wx = rx + roofSpan * 0.46 - 14;
      const wy = floorY - peakH * 0.55;
      ctx.fillStyle = '#ffd57e';
      ctx.beginPath();
      ctx.roundRect(wx, wy, 28, 32, [12, 12, 3, 3]);
      ctx.fill();
    }

    // Outdoor string lights across sky
    this.renderFairyGarland(ctx, width, Math.max(54, floorY * 0.11), scrollX * 0.38, time, 4);

    // Full-sky gently falling snowflakes
    this.renderFullSkySnow(ctx, width, floorY);

    // Foreground rooftop snow ledge & brick parapet
    const parapetGrad = ctx.createLinearGradient(0, floorY, 0, height);
    parapetGrad.addColorStop(0, '#363d5c');
    parapetGrad.addColorStop(1, '#1d2238');
    ctx.fillStyle = parapetGrad;
    ctx.fillRect(0, floorY, width, height - floorY);

    // Brick seams
    ctx.strokeStyle = 'rgba(12, 15, 30, 0.45)';
    ctx.lineWidth = 2;
    const brickW = 68;
    const bOff = -(scrollX % brickW);
    for (let x = bOff; x < width + brickW; x += brickW) {
      ctx.beginPath();
      ctx.moveTo(x, floorY + 12);
      ctx.lineTo(x, height);
      ctx.stroke();
    }

    // Thick fluffy snow cap along rooftop edge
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
    // Crisp winter evening sky with warm market horizon glow
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#0d1b36');
    sky.addColorStop(0.65, '#1f3963');
    sky.addColorStop(1, '#474368');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, floorY);

    // Distant snowy pine forest silhouette (0.24x)
    const treeStep = 74;
    const treePar = scrollX * 0.24;
    const t0 = Math.floor(treePar / treeStep) - 1;
    const t1 = t0 + Math.ceil(width / treeStep) + 3;
    for (let i = t0; i <= t1; i++) {
      const tx = i * treeStep - treePar;
      const th = 105 + (Math.abs(i * 7) % 55);
      this.drawSnowyPine(ctx, tx, floorY - 12, th, '#17304a', 'rgba(218, 236, 255, 0.35)');
    }

    // Midground Christmas Market wooden chalets, streetlamps & snowmen (0.5x)
    const blockW = 330;
    const mPar = scrollX * 0.5;
    const b0 = Math.floor(mPar / blockW) - 1;
    const b1 = b0 + Math.ceil(width / blockW) + 3;

    for (let b = b0; b <= b1; b++) {
      const bx = b * blockW - mPar;

      // Cozy wooden Christmas Market booth
      const stallX = bx + 26;
      const stallW = 138;
      const stallH = 112;
      const stallY = floorY - stallH;

      ctx.fillStyle = '#4e3124';
      ctx.beginPath();
      ctx.roundRect(stallX, stallY + 20, stallW, stallH - 20, 6);
      ctx.fill();

      // Warm glowing booth counter window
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

      // Festive red & cream awning roof + snow cap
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

      // Vintage Wrought-Iron Streetlamp with wreath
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

      // Cute pine wreath on lamppost
      ctx.strokeStyle = '#2f8f5b';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(lampX, lampTopY + 26, 9, 0, Math.PI * 2);
      ctx.stroke();

      // Cheerful Snowman next to lamppost
      const smX = bx + 276;
      ctx.fillStyle = '#e8f3ff';
      ctx.beginPath();
      ctx.arc(smX, floorY - 18, 19, 0, Math.PI * 2);
      ctx.arc(smX, floorY - 44, 14, 0, Math.PI * 2);
      ctx.arc(smX, floorY - 64, 10, 0, Math.PI * 2);
      ctx.fill();
      // Red scarf & carrot nose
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

    // Snow-covered cobblestone street floor
    const streetGrad = ctx.createLinearGradient(0, floorY, 0, height);
    streetGrad.addColorStop(0, '#dbe9f8');
    streetGrad.addColorStop(0.16, '#9cb4cf');
    streetGrad.addColorStop(0.22, '#3d455e');
    streetGrad.addColorStop(1, '#23283b');
    ctx.fillStyle = streetGrad;
    ctx.fillRect(0, floorY - 4, width, height - floorY + 4);

    // Cobblestone pattern
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    const cobW = 44;
    const cOff = -(scrollX % cobW);
    for (let x = cOff; x < width + cobW; x += cobW) {
      ctx.beginPath();
      ctx.roundRect(x, floorY + 26, 30, 12, 6);
      ctx.roundRect(x + 18, floorY + 44, 30, 12, 6);
      ctx.fill();
    }
  }

  // ============================================================================
  // BIOME 4: WINTER COURTYARD PORCH (Symmetric Frame for Vertical Catcher!)
  // ============================================================================
  private renderWinterCourtyardBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    time: number,
  ): void {
    // Northern aurora winter night sky
    const sky = ctx.createLinearGradient(0, 0, 0, floorY);
    sky.addColorStop(0, '#071529');
    sky.addColorStop(0.45, '#123152');
    sky.addColorStop(1, '#234c6e');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, floorY);

    // Soft aurora borealis ribbon shimmer
    const aurora = ctx.createLinearGradient(0, floorY * 0.14, width, floorY * 0.36);
    aurora.addColorStop(0, 'rgba(72, 219, 172, 0)');
    aurora.addColorStop(0.5, `rgba(82, 232, 178, ${0.13 + Math.sin(time * 1.4) * 0.04})`);
    aurora.addColorStop(1, 'rgba(255, 206, 112, 0)');
    ctx.fillStyle = aurora;
    ctx.fillRect(0, floorY * 0.08, width, floorY * 0.35);

    // Cozy cottage silhouette with glowing warm windows in background center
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

    // Warm cottage windows
    ctx.fillStyle = 'rgba(255, 214, 126, 0.68)';
    ctx.beginPath();
    ctx.roundRect(houseX + 34, houseY + 54, 46, 52, 8);
    ctx.roundRect(houseX + houseW - 80, houseY + 54, 46, 52, 8);
    ctx.fill();

    // Framing snow-laden pine trees on Left and Right edges
    this.drawSnowyPine(ctx, 26, floorY, 195, '#173b47', 'rgba(232, 245, 255, 0.7)');
    this.drawSnowyPine(ctx, width - 26, floorY, 195, '#173b47', 'rgba(232, 245, 255, 0.7)');

    // Festive fairy garland strung across top of porch
    this.renderFairyGarland(ctx, width, Math.max(58, floorY * 0.1), 0, time, 5);
    this.renderFullSkySnow(ctx, width, floorY);

    // Snowy wooden courtyard deck
    const deckGrad = ctx.createLinearGradient(0, floorY, 0, height);
    deckGrad.addColorStop(0, '#eef7ff');
    deckGrad.addColorStop(0.1, '#6d4934');
    deckGrad.addColorStop(1, '#3b2519');
    ctx.fillStyle = deckGrad;
    ctx.fillRect(0, floorY - 4, width, height - floorY + 4);
  }

  // ============================================================================
  // BIOME 5: GRAND FESTIVE FIREPLACE HALL (Roaring Fire & 2027 Fireworks!)
  // ============================================================================
  private renderFireplaceHallBiome(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    floorY: number,
    scrollX: number,
    time: number,
  ): void {
    // Rich royal cranberry-burgundy wall
    const wall = ctx.createLinearGradient(0, 0, 0, floorY);
    wall.addColorStop(0, '#231122');
    wall.addColorStop(0.6, '#3b1a2d');
    wall.addColorStop(1, '#4c2233');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, width, floorY);

    // Tall arched palace windows with New Year 2027 fireworks outside
    this.renderIndoorWindows(ctx, width, floorY, scrollX, time, true);

    // Grand Brick Fireplaces with animated crackling flames & stockings (0.46x)
    const segW = 380;
    const fPar = scrollX * 0.46;
    const s0 = Math.floor(fPar / segW) - 1;
    const s1 = s0 + Math.ceil(width / segW) + 3;

    for (let s = s0; s <= s1; s++) {
      const fpX = s * segW - fPar + 70;
      const fpW = 148;
      const fpH = 132;
      const fpY = floorY - fpH;

      // Warm flickering firelight aura on wall & floor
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

      // Stone & brick fireplace surround
      ctx.fillStyle = '#5c342e';
      ctx.beginPath();
      ctx.roundRect(fpX, fpY, fpW, fpH, 8);
      ctx.fill();

      // Mantelpiece shelf
      ctx.fillStyle = '#7d4b38';
      ctx.beginPath();
      ctx.roundRect(fpX - 12, fpY - 8, fpW + 24, 14, 6);
      ctx.fill();

      // Dark hearth opening
      ctx.fillStyle = '#1c0d12';
      ctx.beginPath();
      ctx.roundRect(fpX + 26, fpY + 38, fpW - 52, fpH - 38, [36, 36, 0, 0]);
      ctx.fill();

      // Animated roaring golden-orange flames!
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

      // Hanging Christmas stockings on mantel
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

    // Lush double festive garlands
    this.renderFairyGarland(ctx, width, Math.max(48, floorY * 0.08), scrollX * 0.34, time, 5);

    // Rich mahogany floor with royal emerald-and-gold carpet runner
    this.renderWoodFloor(ctx, width, height, floorY, scrollX, '#563428', '#331c15', 'rgba(34, 106, 76, 0.62)');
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

      // Moon
      const moonX = startX + winW * 0.72;
      const moonY = winY + winH * 0.24;
      ctx.fillStyle = '#fff6d1';
      ctx.beginPath();
      ctx.arc(moonX, moonY, 12, 0, Math.PI * 2);
      ctx.fill();

      if (withFireworks) {
        for (const fw of this.fireworks) {
          const age = (time - fw.born) / fw.duration;
          const fx = startX + fw.x * winW;
          const fy = winY + fw.y * winH;
          const radius = 8 + age * 38;
          ctx.save();
          ctx.globalAlpha = Math.max(0, 1 - age);
          ctx.fillStyle = fw.color;
          for (let k = 0; k < 10; k++) {
            const ang = (k / 10) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(fx + Math.cos(ang) * radius, fy + Math.sin(ang) * radius, 2.3, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      for (let i = 0; i < 32; i++) {
        const f = this.snowflakes[i];
        ctx.beginPath();
        ctx.arc(startX + f.x * winW, winY + f.y * winH, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      ctx.strokeStyle = withFireworks ? '#6e453b' : '#3b2e4a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(startX, winY, winW, winH, withFireworks ? [70, 70, 10, 10] : 12);
      ctx.stroke();
    }
  }

  private renderFullSkySnow(ctx: CanvasRenderingContext2D, width: number, floorY: number): void {
    ctx.save();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.82)';
    for (const f of this.snowflakes) {
      ctx.beginPath();
      ctx.arc(f.x * width, f.y * floorY, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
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
}
