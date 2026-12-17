export type ArenaPoint = readonly [number, number];

const top: ArenaPoint = [50, 13];
const topLeft: ArenaPoint = [24, 16];
const topRight: ArenaPoint = [76, 16];
const upperLeft: ArenaPoint = [14, 28];
const upperRight: ArenaPoint = [86, 28];
const middleLeft: ArenaPoint = [11, 48];
const middleRight: ArenaPoint = [89, 48];
const lowerLeft: ArenaPoint = [14, 65];
const lowerRight: ArenaPoint = [86, 65];
const bottomLeft: ArenaPoint = [18, 73];
const bottomRight: ArenaPoint = [82, 73];

const portraitSeats: ArenaPoint[][] = [
  [],
  [top],
  [topLeft, topRight],
  [middleLeft, top, middleRight],
  [lowerLeft, upperLeft, upperRight, lowerRight],
  [lowerLeft, upperLeft, top, upperRight, lowerRight],
  [lowerLeft, middleLeft, upperLeft, upperRight, middleRight, lowerRight],
  [bottomLeft, middleLeft, upperLeft, top, upperRight, middleRight, bottomRight],
  [bottomLeft, lowerLeft, upperLeft, topLeft, topRight, upperRight, lowerRight, bottomRight],
  [[16, 69], [11, 52], [11, 35], [16, 18], [50, 11], [84, 18], [89, 35], [89, 52], [84, 69]],
];

const desktopSeats: ArenaPoint[][] = [
  [],
  [top],
  [topLeft, topRight],
  [middleLeft, top, middleRight],
  [lowerLeft, topLeft, topRight, lowerRight],
  [lowerLeft, upperLeft, top, upperRight, lowerRight],
  [lowerLeft, middleLeft, upperLeft, upperRight, middleRight, lowerRight],
  [bottomLeft, middleLeft, upperLeft, top, upperRight, middleRight, bottomRight],
  [bottomLeft, lowerLeft, upperLeft, topLeft, topRight, upperRight, lowerRight, bottomRight],
  [[9, 70], [7, 45], [11, 20], [31, 10], [50, 8], [69, 10], [89, 20], [93, 45], [91, 70]],
];

export function opponentSeats(count: number, portrait: boolean): ArenaPoint[] {
  const table = portrait ? portraitSeats : desktopSeats;
  if (table[count]) return table[count];
  return Array.from({ length: count }, (_, index) => {
    const angle = count === 1 ? 0 : (index / (count - 1) - 0.5) * Math.min(2.7, 0.48 * count);
    return [50 + 41 * Math.sin(angle), 50 - 36 * Math.cos(angle)];
  });
}

export const localSeat: ArenaPoint = [50, 88];
export const dealerDeck: ArenaPoint = [41, 31];

export function chipPositions([x, y]: ArenaPoint, local: boolean, crowded = false) {
  if (local) {
    return {
      stack: [crowded ? 60 : 66, 79] as const,
      wager: [50, 68] as const,
    };
  }
  const dx = 50 - x;
  const dy = 50 - y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = dx / len;
  const ny = dy / len;

  // Player stack sits beside the character near their table edge
  const side = Math.sign(dx) || 1;
  const stack: ArenaPoint = [
    Math.max(14, Math.min(86, x + side * (Math.abs(dx) < 12 ? 10 : 8))),
    Math.max(18, Math.min(76, y + (y < 24 ? 10 : 4))),
  ];

  // Committed bet sits inward from the seat, entirely within the felt
  const wager: ArenaPoint = [
    Math.max(22, Math.min(78, x + nx * 16)),
    Math.max(27, Math.min(68, y + ny * 15)),
  ];

  return { stack, wager };
}
