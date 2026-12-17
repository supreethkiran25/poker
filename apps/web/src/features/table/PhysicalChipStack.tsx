import { chipLayout } from './chipArtwork.js';

export function PhysicalChipStack({ amount, size = 'sm', multipleStacks = false, spread = false }: {
  amount: number;
  size?: 'sm' | 'md';
  multipleStacks?: boolean;
  spread?: boolean;
}) {
  if (amount <= 0) return null;
  const chips = chipLayout(amount, multipleStacks, spread);
  return (
    <span className={`v2-chips v2-chips-${size}`} data-wide={chips.some(chip => chip.x !== 0)} aria-hidden="true">
      {chips.map(({ src, x, y }, index) => (
        <img key={index} src={src} alt="" draggable={false}
          style={{ transform: `translate(${(x - .5) * 100}%, ${(y - .5) * 100}%)` }} />
      ))}
    </span>
  );
}
