const denominations = [
  [25000, '25k'], [5000, '5k'], [1000, '1k'], [500, '500'],
  [100, '100'], [25, '25'], [5, '5'], [1, '1'],
] as const;

type ChipSprite = { src: string; x: number; y: number };

export function chipLayout(amount: number, multipleStacks = false, spread = false) {
  let remaining = Math.floor(amount);
  const chips: string[] = [];
  const limit = multipleStacks ? 10 : 4;
  for (const [value, asset] of denominations) {
    const count = Math.min(limit - chips.length, Math.floor(remaining / value));
    chips.push(...Array<string>(count).fill(asset));
    remaining -= count * value;
    if (chips.length === limit) break;
  }
  if (multipleStacks && spread && chips.length === 1) {
    const denomination = denominations.findIndex(([, asset]) => asset === chips[0]);
    const next = denominations[denomination + 1];
    const smallest = denominations[denomination + 2];
    if (next) {
      const equivalent = denominations[denomination][0] / next[0];
      chips.splice(0, 1, ...Array<string>(equivalent).fill(next[1]));
      if (smallest) {
        const replacement = next[0] / smallest[0];
        chips.pop();
        chips.push(...Array<string>(replacement).fill(smallest[1]));
      }
    }
  } else if (multipleStacks && chips.length >= 2 && chips.every(asset => asset === chips[0])) {
    const denomination = denominations.findIndex(([, asset]) => asset === chips[0]);
    const smaller = denominations[denomination + 1];
    if (smaller) {
      const equivalent = denominations[denomination][0] / smaller[0];
      if (chips.length - 1 + equivalent <= limit) {
        chips.pop();
        chips.push(...Array<string>(equivalent).fill(smaller[1]));
      }
    }
  }
  const split = multipleStacks && chips.length >= 3 ? Math.ceil(chips.length / 2) : chips.length;
  const stacks = chips.length > split ? [chips.slice(0, split), chips.slice(split)] : [chips];
  return stacks.flatMap((stack, col) => stack.map((asset, layer): ChipSprite => ({
    src: `/game-assets/chips/${asset}.webp`,
    x: (col - (stacks.length - 1) / 2) * .76,
    y: col * .12 - layer * .09,
  })));
}

export const chipSpriteSources = denominations.map(([, asset]) => `/game-assets/chips/${asset}.webp`);
