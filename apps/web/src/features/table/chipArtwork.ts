const denominations = [
  [25000, '25k'], [5000, '5k'], [1000, '1k'], [500, '500'],
  [100, '100'], [25, '25'], [5, '5'], [1, '1'],
] as const;

type ChipSprite = { src: string; x: number; y: number };

export function chipLayout(amount: number, multipleStacks = false) {
  let remaining = Math.floor(amount);
  const stacks: string[][] = [[]];
  const limit = multipleStacks ? 10 : 4;
  for (const [value, asset] of denominations) {
    const count = Math.min(limit - stacks.flat().length, Math.floor(remaining / value));
    for (let i = 0; i < count; i++) {
      if (stacks.at(-1)!.length === (multipleStacks ? 5 : 4)) stacks.push([]);
      stacks.at(-1)!.push(asset);
    }
    remaining -= count * value;
    if (stacks.flat().length === limit) break;
  }
  return stacks.flatMap((stack, col) => stack.map((asset, layer): ChipSprite => ({
    src: `/game-assets/chips/${asset}.webp`,
    x: (col - (stacks.length - 1) / 2) * .76,
    y: col * .12 - layer * .09,
  })));
}

export const chipSpriteSources = denominations.map(([, asset]) => `/game-assets/chips/${asset}.webp`);
