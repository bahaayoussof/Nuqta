// The number that ota-update.yml gives an update by itself before it publishes (Zaki, Dec 25): the
// last one for the same APKs plus one, written into the file that About reads.
import fs from 'fs';
import path from 'path';

import { OTA_NUMBER } from '@/features/updates/otaNumber';

const { FILE, PAGE, nextNumber, writeNumber } = jest.requireActual('../../../scripts/ota-number');

const ROOT = path.join(__dirname, '../../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
/** A message as `eas update:list --json` gives it (eas-cli 28.5.0, `formatUpdateMessage`). */
const listed = (message: string) => ({ message: `"${message}" (2 days ago by zokavic)` });
const next = (...messages: string[]) => nextNumber(() => messages.map(listed));

test('one more than the highest number so far, whatever the order', () => {
  expect(next()).toBe('0.0.1');
  expect(next('OTA 0.0.1: first')).toBe('0.0.2');
  expect(next('OTA 0.0.9: ninth', 'OTA 0.0.10: tenth', 'OTA 0.0.2: second')).toBe('0.0.11');
  expect(next('OTA 0.0.12: x', 'OTA 0.1.3: y')).toBe('0.1.4');
});

test('updates with no number are not counted', () => {
  expect(next('fix: a note about OTA 0.0.7: x', 'OTA 0.0.8 with no colon')).toBe('0.0.1');
  expect(nextNumber(() => [{ message: '(3 days ago by zokavic)' }, {}])).toBe('0.0.1');
});

test('every page of the list is read', () => {
  const pages = [Array.from({ length: PAGE }, () => listed('old')), [listed('OTA 0.0.4: x')]];
  const list = jest.fn((offset: number) => pages[offset / PAGE]);
  expect(nextNumber(list)).toBe('0.0.5');
  expect(list.mock.calls).toEqual([[0], [PAGE]]);
});

test('a list that could not be read never passes as empty', () => {
  expect(() => nextNumber(() => undefined)).toThrow('Could not read');
});

test('it writes the number into the file the app reads, and only the number', () => {
  const file = read(FILE);
  const line = (number: string) => `export const OTA_NUMBER = '${number}';`;
  expect(file).toContain(line(OTA_NUMBER));
  expect(writeNumber(file, '0.0.31')).toBe(file.replace(line(OTA_NUMBER), line('0.0.31')));
  expect(() => writeNumber('', '0.0.1')).toThrow('No OTA_NUMBER');
});

test('the workflow writes the number after the checks and before it publishes', () => {
  const steps = read('.github/workflows/ota-update.yml');
  const order = [
    'run: npm test -- --ci',
    'echo "RUNTIME=$RUNTIME" >> "$GITHUB_ENV"',
    'OTA_NUMBER=$(node scripts/ota-number.js "$RUNTIME")',
    '--message "OTA $OTA_NUMBER: $MESSAGE"',
  ].map((text) => steps.indexOf(text));
  expect(order).not.toContain(-1);
  expect(order).toEqual([...order].sort((a, b) => a - b));
});
