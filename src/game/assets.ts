export type AssetKey =
  | 'murka-portrait'
  | 'murka-run-1'
  | 'murka-run-2'
  | 'murka-run-3'
  | 'murka-jump'
  | 'murka-happy'
  | 'murka-innocent'
  | 'kurt-portrait'
  | 'kurt-run-1'
  | 'kurt-run-2'
  | 'kurt-run-3'
  | 'kurt-jump'
  | 'kurt-happy'
  | 'kurt-innocent'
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
  'kurt-portrait': './assets/kurt-portrait.png',
  'kurt-run-1': './assets/kurt-run-1.png',
  'kurt-run-2': './assets/kurt-run-2.png',
  'kurt-run-3': './assets/kurt-run-3.png',
  'kurt-jump': './assets/kurt-jump.png',
  'kurt-happy': './assets/kurt-happy.png',
  'kurt-innocent': './assets/kurt-innocent.png',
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

const loadedBank: AssetBank = {};
let preloadPromise: Promise<AssetBank> | null = null;

export function getLoadedAssets(): AssetBank {
  return loadedBank;
}

export function preloadAllAssets(): Promise<AssetBank> {
  if (preloadPromise) return preloadPromise;

  const entries = Object.entries(ASSET_PATHS) as [AssetKey, string][];
  preloadPromise = Promise.all(
    entries.map(
      ([key, src]) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.decoding = 'async';
          img.onload = () => {
            loadedBank[key] = img;
            resolve();
          };
          img.onerror = () => {
            resolve();
          };
          img.src = src;
        }),
    ),
  ).then(() => loadedBank);

  return preloadPromise;
}
