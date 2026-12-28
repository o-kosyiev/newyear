export type AssetKey =
  | 'murka-portrait'
  | 'murka-run-1'
  | 'murka-run-2'
  | 'murka-run-3'
  | 'murka-jump'
  | 'murka-happy'
  | 'murka-innocent'
  | 'murka-sleep'
  | 'kurt-portrait'
  | 'kurt-run-1'
  | 'kurt-run-2'
  | 'kurt-run-3'
  | 'kurt-jump'
  | 'kurt-happy'
  | 'kurt-innocent'
  | 'kurt-sleep'
  | 'viktoriia-sleep'
  | 'viktoriia-stir'
  | 'viktoriia-look'
  | 'item-tangerine'
  | 'item-ornament'
  | 'item-treat'
  | 'item-snowflake'
  | 'item-star-magnet'
  | 'obstacle-slipper'
  | 'obstacle-vacuum'
  | 'obstacle-gifts'
  | 'obstacle-plant'
  | 'prop-pillow'
  | 'prop-lantern'
  | 'prop-bell'
  | 'prop-box-open'
  | 'prop-box-closed'
  | 'prop-tree'
  | 'prop-secret-gift';

export const ASSET_PATHS: Record<AssetKey, string> = {
  'murka-portrait': './assets/murka-portrait.png',
  'murka-run-1': './assets/murka-run-1.png',
  'murka-run-2': './assets/murka-run-2.png',
  'murka-run-3': './assets/murka-run-3.png',
  'murka-jump': './assets/murka-jump.png',
  'murka-happy': './assets/murka-happy.png',
  'murka-innocent': './assets/murka-innocent.png',
  'murka-sleep': './assets/murka-sleep.png',
  'kurt-portrait': './assets/kurt-portrait.png',
  'kurt-run-1': './assets/kurt-run-1.png',
  'kurt-run-2': './assets/kurt-run-2.png',
  'kurt-run-3': './assets/kurt-run-3.png',
  'kurt-jump': './assets/kurt-jump.png',
  'kurt-happy': './assets/kurt-happy.png',
  'kurt-innocent': './assets/kurt-innocent.png',
  'kurt-sleep': './assets/kurt-sleep.png',
  'viktoriia-sleep': './assets/viktoriia-sleep.png',
  'viktoriia-stir': './assets/viktoriia-stir.png',
  'viktoriia-look': './assets/viktoriia-look.png',
  'item-tangerine': './assets/item-tangerine.png',
  'item-ornament': './assets/item-ornament.png',
  'item-treat': './assets/item-treat.png',
  'item-snowflake': './assets/item-snowflake.png',
  'item-star-magnet': './assets/item-star-magnet.png',
  'obstacle-slipper': './assets/obstacle-slipper.png',
  'obstacle-vacuum': './assets/obstacle-vacuum.png',
  'obstacle-gifts': './assets/obstacle-gifts.png',
  'obstacle-plant': './assets/obstacle-plant.png',
  'prop-pillow': './assets/prop-pillow.png',
  'prop-lantern': './assets/prop-lantern.png',
  'prop-bell': './assets/prop-bell.png',
  'prop-box-open': './assets/prop-box-open.png',
  'prop-box-closed': './assets/prop-box-closed.png',
  'prop-tree': './assets/prop-tree.png',
  'prop-secret-gift': './assets/prop-secret-gift.png',
};

export type AssetBank = Partial<Record<AssetKey, HTMLImageElement>>;
export type AssetProgressListener = (percent: number) => void;

const loadedBank: AssetBank = {};
let preloadPromise: Promise<AssetBank> | null = null;
let loadedCount = 0;
let isFullyLoaded = false;
const listeners = new Set<AssetProgressListener>();

export function getLoadedAssets(): AssetBank {
  return loadedBank;
}

export function areAssetsReady(): boolean {
  return isFullyLoaded;
}

export function preloadAllAssets(onProgress?: AssetProgressListener): Promise<AssetBank> {
  const entries = Object.entries(ASSET_PATHS) as [AssetKey, string][];
  const total = entries.length;

  if (isFullyLoaded) {
    onProgress?.(100);
    return Promise.resolve(loadedBank);
  }

  if (onProgress) {
    listeners.add(onProgress);
    onProgress(Math.round((loadedCount / Math.max(1, total)) * 100));
  }

  if (preloadPromise) return preloadPromise;

  const notify = () => {
    const pct = Math.min(100, Math.round((loadedCount / Math.max(1, total)) * 100));
    for (const fn of listeners) {
      fn(pct);
    }
  };

  preloadPromise = Promise.all(
    entries.map(
      ([key, src]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            loadedCount += 1;
            notify();
            resolve();
          };
          img.onload = () => {
            loadedBank[key] = img;
            finish();
          };
          img.onerror = () => {
            finish();
          };
          img.src = src;
        }),
    ),
  ).then(() => {
    isFullyLoaded = true;
    for (const fn of listeners) {
      fn(100);
    }
    listeners.clear();
    return loadedBank;
  });

  return preloadPromise;
}
