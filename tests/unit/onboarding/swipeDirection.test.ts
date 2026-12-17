import { slideFrom, swipeStep } from '@/features/onboarding/CoachMark';

describe('swipeStep', () => {
  it('Arabic: a right swipe is next, a left swipe goes back', () => {
    expect(swipeStep(1, 'rtl')).toBe(1);
    expect(swipeStep(-1, 'rtl')).toBe(-1);
  });

  it('English: a left swipe is next, a right swipe goes back', () => {
    expect(swipeStep(-1, 'ltr')).toBe(1);
    expect(swipeStep(1, 'ltr')).toBe(-1);
  });
});

describe('slideFrom', () => {
  it('does not slide on the first step', () => {
    expect(slideFrom(0, 'rtl')).toBe(0);
    expect(slideFrom(0, 'ltr')).toBe(0);
  });

  it('Arabic: next comes in from the left, previous from the right', () => {
    expect(slideFrom(1, 'rtl')).toBeLessThan(0);
    expect(slideFrom(-1, 'rtl')).toBeGreaterThan(0);
  });

  it('English: next comes in from the right, previous from the left', () => {
    expect(slideFrom(1, 'ltr')).toBeGreaterThan(0);
    expect(slideFrom(-1, 'ltr')).toBeLessThan(0);
  });
});
