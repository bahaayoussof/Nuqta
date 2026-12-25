// The check that ota-update.yml makes before it publishes (Zaki, Dec 25): a raised number that no
// earlier update for the same APKs had.
import fs from 'fs';
import path from 'path';

import { OTA_NUMBER, runningOtaNumber } from '@/features/updates/otaNumber';

const { FILE, PAGE, assertUnused, readNumber } = jest.requireActual('../../../scripts/ota-number');

const ROOT = path.join(__dirname, '../../..');
const source = (number: string) => `/** 0.0.9 */\nexport const OTA_NUMBER = '${number}';\n`;
/** A message as `eas update:list --json` gives it (eas-cli 28.5.0, `formatUpdateMessage`). */
const listed = (message: string) => ({ message: `"${message}" (2 days ago by zokavic)` });

test('the script reads the number the app shows', () => {
  expect(OTA_NUMBER).toMatch(/^\d+\.\d+\.\d+$/);
  const file = fs.readFileSync(path.join(ROOT, FILE), 'utf8');
  if (OTA_NUMBER === '0.0.0') expect(() => readNumber(file)).toThrow('still 0.0.0');
  else expect(readNumber(file)).toBe(OTA_NUMBER);
  // No update runs in the tests: this is the code inside the APK.
  expect(runningOtaNumber()).toBe('0.0.0');
});

test('0.0.0, or no number at all, stops the run', () => {
  expect(readNumber(source('0.0.1'))).toBe('0.0.1');
  expect(() => readNumber(source('0.0.0'))).toThrow('Raise it');
  expect(() => readNumber(source('1.2'))).toThrow('No OTA_NUMBER');
  expect(() => readNumber('')).toThrow('No OTA_NUMBER');
});

test('a number that an earlier update had stops it, on any page of the list', () => {
  const old = Array.from({ length: PAGE }, () => listed('fix: a note about OTA 0.0.1: x'));
  const pages = [old, [listed('OTA 0.0.1: first'), { message: '(3 days ago by zokavic)' }]];
  const list = jest.fn((offset: number) => pages[offset / PAGE]);
  expect(() => assertUnused('0.0.1', list)).toThrow('already has the number 0.0.1');
  expect(list.mock.calls).toEqual([[0], [PAGE]]);
  expect(() => assertUnused('0.0.2', list)).not.toThrow();
  expect(() => assertUnused('0.0.10', () => [listed('OTA 0.0.1: first')])).not.toThrow();
  expect(() => assertUnused('0.0.1', () => [listed('OTA 0.0.10: tenth')])).not.toThrow();
  expect(() => assertUnused('0.0.1', () => [])).not.toThrow();
});

test('a list that could not be read never passes as unused', () => {
  expect(() => assertUnused('0.0.1', () => undefined)).toThrow('Could not read');
});

test('the workflow checks before it publishes, and writes the number where the check looks', () => {
  const steps = fs.readFileSync(path.join(ROOT, '.github/workflows/ota-update.yml'), 'utf8');
  const early = steps.indexOf('run: node scripts/ota-number.js\n');
  const used = steps.indexOf('node scripts/ota-number.js "$RUNTIME"');
  const publish = steps.indexOf('--message "OTA $OTA_NUMBER: $MESSAGE"');
  expect(early).toBeGreaterThan(-1);
  expect(used).toBeGreaterThan(early);
  expect(publish).toBeGreaterThan(used);
});
