import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { bowlAt } from '@/components/ui/NuqtaLoader';

import appConfig from '../../../app.config';

/**
 * The launch screen's mark (Zaki, Dec 30, 180-splash-orbit.gif): a rounded square; the bowl
 * draws, the dot drops to its middle, and the bowl turns round it until the app opens.
 */

const read = (file: string) => readFileSync(join(__dirname, '../../..', file), 'utf8');
const still = read('assets/splash/splash-logo.xml');
const moving = read('assets/splash/splash-logo-animated.xml');

const plugins = () =>
  appConfig({ config: {} } as Parameters<typeof appConfig>[0]).plugins as unknown[];

/** Every animator, as `target.property`. */
const animators = Object.fromEntries(
  [...moving.matchAll(/<target android:name="(\w+)">[\s\S]*?<\/target>/g)].flatMap(
    ([target, name]) =>
      [...target.matchAll(/<objectAnimator[\s\S]*?(\/>|<\/objectAnimator>)/g)].map(([xml]) => {
        const attr = (key: string) => new RegExp(`android:${key}="([^"]*)"`).exec(xml)?.[1];
        return [
          `${name}.${attr('propertyName')}`,
          {
            to: Number(attr('valueTo')),
            start: Number(attr('startOffset')),
            duration: Number(attr('duration')),
            forever: attr('repeatCount') === 'infinite',
          },
        ];
      }),
  ),
);

// The bowl's line, from the app's loader, and the centre of the circle it lies on.
const [fromX, fromY] = bowlAt(0.5)!
  .match(/-?\d+(\.\d+)?/g)!
  .map(Number);
const BOWL = `M ${fromX} ${fromY} A 215 215 0 1 1 335.9 346.7`;
const CENTRE = { x: 512, y: 470 };
const DOT_Y = 330;
const MIDDLE = 512;

test('the still drawable for old Android, and the motion put beside it, with no bitmap', () => {
  const splash = plugins().find((p) => Array.isArray(p) && p[0] === 'expo-splash-screen') as [
    string,
    Record<string, unknown>,
  ];
  expect(splash[1].android).toEqual({ drawable: { icon: './assets/splash/splash-logo.xml' } });
  // With `image` the plugin draws `splashscreen_logo` as a bitmap, which an XML file is not.
  expect(splash[1]).not.toHaveProperty('image');
  expect(plugins()).toContain('./plugins/withSplashAnimation');
  expect(still).not.toContain('animated-vector');
});

test('both draw the loader’s line, and nothing shows before it starts to move', () => {
  expect(still).toContain(BOWL);
  expect(moving).toContain(BOWL);
  expect(moving).toContain('android:strokeAlpha="0"');
  expect(moving).toContain('android:fillAlpha="0"');
});

test('the dot and the bowl’s centre both settle in the middle of the square', () => {
  expect(Math.hypot(fromX - CENTRE.x, fromY - CENTRE.y)).toBeCloseTo(215, 0);
  expect(CENTRE.y + animators['bowlDrop.translateY'].to).toBe(MIDDLE);
  expect(DOT_Y + animators['dotDrop.translateY'].to).toBe(MIDDLE);
  expect(moving).toContain(`android:pivotY="${CENTRE.y}"`);
});

test('the turn eases into its own speed and never stops', () => {
  const lead = animators['lead.rotation'];
  const spin = animators['spin.rotation'];
  expect(spin.forever).toBe(true);
  expect(spin.to).toBe(360);
  expect(spin.start).toBe(lead.start + lead.duration);
  // A quadratic ease ends at twice its mean speed; that has to be the turn's speed.
  expect((2 * lead.to) / lead.duration).toBeCloseTo(spin.to / spin.duration, 6);
  // The intro is over in about a second (Zaki: never hold the app for it).
  const drop = animators['dotDrop.translateY'];
  expect(drop.start + drop.duration).toBeLessThanOrEqual(1100);
});

test('the square’s corners stay inside the circle Android shows (192 of 288)', () => {
  const [left, right, radius] = [69, 219, 33];
  for (const xml of [still, moving]) expect(xml).toContain(`M ${left + radius} ${left} H`);
  const centre = 144;
  const corner = Math.SQRT2 * (right - radius - centre) + radius;
  expect(corner).toBeLessThan(192 / 2);
});
