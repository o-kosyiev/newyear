import type { CharacterId, CharacterProfile } from './types';

export const CHARACTERS: Record<CharacterId, CharacterProfile> = {
  murka: {
    id: 'murka',
    name: 'Мурка',
    description: 'Швидка, але не дуже граційна мисливиця за гірляндами',
    sparkleColor: '#ffb6c1',
    accentColor: '#ff9d6c',
  },
  kurt: {
    id: 'kurt',
    name: 'Курт',
    description: 'Майстер паркуру, начальник холодильника та головний по мандаринках',
    sparkleColor: '#ffd470',
    accentColor: '#ffab40',
  },
};

export const CHARACTER_LIST: CharacterProfile[] = [CHARACTERS.murka, CHARACTERS.kurt];
