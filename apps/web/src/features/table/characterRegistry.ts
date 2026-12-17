export interface CharacterProfile {
  id: string;
  name: string;
  gender: 'male' | 'female';
  portrait: string;
  personality: 'passive' | 'balanced' | 'aggressive';
}

export const CHARACTER_REGISTRY: CharacterProfile[] = [
  // 12 Male Characters (char-01 .. char-12)
  { id: 'char-01', name: 'Marcus Reed', gender: 'male', portrait: '/game-assets/portraits/portrait-01.webp', personality: 'aggressive' },
  { id: 'char-02', name: 'Noah Fischer', gender: 'male', portrait: '/game-assets/portraits/portrait-02.webp', personality: 'balanced' },
  { id: 'char-03', name: 'Dmitri Volkov', gender: 'male', portrait: '/game-assets/portraits/portrait-03.webp', personality: 'aggressive' },
  { id: 'char-04', name: 'Rohan Mehta', gender: 'male', portrait: '/game-assets/portraits/portrait-04.webp', personality: 'aggressive' },
  { id: 'char-05', name: 'Adrian Mercer', gender: 'male', portrait: '/game-assets/portraits/portrait-05.webp', personality: 'balanced' },
  { id: 'char-06', name: 'Lucas Silva', gender: 'male', portrait: '/game-assets/portraits/portrait-06.webp', personality: 'passive' },
  { id: 'char-07', name: 'Arthur Collins', gender: 'male', portrait: '/game-assets/portraits/portrait-07.webp', personality: 'balanced' },
  { id: 'char-08', name: 'Mateo Gomez', gender: 'male', portrait: '/game-assets/portraits/portrait-08.webp', personality: 'aggressive' },
  { id: 'char-09', name: 'Gabriel Dubois', gender: 'male', portrait: '/game-assets/portraits/portrait-09.webp', personality: 'balanced' },
  { id: 'char-10', name: 'Alexander Scott', gender: 'male', portrait: '/game-assets/portraits/portrait-10.webp', personality: 'aggressive' },
  { id: 'char-11', name: 'Liam Miller', gender: 'male', portrait: '/game-assets/portraits/portrait-11.webp', personality: 'passive' },
  { id: 'char-12', name: 'Nathaniel Ross', gender: 'male', portrait: '/game-assets/portraits/portrait-12.webp', personality: 'balanced' },
  // 12 Female Characters (char-13 .. char-24)
  { id: 'char-13', name: 'Sophia Rivera', gender: 'female', portrait: '/game-assets/portraits/portrait-13.webp', personality: 'aggressive' },
  { id: 'char-14', name: 'Elena Rossi', gender: 'female', portrait: '/game-assets/portraits/portrait-14.webp', personality: 'balanced' },
  { id: 'char-15', name: 'Kavita Sharma', gender: 'female', portrait: '/game-assets/portraits/portrait-15.webp', personality: 'aggressive' },
  { id: 'char-16', name: 'Sarah Jenkins', gender: 'female', portrait: '/game-assets/portraits/portrait-16.webp', personality: 'passive' },
  { id: 'char-17', name: 'Jessica Zhang', gender: 'female', portrait: '/game-assets/portraits/portrait-17.webp', personality: 'balanced' },
  { id: 'char-18', name: 'Chloe Bennett', gender: 'female', portrait: '/game-assets/portraits/portrait-18.webp', personality: 'passive' },
  { id: 'char-19', name: 'Nadia Laurent', gender: 'female', portrait: '/game-assets/portraits/portrait-19.webp', personality: 'aggressive' },
  { id: 'char-20', name: 'Hannah Brooks', gender: '/game-assets/portraits/portrait-20.webp'.includes('20') ? 'female' : 'female', portrait: '/game-assets/portraits/portrait-20.webp', personality: 'balanced' },
  { id: 'char-21', name: 'Grace Taylor', gender: 'female', portrait: '/game-assets/portraits/portrait-21.webp', personality: 'balanced' },
  { id: 'char-22', name: 'Maya Kapoor', gender: 'female', portrait: '/game-assets/portraits/portrait-22.webp', personality: 'aggressive' },
  { id: 'char-23', name: 'Isabella Costa', gender: 'female', portrait: '/game-assets/portraits/portrait-23.webp', personality: 'passive' },
  { id: 'char-24', name: 'Olivia Chen', gender: 'female', portrait: '/game-assets/portraits/portrait-24.webp', personality: 'balanced' },
];

export function resolveCharacterForPlayer(
  playerId: string,
  playerName: string,
  avatarKey: string,
  usedIndices: Set<number>
): CharacterProfile {
  const explicit = avatarKey.match(/^char-(\d+)$/)?.[1];
  if (explicit) {
    const idx = (Number(explicit) - 1) % CHARACTER_REGISTRY.length;
    usedIndices.add(idx);
    return CHARACTER_REGISTRY[idx];
  }
  const byName = CHARACTER_REGISTRY.findIndex((c) => c.name.toLowerCase() === playerName.toLowerCase());
  if (byName !== -1) {
    usedIndices.add(byName);
    return CHARACTER_REGISTRY[byName];
  }
  const identity = `${playerId}:${playerName}`;
  const hash = Array.from(identity).reduce((acc, ch) => (acc * 31 + ch.charCodeAt(0)) >>> 0, 0);
  const idx = hash % CHARACTER_REGISTRY.length;
  for (let attempt = 0; attempt < CHARACTER_REGISTRY.length; attempt++) {
    const candidate = (idx + attempt) % CHARACTER_REGISTRY.length;
    if (!usedIndices.has(candidate)) {
      usedIndices.add(candidate);
      return CHARACTER_REGISTRY[candidate];
    }
  }
  return CHARACTER_REGISTRY[idx];
}
