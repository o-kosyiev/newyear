import type { CharacterId, CharacterProfile } from './types';

export const CHARACTERS: Record<CharacterId, CharacterProfile> = {
  murka: {
    id: 'murka',
    name: 'Мурка',
    description:
      'Трохи незграбна любителька погризти ялинку з розкішним пухнастим хвостом-парашутом',
    perkBadge: '🎄 Гризе хвою • 🏝️ Секрет: Майорка',
    sparkleColor: '#ffb6c1',
    accentColor: '#ff9d6c',
  },
  kurt: {
    id: 'kurt',
    name: 'Курт',
    description:
      'Майстер паркуру: скидає Лего з полиць і тікає на холодильник, коли дзвонять у двері',
    perkBadge: '🧱 Скидає Лего • 🚿 Секрет: Ванна',
    sparkleColor: '#ffd470',
    accentColor: '#ffab40',
  },
};

export const CHARACTER_LIST: CharacterProfile[] = [CHARACTERS.murka, CHARACTERS.kurt];
