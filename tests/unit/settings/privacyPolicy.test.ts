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

// Spec 018, finding 4: it named only the error, the version, the model and the Android version.
test.each([
  [
    'ar',
    'تقارير الأعطال والتحديثات',
    'الخطأ ومكانه,إصدار التطبيق,آخر تحديث,نوع الموبايل,إصدار أندرويد,اللغة,الذاكرة,التخزين,نوع الاتصال,سجل قصير,ما تضغط عليه,جزء أندرويد,تفاصيل تقنية أخرى,30 ثانية,مدة الاستخدام,في كل تقرير,التقارير المنتظرة',
  ],
  [
    'en',
    'Crash reports and updates',
    'its place in the code,app version,last update,type of phone,Android version,language,memory,storage,type of internet connection,short record,record what you tap,Android part,other technical details,30 seconds,how long you used it,in every crash report,still waiting',
  ],
] as const)('%s: names everything a crash report holds', (lang, heading, facts) => {
  const section = PRIVACY_POLICY[lang].sections.find((s) => s.heading === heading);
  const text = JSON.stringify(section);
  for (const fact of facts.split(',')) expect(text).toMatch(new RegExp(fact));
});

test('policySpans splits [text](url) links out of a sentence', () => {
  expect(policySpans('See [Google](https://g.co/x) now.')).toEqual([
    { text: 'See ' },
    { text: 'Google', url: 'https://g.co/x' },
    { text: ' now.' },
  ]);
  expect(policySpans('No links')).toEqual([{ text: 'No links' }]);
});

// Spec 016, finding 5: it said the notebook leaves the phone only through the Drive backup.
test.each([
  ['ar', ['تصدير الشيت', 'ملف تحفظه أو ترسله بنفسك', 'الملفات التي صدّرتها فتبقى حيث حفظتها']],
  [
    'en',
    ['Export to a sheet', 'a file you save or send yourself', 'Files you exported stay where'],
  ],
] as const)('%s: says the notebook can leave in a file the user exports', (lang, lines) => {
  const all = JSON.stringify(PRIVACY_POLICY[lang]);
  for (const line of lines) expect(all).toContain(line);
});
