// Clockwise from the local player: up the left rail, across the top, down the right.
const leftLow = [1, 3] as const;
const leftHigh = [1, 2] as const;
const rightHigh = [12, 2] as const;
const rightLow = [12, 3] as const;
const topLeft = [1, 1] as const;
const topCenter = [5, 1] as const;
const topRight = [9, 1] as const;

const arrangements: ReadonlyArray<ReadonlyArray<readonly [number, number]>> = [
  [],
  [topCenter],
  [[3, 1], [7, 1]],
  [topLeft, topCenter, topRight],
  [leftHigh, [3, 1], [7, 1], rightHigh],
  [leftHigh, topLeft, topCenter, topRight, rightHigh],
  [leftLow, leftHigh, [3, 1], [7, 1], rightHigh, rightLow],
  [leftLow, leftHigh, topLeft, topCenter, topRight, rightHigh, rightLow],
  [leftLow, leftHigh, [1, 1], [4, 1], [7, 1], [10, 1], rightHigh, rightLow],
  [[1, 4], leftLow, leftHigh, topLeft, topCenter, topRight, rightHigh, rightLow, [12, 4]],
];

export function mobileSeatLayout(opponents: number) {
  return arrangements[opponents] ?? arrangements[9];
}
