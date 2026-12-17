import { backdropPath, holePath, placeDialog } from '@/features/onboarding/CoachMark';

describe('backdropPath', () => {
  it('is the full screen when there is no target', () => {
    expect(backdropPath(400, 800, null)).toBe('M0 0H400V800H0Z');
  });

  it('cuts a hole with radius 20', () => {
    const d = backdropPath(400, 800, { x: 10, y: 20, r: 110, b: 120 });
    expect(d.startsWith('M0 0H400V800H0ZM30 20H90A20 20 0 0 1 110 40')).toBe(true);
    expect(d.endsWith('V40A20 20 0 0 1 30 20Z')).toBe(true);
  });

  it('clamps the radius to half a small hole', () => {
    expect(holePath({ x: 0, y: 0, r: 100, b: 10 })).toContain('A5 5');
  });
});

describe('placeDialog', () => {
  const screen = { top: 40, bottom: 760 };

  it('goes below the target with a 12 gap when it fits', () => {
    expect(placeDialog({ x: 0, y: 100, r: 400, b: 300 }, 150, screen)).toEqual({ top: 312 });
  });

  it('goes above with the same gap when below is too short', () => {
    expect(placeDialog({ x: 0, y: 500, r: 400, b: 700 }, 150, screen)).toEqual({ top: 338 });
  });

  it('gives up when neither side fits, so it never covers the target', () => {
    expect(placeDialog({ x: 0, y: 150, r: 400, b: 650 }, 150, screen)).toBeNull();
  });
});
