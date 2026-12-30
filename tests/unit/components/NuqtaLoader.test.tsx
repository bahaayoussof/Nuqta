import { arcAt, arcPath, dotRadius, FRAMES } from '@/components/ui/NuqtaLoader';

/** Zaki, Dec 30: an arc that stretches and gathers as it turns round the dot. */

const length = (t: number) => {
  const { tail, head } = arcAt(t);
  return head - tail;
};

test('starts short, is longest half way, and gathers again', () => {
  expect(length(0)).toBeCloseTo(26);
  expect(length(0.5)).toBeGreaterThan(250);
  expect(length(0.999)).toBeCloseTo(26, 0);
});

test('one loop is one full turn, so the end meets the start', () => {
  expect(arcAt(1).tail - arcAt(0).tail).toBeCloseTo(360);
  expect(arcAt(1).head - arcAt(0).head).toBeCloseTo(360);
});

test('it only ever moves forward', () => {
  for (let i = 1; i <= FRAMES; i++) {
    const before = arcAt((i - 1) / FRAMES);
    const now = arcAt(i / FRAMES);
    expect(now.tail).toBeGreaterThan(before.tail);
    expect(now.head).toBeGreaterThan(before.head);
    expect(now.head - now.tail).toBeLessThan(360);
  }
});

test('the dot swells as the arc gets short', () => {
  expect(dotRadius(0, 26)).toBeGreaterThan(dotRadius(0, 278));
});

test('every frame is a closed outline with no broken number', () => {
  for (let i = 0; i < FRAMES; i++) {
    const { tail, head } = arcAt(i / FRAMES);
    const d = arcPath(tail, head);
    expect(d.startsWith('M ')).toBe(true);
    expect(d.endsWith('Z')).toBe(true);
    expect(d).not.toMatch(/NaN|undefined/);
  }
});
