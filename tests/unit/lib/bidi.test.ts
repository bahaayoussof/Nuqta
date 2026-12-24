// Captions mix a Latin occasion title with an Arabic date: each part is isolated and the line
// takes the UI's direction, so "Occasion 2 • 20 ديسمبر 2026" never draws as "20 2026 ديسمبر".
import { isolate, joinIsolated, stripBidi, textDirection } from '@/lib/bidi';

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

describe('textDirection: the first letter of what the user wrote decides', () => {
  test.each([
    ['زميل من الشغل', 'rtl'],
    ['Met at work', 'ltr'],
    ['  - 2015: فرح أحمد, then more', 'rtl'],
    ['+20 10 (WhatsApp) بعد الضهر', 'ltr'],
    ['🎉 مبروك', 'rtl'],
    ['«Élodie» جارة', 'ltr'],
    ['ﻣﻨﻰ', 'rtl'], // presentation forms, as some files have them
  ] as const)('%s', (text, direction) => {
    expect(textDirection(text, 'rtl')).toBe(direction);
    expect(textDirection(text, 'ltr')).toBe(direction);
  });

  test.each(['', '2015 - 500', '١٢٣، ؟', '👍'])(
    '"%s" has no letter: the app’s direction',
    (text) => {
      expect(textDirection(text, 'rtl')).toBe('rtl');
      expect(textDirection(text, 'ltr')).toBe('ltr');
    },
  );
});
