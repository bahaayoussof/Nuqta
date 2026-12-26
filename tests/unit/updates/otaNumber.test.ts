// The number that ota-update.yml gives an update by itself before it publishes (Zaki, Dec 26): the
// app's version and the update's place among that version's updates, 1.1.0.1. The count goes into
// the file that About reads.
import fs from 'fs';
import path from 'path';

import { OTA_COUNT } from '@/features/updates/otaNumber';

const { FILE, PAGE, appVersion, nextCount, writeCount } = jest.requireActual(
  '../../../scripts/ota-number',
);

const ROOT = path.join(__dirname, '../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
/** A message as `eas update:list --json` gives it (eas-cli 28.5.0, `formatUpdateMessage`). */
const listed = (message: string) => ({ message: `"${message}" (2 days ago by zokavic)` });
const next = (version: string, ...messages: string[]) =>
  nextCount(version, () => messages.map(listed));

test('one more than the highest count so far, whatever the order', () => {
  expect(next('1.1.0')).toBe(1);
  expect(next('1.1.0', 'OTA 1.1.0.1: first')).toBe(2);
  expect(next('1.1.0', 'OTA 1.1.0.9: x', 'OTA 1.1.0.10: y', 'OTA 1.1.0.2: z')).toBe(11);
});

test('a new version starts over, and a fix for an older one goes on from its own count', () => {
  const messages = ['OTA 1.1.0.4: x', 'OTA 1.1.0.5: y', 'OTA 1.1.10.8: z', 'OTA 11.1.0.9: w'];
  expect(next('1.2.0', ...messages)).toBe(1);
  expect(next('1.1.0', 'OTA 1.2.0.1: new', ...messages)).toBe(6);
});

test('updates with no number are not counted', () => {
  const messages = [
    'fix: a note about OTA 1.1.0.7: x',
    'OTA 1.1.0.8 with no colon',
    'OTA 1.1.0: x',
  ];
  expect(next('1.1.0', ...messages)).toBe(1);
  expect(nextCount('1.1.0', () => [{ message: '(3 days ago by zokavic)' }, {}])).toBe(1);
});

test('every page of the list is read', () => {
  const pages = [Array.from({ length: PAGE }, () => listed('old')), [listed('OTA 1.1.0.4: x')]];
  const list = jest.fn((offset: number) => pages[offset / PAGE]);
  expect(nextCount('1.1.0', list)).toBe(5);
  expect(list.mock.calls).toEqual([[0], [PAGE]]);
});

test('a list that could not be read never passes as empty', () => {
  expect(() => nextCount('1.1.0', () => undefined)).toThrow('Could not read');
});

test('the version is the one in app.json, three numbers or nothing', () => {
  expect(appVersion(read('app.json'))).toBe(JSON.parse(read('app.json')).expo.version);
  expect(() => appVersion('{"expo":{}}')).toThrow('No version');
  expect(() => appVersion('{"expo":{"version":"1.1"}}')).toThrow('No version');
});

test('it writes the count into the file the app reads, and only the count', () => {
  const file = read(FILE);
  const line = (count: number) => `export const OTA_COUNT: number = ${count};`;
  expect(OTA_COUNT).toBe(0);
  expect(file).toContain(line(0));
  expect(writeCount(file, 31)).toBe(file.replace(line(0), line(31)));
  expect(() => writeCount('', 1)).toThrow('No OTA_COUNT');
});

test('the workflow writes the count after the checks and before it publishes', () => {
  const steps = read('.github/workflows/ota-update.yml');
  const order = [
    'run: npm test -- --ci',
    'echo "RUNTIME=$RUNTIME" >> "$GITHUB_ENV"',
    'OTA_NUMBER=$(node scripts/ota-number.js)',
    '--message "OTA $OTA_NUMBER: $MESSAGE"',
  ].map((text) => steps.indexOf(text));
  expect(order).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
