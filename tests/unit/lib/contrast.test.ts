// Audit Dec 24, #16: the amounts, warnings and grey text must be readable (WCAG 4.5:1) on a card
// and on the screen behind it, in both themes.
import { colorsDark, colorsLight } from '@/theme/palette';
import { homeHero } from '@/theme/tokens';

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const ROLES = ['textSecondary', 'textMuted', 'received', 'success', 'warning'] as const;

describe.each([
  ['light', colorsLight],
  ['dark', colorsDark],
] as const)('%s', (_name, colors) => {
  test.each(ROLES)('%s reads at 4.5:1 on a card and on the screen', (role) => {
    for (const behind of [colors.surface, colors.background, colors.sheetCard])
      expect(contrast(colors[role], behind)).toBeGreaterThanOrEqual(4.5);
  });
});

test('a warning reads on its own surface', () => {
  expect(contrast(colorsLight.warning, colorsLight.warningSurface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(colorsDark.warning, colorsDark.warningSurface)).toBeGreaterThanOrEqual(4.5);
});

test('the greeting reads on the screen', () => {
  expect(contrast(homeHero.light.greeting.lead, colorsLight.background)).toBeGreaterThanOrEqual(
    4.5,
  );
  expect(contrast(homeHero.dark.greeting.lead, colorsDark.background)).toBeGreaterThanOrEqual(4.5);
});

// Zaki's drawing, Dec 25: the import summary's labels are faded, but only as far as they still read.
test('the faded labels of the import summary read on their card', () => {
  const faded = (hex: string) =>
    `#${[1, 3, 5]
      .map((i) => {
        const [front, back] = [hex, colorsDark.surface].map((c) => parseInt(c.slice(i, i + 2), 16));
        return Math.round(front * 0.8 + back * 0.2)
          .toString(16)
          .padStart(2, '0');
      })
      .join('')}`;
  for (const color of [colorsDark.success, colorsDark.warning])
    expect(contrast(faded(color), colorsDark.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(colorsDark.error, colorsDark.surface)).toBeGreaterThanOrEqual(4.5);
  expect(contrast(colorsLight.error, colorsLight.surface)).toBeGreaterThanOrEqual(4.5);
});
