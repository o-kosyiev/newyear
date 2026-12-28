import type { CharacterId, CharacterProfile } from './types';

export const CHARACTERS: Record<CharacterId, CharacterProfile> = {
  murka: {
    id: 'murka',
    name: 'Мурка',
    description: 'Любить погризти ялинку й плавно ширяє на пухнастому хвості',
    perkBadge: '🎄 Пухнасте ширяння',
    sparkleColor: '#ffb6c1',
    accentColor: '#ff9d6c',
  },
  kurt: {
    id: 'kurt',
    name: 'Курт',
    description: 'Майстер паркуру, гроза Лего та начальник холодильника',
    perkBadge: '🧱 Вищий стрибок',
    sparkleColor: '#ffd470',
    accentColor: '#ffab40',
  },
};

export const CHARACTER_LIST: CharacterProfile[] = [CHARACTERS.murka, CHARACTERS.kurt];
