import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { bowlAt, LOOP_MS } from '@/components/ui/NuqtaLoader';

import appConfig from '../../../app.config';

/** The launch screen's animated mark (Zaki, Dec 29: a rounded square, the bowl draws). */

const DRAWABLE = './assets/splash/splash-logo.xml';
const xml = readFileSync(join(__dirname, '../../..', DRAWABLE), 'utf8');

const splash = () => {
  const { plugins } = appConfig({ config: {} } as Parameters<typeof appConfig>[0]);
  const entry = plugins!.find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen');
  return (entry as [string, Record<string, unknown>])[1];
};

test('the launch screen is the animated drawable, with no bitmap beside it', () => {
  expect(splash().android).toEqual({ drawable: { icon: DRAWABLE } });
  // With `image` the plugin draws `splashscreen_logo` as a bitmap, which an XML file is not.
  expect(splash()).not.toHaveProperty('image');
});

test('it draws the same line as the loader, for the same time', () => {
  const [fromX, fromY] = bowlAt(0.5)!
    .match(/-?\d+(\.\d+)?/g)!
    .map(Number);
  expect(xml).toContain(`M ${fromX} ${fromY} A 215 215 0 1 1 335.9 346.7`);
  expect(xml).toContain(`android:duration="${LOOP_MS}"`);
  expect(xml).toContain('android:repeatCount="infinite"');
});

test('no value jumps: Android blends between frame samples, and a jump flashes a stray dot', () => {
  const holders = xml.match(/<propertyValuesHolder[\s\S]*?<\/propertyValuesHolder>/g)!;
  expect(holders).toHaveLength(4);
  for (const holder of holders) {
    const frames = [...holder.matchAll(/fraction="([\d.]+)" android:value="([\d.]+)"/g)].map(
      (m) => [Number(m[1]), Number(m[2])],
    );
    frames.slice(1).forEach(([at, value], i) => {
      if (value !== frames[i][1]) expect(at - frames[i][0]).toBeGreaterThan(0.05);
    });
  }
});

test('the square’s corners stay inside the circle Android shows (192 of 288)', () => {
  const [left, right, radius] = [69, 219, 33];
  expect(xml).toContain(`M ${left + radius} ${left} H ${right - radius}`);
  const centre = 144;
  const corner = Math.SQRT2 * (right - radius - centre) + radius;
  expect(corner).toBeLessThan(192 / 2);
});
