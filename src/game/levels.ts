import type { LevelDefinition, LevelId } from './types';

export const TOTAL_LEVELS = 5;

export const LEVELS: Record<LevelId, LevelDefinition> = {
  1: {
    id: 1,
    mode: 'runner',
    biome: 'apartment',
    title: 'Нічна Квартира: Тиха Розвідка',
    shortLabel: 'Рівень 1/5',
    chipLabel: '1 • Квартира',
    targetItems: 36,
    runSpeed: 232,
    introTip:
      'Маршрут крізь кухню, коридор і вітальню. Збирай рибки й мандаринки, утримуй палець у стрибку для плавного ширяння та оминай скляні ялинкові кульки!',
    startHint: 'Тап — стрибок (можна двічі), утримання — ширяння! Кульки не їстівні 🔴',
    questTarget: 0,
    questIcon: '',
    hasPlatforms: false,
    hasPillows: false,
    hasSnowflakes: false,
    hasStarMagnet: false,
    hasSantaVacuum: false,
    hasIceAndSnow: false,
    hasFireworks: false,
  },
  2: {
    id: 2,
    mode: 'runner',
    biome: 'rooftops',
    title: 'Зимові Дахи та Карнизи',
    shortLabel: 'Рівень 2/5',
    chipLabel: '2 • Дахи',
    targetItems: 40,
    runSpeed: 244,
    introTip:
      'Щоб подушка підкинула високо на засніжений дах — натисни стрибок прямо на ній! Додаткове завдання: запали лапкою 3 зимові ліхтарики (🏮 3/3).',
    startHint: 'Тапни СТРИБОК на червоній подушці для супер-стрибка! Запали 3 ліхтарики 🏮',
    questKind: 'lantern',
    questTarget: 3,
    questIcon: '🏮',
    questVerb: 'Ліхтарики',
    hasPlatforms: true,
    hasPillows: true,
    hasSnowflakes: true,
    hasStarMagnet: false,
    hasSantaVacuum: false,
    hasIceAndSnow: false,
    hasFireworks: false,
  },
  3: {
    id: 3,
    mode: 'runner',
    biome: 'snowy-street',
    title: 'Засніжена Вулиця та Ярмарок',
    shortLabel: 'Рівень 3/5',
    chipLabel: '3 • Вулиця',
    targetItems: 42,
    runSpeed: 254,
    introTip:
      'Вечірня вулиця з ярмарком! Блискуча крига прискорює ковзання для далеких стрибків, пухкі кучугури снігу гальмують лапки, а пилосос у шапочці Санти дає +2 ✨ зверху!',
    startHint: 'Розганяйся на кризі ❄️, перестрибуй кучугури та ялинкові кульки!',
    questTarget: 0,
    questIcon: '',
    hasPlatforms: true,
    hasPillows: false,
    hasSnowflakes: true,
    hasStarMagnet: true,
    hasSantaVacuum: true,
    hasIceAndSnow: true,
    hasFireworks: false,
  },
  4: {
    id: 4,
    mode: 'catcher',
    biome: 'winter-courtyard',
    title: 'Зимовий Дворик: Снігопад Смаколиків',
    shortLabel: 'Рівень 4/5',
    chipLabel: '4 • Снігопад',
    targetItems: 38,
    runSpeed: 310,
    introTip:
      'Новий режим! Води пальцем вліво-вправо по екрану: лови мандаринки, рибки та чарівні сніжинки (+2 ✨ і сповільнення), але ухиляйся від скляних ялинкових кульок!',
    startHint: 'Веди пальцем вліво-вправо ↔️ Лови смаколики й сніжинки, оминай кульки!',
    questTarget: 0,
    questIcon: '',
    hasPlatforms: false,
    hasPillows: false,
    hasSnowflakes: true,
    hasStarMagnet: true,
    hasSantaVacuum: false,
    hasIceAndSnow: false,
    hasFireworks: false,
  },
  5: {
    id: 5,
    mode: 'runner',
    biome: 'fireplace-hall',
    title: 'Камінна Зала: Шлях до Ялинки',
    shortLabel: 'Рівень 5/5',
    chipLabel: '5 • Камінна зала',
    targetItems: 45,
    runSpeed: 262,
    introTip:
      'Фінальний ривок у теплій камінній залі! Збери святкові ласощі та дзенькни лапкою у стрибку по 3 Золотих Дзвіночках (🔔 3/3), щоб засвітити Головну Ялинку 2027!',
    startHint: 'Фінал! Стрибай на подушках і дзенькни по 3 Золотих Дзвіночках 🔔',
    questKind: 'bell',
    questTarget: 3,
    questIcon: '🔔',
    questVerb: 'Дзвіночки',
    hasPlatforms: true,
    hasPillows: true,
    hasSnowflakes: true,
    hasStarMagnet: true,
    hasSantaVacuum: true,
    hasIceAndSnow: false,
    hasFireworks: true,
  },
};

export const LEVEL_LIST: LevelDefinition[] = [
  LEVELS[1],
  LEVELS[2],
  LEVELS[3],
  LEVELS[4],
  LEVELS[5],
];

export function getLevelZoneName(levelId: LevelId, collected: number): string {
  if (levelId === 1) {
    if (collected < 12) return 'Рівень 1/5 • Нічна кухня';
    if (collected < 24) return 'Рівень 1/5 • Тихий коридор';
    return 'Рівень 1/5 • Святкова вітальня';
  }
  const lvl = LEVELS[levelId];
  if (levelId === 2) return `${lvl.shortLabel} • Зимові дахи`;
  if (levelId === 3) return `${lvl.shortLabel} • Святкова вулиця`;
  if (levelId === 4) return `${lvl.shortLabel} • Снігопад смаколиків`;
  return `${lvl.shortLabel} • Камінна зала`;
}
