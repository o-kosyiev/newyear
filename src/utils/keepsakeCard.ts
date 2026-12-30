import { getLoadedAssets } from '../game/assets';
import type { CharacterId } from '../game/types';

export type KeepsakeSaveOutcome = 'shared' | 'downloaded' | 'cancelled';

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  color = '#ffe07a',
): void {
  const innerR = Math.max(2.5, outerR * 0.3);
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawContainedSprite(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement | undefined,
  cx: number,
  bottomY: number,
  maxW: number,
  maxH: number,
): void {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, cx - w / 2, bottomY - h, w, h);
}

/**
 * Generates a crisp 1080x1350 (4:5 portrait) festive keepsake postcard PNG
 * and triggers iOS Safari native Share Sheet ("Save Image") or direct PNG download.
 */
export async function shareOrDownloadKeepsakeCard(options: {
  heroCharacter: CharacterId;
  allSecretsCleared: boolean;
}): Promise<KeepsakeSaveOutcome> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D unavailable');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // 1. Rich twilight-to-crimson festive room background
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, '#101634');
  bg.addColorStop(0.66, '#1e244c');
  bg.addColorStop(0.74, '#4e1d32');
  bg.addColorStop(1, '#361224');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Warm golden aura behind the Christmas tree & cats
  const aura = ctx.createRadialGradient(W / 2, 650, 40, W / 2, 650, 470);
  aura.addColorStop(0, 'rgba(255, 206, 102, 0.34)');
  aura.addColorStop(0.55, 'rgba(255, 174, 72, 0.12)');
  aura.addColorStop(1, 'rgba(255, 174, 72, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(W / 2, 650, 470, 0, Math.PI * 2);
  ctx.fill();

  // Soft bokeh & starry night sparkles
  const bokehColors = ['#ffe08a', '#ff9b64', '#9be7ff', '#7bf1a8'];
  for (let i = 0; i < 38; i++) {
    const bx = 70 + ((i * 173) % (W - 140));
    const by = 110 + ((i * 137) % 790);
    const br = 3 + (i % 4) * 2.5;
    ctx.save();
    ctx.globalAlpha = 0.22 + (i % 5) * 0.1;
    ctx.fillStyle = bokehColors[i % bokehColors.length];
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Festive crimson rug panel at bottom
  const rugTop = 918;
  ctx.fillStyle = 'rgba(122, 30, 52, 0.92)';
  ctx.strokeStyle = 'rgba(245, 198, 105, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(62, rugTop, W - 124, H - rugTop - 62, 28);
  ctx.fill();
  ctx.stroke();

  // Top draped glowing fairy-light garland
  const garlandCols = ['#ffd866', '#ff8e72', '#7eeeae', '#ffc458', '#9ee0ff'];
  ctx.strokeStyle = 'rgba(105, 84, 58, 0.85)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const gx = 68 + ((W - 136) * i) / 16;
    const gy = 74 + Math.abs(Math.sin((i / 16) * Math.PI * 3)) * 24;
    if (i === 0) ctx.moveTo(gx, gy);
    else ctx.lineTo(gx, gy);
  }
  ctx.stroke();

  for (let i = 0; i <= 16; i++) {
    const gx = 68 + ((W - 136) * i) / 16;
    const gy = 74 + Math.abs(Math.sin((i / 16) * Math.PI * 3)) * 24;
    const col = garlandCols[i % garlandCols.length];
    const g = ctx.createRadialGradient(gx, gy + 4, 2, gx, gy + 4, 20);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(255, 200, 90, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(gx, gy + 4, 20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.ellipse(gx, gy + 4, 5.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Top Mission Accomplished pill
  const pillText = options.allSecretsCleared
    ? 'МІСІЮ ТА ВСІ СЕКРЕТИ ВИКОНАНО НА 100% • 2027'
    : 'ОПЕРАЦІЮ ПОДАРУНОК ВИКОНАНО • 2027';
  ctx.font = '800 22px Nunito, -apple-system, sans-serif';
  const pillW = Math.min(W - 160, ctx.measureText(pillText).width + 88);
  const pillX = (W - pillW) / 2;
  const pillY = 132;

  ctx.fillStyle = 'rgba(28, 34, 74, 0.92)';
  ctx.strokeStyle = '#ffd680';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(pillX, pillY, pillW, 48, 24);
  ctx.fill();
  ctx.stroke();

  drawSparkleStar(ctx, pillX + 26, pillY + 24, 9);
  drawSparkleStar(ctx, pillX + pillW - 26, pillY + 24, 9);

  ctx.fillStyle = '#ffe39c';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(pillText, W / 2, pillY + 25);

  // Main Festive Titles
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(8, 10, 26, 0.7)';
  ctx.font = '700 62px Comfortaa, Nunito, -apple-system, sans-serif';
  ctx.fillText('З Новим 2027 роком!', W / 2, 266);
  ctx.fillStyle = '#fffaf0';
  ctx.fillText('З Новим 2027 роком!', W / 2, 262);

  ctx.font = '800 34px Comfortaa, Nunito, -apple-system, sans-serif';
  ctx.fillStyle = '#ffd470';
  ctx.fillText('Нічна місія: Операція Подарунок', W / 2, 316);

  // Sprites: Tree, Secret Gift, Murka, Kurt, Snowflakes, Tangerines
  const assets = getLoadedAssets();
  drawContainedSprite(ctx, assets['item-snowflake'], 135, 445, 58, 58);
  drawContainedSprite(ctx, assets['item-snowflake'], W - 135, 445, 58, 58);

  // Center Decorated Christmas Tree
  drawContainedSprite(ctx, assets['prop-tree'], W / 2, 930, 470, 545);

  // Soft shadows beneath cats & gift
  ctx.fillStyle = 'rgba(10, 6, 18, 0.48)';
  for (const [sx, sy, rx, ry] of [
    [255, 972, 118, 20],
    [W - 255, 972, 118, 20],
    [W / 2, 986, 86, 16],
  ]) {
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Happy Murka (Left) & Happy Kurt (Right) + Gift Box & Tangerine in Center!
  drawContainedSprite(ctx, assets['murka-happy'], 255, 975, 310, 325);
  drawContainedSprite(ctx, assets['kurt-happy'], W - 255, 975, 310, 325);
  drawContainedSprite(ctx, assets['prop-secret-gift'], W / 2, 992, 188, 188);
  drawContainedSprite(ctx, assets['item-tangerine'], W / 2 - 102, 994, 66, 66);
  drawContainedSprite(ctx, assets['item-star-magnet'], W / 2 + 104, 992, 66, 66);

  // Cat Agent Name Pills
  for (const [cx, name, isHero] of [
    [255, 'Агент Мурка', options.heroCharacter === 'murka'],
    [W - 255, 'Агент Курт', options.heroCharacter === 'kurt'],
  ] as const) {
    const pw = 236;
    const ph = 46;
    ctx.fillStyle = isHero ? 'rgba(52, 38, 82, 0.96)' : 'rgba(26, 22, 50, 0.92)';
    ctx.strokeStyle = isHero ? '#ffd666' : 'rgba(255, 212, 122, 0.72)';
    ctx.lineWidth = isHero ? 3 : 2;
    ctx.beginPath();
    ctx.roundRect(cx - pw / 2, 996, pw, ph, 23);
    ctx.fill();
    ctx.stroke();

    ctx.font = '800 23px Nunito, -apple-system, sans-serif';
    ctx.fillStyle = '#ffe8a8';
    ctx.textBaseline = 'middle';
    ctx.fillText(isHero ? `★ ${name}` : name, cx, 996 + ph / 2 + 1);
  }

  // Warm Keepsake Note Card at bottom
  ctx.fillStyle = 'rgba(22, 26, 56, 0.84)';
  ctx.strokeStyle = 'rgba(255, 215, 122, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(108, 1074, W - 216, 152, 24);
  ctx.fill();
  ctx.stroke();

  ctx.textBaseline = 'alphabetic';
  ctx.font = '800 27px Nunito, -apple-system, sans-serif';
  ctx.fillStyle = '#fff9ee';
  ctx.fillText('Пухнасті агенти доставили новорічний настрій,', W / 2, 1126);
  ctx.fillText('а справжній сюрприз чекав під ялинкою!', W / 2, 1164);

  ctx.font = '800 22px Nunito, -apple-system, sans-serif';
  ctx.fillStyle = '#ffd678';
  ctx.fillText(
    options.allSecretsCleared
      ? 'Усі 8 рівнів + Майорка Мурки + Ванна Курта пройдено!'
      : 'Пам’ятна листівка пригоди • Мурка та Курт • 2027',
    W / 2,
    1204,
  );

  // Double Golden Outer Ornamental Frame
  ctx.strokeStyle = 'rgba(245, 200, 106, 0.92)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(36, 36, W - 72, H - 72, 32);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 224, 150, 0.48)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(50, 50, W - 100, H - 100, 24);
  ctx.stroke();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode keepsake PNG'))),
      'image/png',
    );
  });

  const fileName = 'nichna-misiya-2027-lystivka.png';
  const file = new File([blob], fileName, { type: 'image/png' });

  // Prefer native iOS Share Sheet ("Save Image" / AirDrop / Telegram / iMessage)
  if (
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files: [file] })
  ) {
    try {
      await navigator.share({
        files: [file],
        title: 'З Новим 2027 роком! — Нічна місія: Операція Подарунок',
      });
      return 'shared';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to direct download if share failed for another reason
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'downloaded';
}
