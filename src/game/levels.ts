import type { LevelDefinition, LevelId } from './types';

export const TOTAL_LEVELS = 8;
export const KURT_SECRET_LEVEL_ID: LevelId = 9;
export const MURKA_SECRET_LEVEL_ID: LevelId = 10;

export function isSecretLevel(levelId: LevelId): boolean {
  return levelId === KURT_SECRET_LEVEL_ID || levelId === MURKA_SECRET_LEVEL_ID;
}

export function getCharacterSecretLevel(character: 'murka' | 'kurt'): LevelId {
  return character === 'murka' ? MURKA_SECRET_LEVEL_ID : KURT_SECRET_LEVEL_ID;
}

export const LEVELS: Record<LevelId, LevelDefinition> = {
  1: {
    id: 1,
    mode: 'runner',
    biome: 'apartment',
    title: 'Нічна Квартира: Тиха Розвідка',
    shortLabel: 'Рівень 1/8',
    chipLabel: '1•Квартира',
    targetItems: 36,
    progressUnitIcon: '🎄',
    runSpeed: 232,
    introTip:
      'Маршрут крізь кухню, коридор і вітальню. Збирай рибки й мандаринки, утримуй палець у стрибку для плавного ширяння та оминай скляні ялинкові кульки!',
    startHint: 'Тап — стрибок (можна двічі), утримання — ширяння! Кульки не їстівні 🔴',
    questTarget: 0,
    questIcon: '',
    hasPlatforms: true,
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
    shortLabel: 'Рівень 2/8',
    chipLabel: '2•Дахи 🏮',
    targetItems: 40,
    progressUnitIcon: '🎄',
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
    shortLabel: 'Рівень 3/8',
    chipLabel: '3•Вулиця',
    targetItems: 42,
    progressUnitIcon: '🎄',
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
    shortLabel: 'Рівень 4/8',
    chipLabel: '4•Сніг ❄️',
    targetItems: 26,
    progressUnitIcon: '❄️',
    runSpeed: 310,
    introTip:
      'Води пальцем вліво-вправо по екрану: лови мандаринки, рибки та чарівні сніжинки (+2 ✨ і сповільнення), але ухиляйся від скляних ялинкових кульок!',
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
    mode: 'doodle',
    biome: 'giant-tree-climb',
    title: 'Підкорення ялинки',
    shortLabel: 'Рівень 5/8',
    chipLabel: '5•Ялинка 🎄',
    targetItems: 100,
    progressUnitIcon: '% 🌟',
    runSpeed: 360,
    introTip:
      'Вертикальний стрибунець (Doodle Jump)! Котик сам стрибає вгору по гілках ялинки та поличках — води пальцем вліво-вправо (або тапай зліва/справа), збирай смаколики й дістанься зірки на верхівці!',
    startHint: 'Веди пальцем або тапай вліво-вправо ↔️ Стрибай до верхівки ялинки! 🌟',
    questTarget: 0,
    questIcon: '',
    hasPlatforms: true,
    hasPillows: true,
    hasSnowflakes: true,
    hasStarMagnet: false,
    hasSantaVacuum: false,
    hasIceAndSnow: false,
    hasFireworks: true,
  },
  6: {
    id: 6,
    mode: 'stealth',
    biome: 'stealth-bedroom',
    title: 'Тихий тигидик',
    shortLabel: 'Рівень 6/8',
    chipLabel: '6•Стелс 👀',
    targetItems: 100,
    progressUnitIcon: '% 🐾',
    runSpeed: 195,
    introTip:
      'Котячий стелс! Тримай палець на екрані, щоб крастися до ялинки й збирати смаколики, поки господиня спить. Щойно вона почне прокидатися (?! → 👀) — миттєво відпускай палець, щоб сісти з максимально невинною мордочкою!',
    startHint: 'ТРИМАЙ палець — крастися 🐾 ВІДПУСТИ — невинна мордочка 😇',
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
  7: {
    id: 7,
    mode: 'shell',
    biome: 'tree-gifts-rug',
    title: 'Де сховався подарунок?',
    shortLabel: 'Рівень 7/8',
    chipLabel: '7•Коробки',
    targetItems: 3,
    progressUnitIcon: '📦',
    runSpeed: 0,
    introTip:
      'Котячі наперстки! Другий пухнастий агент застрибує разом із подарунком в одну зі святкових коробок, і вони перемішуються. Уважно стеж та вгадай коробку в 3 раундах із прискоренням!',
    startHint: 'Стеж, у яку коробку застрибнув котик, і тапни по ній! 📦🐾',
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
  8: {
    id: 8,
    mode: 'runner',
    biome: 'fireplace-hall',
    title: 'Камінна Зала: Шлях до Ялинки',
    shortLabel: 'Рівень 8/8',
    chipLabel: '8•Фінал 🔔',
    targetItems: 45,
    progressUnitIcon: '🔔',
    runSpeed: 262,
    introTip:
      'Фінальний забіг у теплій камінній залі до Головної Ялинки! Збери святкові ласощі, дзенькни лапкою у стрибку по 3 Золотих Дзвіночках (🔔 3/3), а на фініші тапни на ялинку, щоб котик застрибнув за подарунком!',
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
  9: {
    id: 9,
    mode: 'kurt-bath',
    biome: 'kurt-bathroom',
    title: 'Таємна операція Курта: Підступна Лійка',
    shortLabel: 'Таємний раунд 🚿',
    chipLabel: '🚿 Секрет Курта',
    targetItems: 12,
    progressUnitIcon: '🚿',
    runSpeed: 0,
    introTip:
      'Ексклюзивний раунд Курта! Він сидить на бортику ванни й пильнує піну: щойно лійка від душу виринає з-під води і з неї починає литися вода — швидко тапай по ній лапою, але не чіпай жовтих качечок 🦆!',
    startHint: 'Бий лапою по лійці, коли ллється вода 🚿 Жовтих качечок не чіпай 🦆',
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
  10: {
    id: 10,
    mode: 'murka-mallorca',
    biome: 'mallorca-balcony',
    title: 'Літо на Майорці: Оборона Сніданку',
    shortLabel: 'Таємний раунд 🏝️',
    chipLabel: '🏝️ Майорка',
    targetItems: 14,
    progressUnitIcon: '🐦',
    runSpeed: 0,
    introTip:
      'Літній спогад Мурки на Майорці! На просторому балконі ресторану готелю нахабні чайки пікірують з моря просто до столика з їжею. Відганяй їх у польоті, а у фіналі зустрінь коронованого Мега-Боса всіх чайок 👑🐦!',
    startHint: 'Тапай по чайках у повітрі, щоб Мурка не дала їм долетіти до тарілки! 🏝️🐾',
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
};

export const LEVEL_LIST: LevelDefinition[] = [
  LEVELS[1],
  LEVELS[2],
  LEVELS[3],
  LEVELS[4],
  LEVELS[5],
  LEVELS[6],
  LEVELS[7],
  LEVELS[8],
];

export function getLevelZoneName(levelId: LevelId, collected: number): string {
  if (levelId === 1) {
    if (collected < 12) return 'Рівень 1/8 • Нічна кухня';
    if (collected < 24) return 'Рівень 1/8 • Тихий коридор';
    return 'Рівень 1/8 • Святкова вітальня';
  }
  const lvl = LEVELS[levelId];
  if (levelId === 2) return `${lvl.shortLabel} • Зимові дахи`;
  if (levelId === 3) return `${lvl.shortLabel} • Святкова вулиця`;
  if (levelId === 4) return `${lvl.shortLabel} • Снігопад смаколиків`;
  if (levelId === 5) return `${lvl.shortLabel} • Підкорення ялинки`;
  if (levelId === 6) return `${lvl.shortLabel} • Тихий тигидик`;
  if (levelId === 7) return `${lvl.shortLabel} • Де подарунок?`;
  if (levelId === 9) return 'Таємний раунд • Ванна Курта 🚿';
  if (levelId === 10) return 'Таємний раунд • Майорка 🏝️';
  return `${lvl.shortLabel} • Шлях до Ялинки`;
}
