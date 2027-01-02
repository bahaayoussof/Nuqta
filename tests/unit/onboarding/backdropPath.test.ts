import { backdropPath, holePath, placeDialog } from '@/features/onboarding/CoachMark';

describe('backdropPath', () => {
  it('is the full screen when there is no target', () => {
    expect(backdropPath(400, 800, null, 20)).toBe('M0 0H400V800H0Z');
  });

  it('cuts the hole with the given radius', () => {
    const d = backdropPath(400, 800, { x: 10, y: 20, r: 110, b: 120 }, 20);
    expect(d.startsWith('M0 0H400V800H0ZM30 20H90A20 20 0 0 1 110 40')).toBe(true);
    expect(d.endsWith('V40A20 20 0 0 1 30 20Z')).toBe(true);
  });

  it('draws a true circle around a round target (56 FAB: radius 28 + 6 pad on a 68 box)', () => {
    expect(holePath({ x: 0, y: 0, r: 68, b: 68 }, 28 + 6)).toBe(
      'M34 0H34A34 34 0 0 1 68 34V34A34 34 0 0 1 34 68H34A34 34 0 0 1 0 34V34A34 34 0 0 1 34 0Z',
    );
  });

  it('clamps the radius to half a small hole', () => {
    expect(holePath({ x: 0, y: 0, r: 100, b: 10 }, 20)).toContain('A5 5');
  });
});

describe('placeDialog', () => {
  const screen = { top: 40, bottom: 760 };

  it('goes below the target with a 12 gap when it fits', () => {
    expect(placeDialog({ x: 0, y: 100, r: 400, b: 300 }, 150, screen)).toBe(312);
  });

  it('goes above with the same gap when below is too short', () => {
    expect(placeDialog({ x: 0, y: 500, r: 400, b: 700 }, 150, screen)).toBe(338);
  });

  it('goes to the edge of the roomier side when neither side fits', () => {
    expect(placeDialog({ x: 0, y: 150, r: 400, b: 550 }, 300, screen)).toBe(460);
    expect(placeDialog({ x: 0, y: 250, r: 400, b: 650 }, 300, screen)).toBe(40);
  });
});
