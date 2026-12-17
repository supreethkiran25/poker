import type { PlayerPublicState } from '@poker/shared';

const faces = [
  ['#684b42', '#d4a478', '#835444', '#312421', '#3a5655'],
  ['#435c61', '#95684d', '#624536', '#201e23', '#9e573d'],
  ['#66586f', '#e2b495', '#946356', '#4b2d30', '#48455f'],
  ['#777050', '#bc8468', '#7b4e3c', '#211e25', '#4d505d'],
  ['#43635a', '#79563f', '#49352d', '#302b2a', '#797265'],
  ['#61474a', '#e3c3a2', '#9b705c', '#b2a89c', '#4e6076'],
] as const;

const hairstyles = [
  'M19 36 Q15 9 38 8 Q66 6 64 31 L58 36 53 21 Q39 29 25 24 L23 35Z',
  'M18 34 Q13 14 27 11 Q29 5 36 10 Q43 3 49 9 Q67 8 65 33 L60 37 57 25 Q42 30 26 23 L23 36Z',
  'M17 53 L17 29 Q15 10 38 8 Q66 7 66 32 L67 56 57 58 57 29 Q38 27 32 17 Q28 30 23 36 L26 57Z',
  'M20 33 Q15 13 35 8 Q49 6 61 17 L64 33 58 32 53 22 Q39 26 27 23 L25 36Z',
  'M17 34 Q15 14 26 11 Q45 1 62 15 L67 34 60 37 55 21 Q37 27 26 22 L23 36Z',
  'M18 37 L19 23 Q24 9 39 10 Q62 9 64 30 L61 37 57 29 Q48 16 29 22 L24 37Z',
];

export function SeatPortrait({ player, talking }: { player: PlayerPublicState; talking: boolean }) {
  const avatar = Number(player.avatar.match(/^avatar-([1-6])$/)?.[1] ?? 1);
  const identity = player.isBot ? player.name : player.id;
  const hash = Array.from(identity).reduce((value, character) => (value * 31 + character.charCodeAt(0)) >>> 0, 0);
  const variant = (hash + avatar - 1) % faces.length;
  const [background, skin, shadow, hair, jacket] = faces[variant];
  return <svg className="v2-portrait" data-speaking={talking} viewBox="0 0 84 84" aria-hidden="true">
    <path fill={background} d="M0 0h84v84H0z" />
    <path fill="#fff2cc" opacity=".13" d="M2 1h64L17 84H0z" />
    <path fill={jacket} d="M4 84q4-17 27-23h22q25 7 28 23z" />
    <path fill={shadow} d="M31 52h22v15L42 75 31 66z" />
    <path fill={skin} d="M22 31q-7-5-7 4t9 12q3 13 13 18h10q12-6 15-20 8-3 7-11t-7-4Q57 14 42 14T22 31z" />
    <path fill={shadow} opacity=".6" d="M56 21q5 23-9 43 12-4 15-19l2-13zM42 34l-5 13 6 2 3-2-5-1z" />
    <path fill={hair} d={hairstyles[variant]} />
    <path fill="none" stroke={hair} strokeWidth="2" strokeLinecap="round" d="m27 34 8-1m12 0 8 1m-25 5 3 0m16 0 3 0" />
    <path fill="none" stroke="#512d30" strokeWidth="1.4" strokeLinecap="round" d="M37 54q5 2 10-1" />
    {variant === 3 && <path fill="none" stroke="#302629" strokeWidth="1.7" d="M24 36h15v9H25zm21 0h15l-1 9H45zM39 39h6" />}
    {variant === 4 && <path fill={hair} opacity=".8" d="M26 48q5 15 16 17 12-2 17-17l-7 6-5 3-10 1z" />}
    <path fill="#e9d6b0" opacity=".7" d="m31 63 11 12-8 5-8-15zm22 0L42 75l8 5 8-15z" />
    <path fill="#0b1b18" opacity=".3" d="M42 74h4l3 10h-8z" />
  </svg>;
}
