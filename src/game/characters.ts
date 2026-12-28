import type { CharacterId, CharacterProfile } from './types';

export const CHARACTERS: Record<CharacterId, CharacterProfile> = {
  murka: {
    id: 'murka',
    name: 'Мурка',
    description:
      'Трохи незграбна любителька погризти ялинку, зате з розкішним пухнастим хвостом',
    perkBadge: '🎄 Гризе хвою • Довге ширяння',
    sparkleColor: '#ffb6c1',
    accentColor: '#ff9d6c',
  },
  kurt: {
    id: 'kurt',
    name: 'Курт',
    description:
      'Скидає Лего з полиць, тікає на холодильник від дзвінка й воює з лійкою у ванні',
    perkBadge: '🧱 Скидає Лего • 🚿 Секрет у ванні',
    sparkleColor: '#ffd470',
    accentColor: '#ffab40',
  },
};

export const CHARACTER_LIST: CharacterProfile[] = [CHARACTERS.murka, CHARACTERS.kurt];
