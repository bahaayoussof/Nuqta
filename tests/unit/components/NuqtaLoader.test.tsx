import { bowlAt, FRAMES } from '@/components/ui/NuqtaLoader';

/** Zaki, Dec 29: the bowl draws from its right end, then empties from that same end. */

const ends = (d: string) => {
  const n = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  return { from: [n[0], n[1]], large: n[5], to: [n[7], n[8]] };
};

const RIGHT = [726.2, 451.3];
const LEFT = [335.9, 346.7];

test('empty at the start of the loop, whole half way through', () => {
  expect(bowlAt(0)).toBeNull();
  const whole = ends(bowlAt(0.5)!);
  expect(whole.from).toEqual(RIGHT);
  expect(whole.to[0]).toBeCloseTo(LEFT[0], 0);
  expect(whole.to[1]).toBeCloseTo(LEFT[1], 0);
  expect(whole.large).toBe(1);
});

test('draws with its right end fixed, then empties from that end', () => {
  expect(ends(bowlAt(0.25)!).from).toEqual(RIGHT);
  const emptying = ends(bowlAt(0.75)!);
  expect(emptying.from).not.toEqual(RIGHT);
  expect(emptying.to[0]).toBeCloseTo(LEFT[0], 0);
  expect(emptying.to[1]).toBeCloseTo(LEFT[1], 0);
});

test('every frame after the first has something to draw', () => {
  for (let i = 1; i < FRAMES; i++) expect(bowlAt(i / FRAMES)).not.toBeNull();
});
