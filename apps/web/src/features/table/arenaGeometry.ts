export type ArenaPoint = readonly [number, number];

const top: ArenaPoint = [50, 13];
const topLeft: ArenaPoint = [23, 16];
const topRight: ArenaPoint = [77, 16];
const upperLeft: ArenaPoint = [12, 31];
const upperRight: ArenaPoint = [88, 31];
const middleLeft: ArenaPoint = [10, 49];
const middleRight: ArenaPoint = [90, 49];
const lowerLeft: ArenaPoint = [13, 64];
const lowerRight: ArenaPoint = [87, 64];
const bottomLeft: ArenaPoint = [16, 74];
const bottomRight: ArenaPoint = [84, 74];

const portraitSeats: ArenaPoint[][] = [
  [],
  [top],
  [topLeft, topRight],
  [topLeft, top, topRight].map(([x, y]) => [50 + (x - 50) * 1.34, y]),
  [middleLeft, topLeft, topRight, middleRight],
  [middleLeft, [17, 16], top, [83, 16], middleRight],
  [lowerLeft, upperLeft, topLeft, topRight, upperRight, lowerRight],
  [lowerLeft, upperLeft, [17, 13], top, [83, 13], upperRight, lowerRight],
  [bottomLeft, middleLeft, upperLeft, topLeft, topRight, upperRight, middleRight, bottomRight],
  [bottomLeft, middleLeft, upperLeft, [16, 12], top, [84, 12], upperRight, middleRight, bottomRight],
];

export function opponentSeats(count: number, portrait: boolean): ArenaPoint[] {
  if (portrait) return portraitSeats[count] ?? [];
  return Array.from({ length: count }, (_, index) => {
    const angle = count === 1 ? 0 : (index / (count - 1) - .5) * Math.min(2.7, .48 * count);
    return [50 + 43 * Math.sin(angle), 51 - 37 * Math.cos(angle)];
  });
}

export const localSeat: ArenaPoint = [50, 89];
export const dealerDeck: ArenaPoint = [59, 31];

export function chipPositions([x, y]: ArenaPoint, local: boolean, crowded = false) {
  if (local) return { stack: [crowded ? 59 : 67, 78] as const, wager: [57, 70] as const };
  const side = Math.sign(50 - x);
  const stack = [x + side * (y < 23 ? 7 : 12), y + (y < 23 ? 13 : 5)] as const;
  const wager = [stack[0] + side * 6, stack[1] + (y < 23 ? 6 : -3)] as const;
  return { stack, wager };
}
