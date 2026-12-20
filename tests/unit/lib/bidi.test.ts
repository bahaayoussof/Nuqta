// Captions mix a Latin occasion title with an Arabic date: each part is isolated and the line
// takes the UI's direction, so "Occasion 2 • 20 ديسمبر 2026" never draws as "20 2026 ديسمبر".
import { isolate, joinIsolated, stripBidi } from '@/lib/bidi';

const FSI = '\u2068';
const PDI = '\u2069';
const RLM = '\u200f';
const LRM = '\u200e';

test('each part is isolated and the line starts with the UI direction mark', () => {
  expect(joinIsolated(['Occasion 2', '20 ديسمبر 2026'], 'rtl')).toBe(
    `${RLM}${FSI}Occasion 2${PDI} • ${FSI}20 ديسمبر 2026${PDI}`,
  );
  expect(joinIsolated(['فرح', '20 December 2026'], 'ltr')).toBe(
    `${LRM}${FSI}فرح${PDI} • ${FSI}20 December 2026${PDI}`,
  );
});

test('missing parts are dropped, and nothing at all gives an empty caption', () => {
  expect(joinIsolated([null, '20 ديسمبر 2026', undefined, ''], 'rtl')).toBe(
    `${RLM}${isolate('20 ديسمبر 2026')}`,
  );
  expect(joinIsolated([null, undefined], 'rtl')).toBe('');
});

test('stripBidi gives back the plain text', () => {
  expect(stripBidi(joinIsolated(['Occasion 2', '20 ديسمبر 2026'], 'rtl'))).toBe(
    'Occasion 2 • 20 ديسمبر 2026',
  );
});
