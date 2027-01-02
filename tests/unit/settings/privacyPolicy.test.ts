// The bundled privacy policy (Dec 12): both languages have the same shape, and links parse.
import { PRIVACY_POLICY } from '@/features/settings/privacyPolicy';
import { policySpans } from '@/features/settings/privacyPolicyTypes';

const shape = (lang: 'ar' | 'en') => {
  const p = PRIVACY_POLICY[lang];
  const blocks = (bs: (typeof p)['intro']) =>
    bs.map((b) =>
      b.kind === 'list'
        ? `list${b.items.length}`
        : b.kind === 'table'
          ? `table${b.rows.length}`
          : 'p',
    );
  return [blocks(p.intro), ...p.sections.map((s) => blocks(s.blocks))];
};

test('Arabic and English have the same sections, blocks and list lengths', () => {
  expect(shape('ar')).toEqual(shape('en'));
  expect(PRIVACY_POLICY.ar.sections).toHaveLength(11);
});

// Spec 022 DC-003: the email carries both, and a photo's hidden details can't be seen in it.
test('the support part names the update id and excepts the details hidden in photos', () => {
  const ar = JSON.stringify(PRIVACY_POLICY.ar);
  expect(ar).toContain('وأول 8 خانات من معرّفه');
  expect(ar).toContain('ما عدا التفاصيل المخفية داخل ملفات الصور');
  const en = JSON.stringify(PRIVACY_POLICY.en);
  expect(en).toContain('the first 8 characters of its id');
  expect(en).toContain('Apart from the details hidden inside photo files');
});

test('every text is filled and its links are well formed', () => {
  for (const lang of ['ar', 'en'] as const) {
    const p = PRIVACY_POLICY[lang];
    const all = [p.title, p.effective];
    for (const b of [...p.intro, ...p.sections.flatMap((s) => [...s.blocks])]) {
      if (b.kind === 'p') all.push(b.text);
      else if (b.kind === 'list') all.push(...b.items);
      else all.push(...b.headers, ...b.rows.flat());
    }
    for (const text of all) {
      expect(text.trim()).not.toBe('');
      for (const span of policySpans(text)) {
        if (span.url) expect(span.url).toMatch(/^(https:\/\/|mailto:)/);
        else expect(span.text).not.toMatch(/\]\(/);
      }
    }
  }
});

test('policySpans splits [text](url) links out of a sentence', () => {
  expect(policySpans('See [Google](https://g.co/x) now.')).toEqual([
    { text: 'See ' },
    { text: 'Google', url: 'https://g.co/x' },
    { text: ' now.' },
  ]);
  expect(policySpans('No links')).toEqual([{ text: 'No links' }]);
});
