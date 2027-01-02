// The support mail the user sees in their mail app before sending (Dec 12).
import { buildSupportDraft, supportCopyText } from '@/features/support/supportEmail';
import i18n from '@/i18n';

// Spec 022 DC-007: Android's own version (15), and the quick update's number as About shows it.
const context = {
  appVersion: '1.2.0',
  update: '1.2.0.1 (0beeb0a6)',
  os: 'Android',
  osVersion: '15',
};

afterEach(async () => {
  await i18n.changeLanguage('ar');
});

test('Arabic: subject with the kind and name; name, kind, message, version and phone in the body', async () => {
  await i18n.changeLanguage('ar');
  const draft = buildSupportDraft(
    i18n.t,
    {
      kind: 'complaint',
      name: '  زكي ',
      message: ' النسخة مش بتترفع \n',
      imageUris: ['file:///p.jpg'],
    },
    context,
  );
  expect(draft.subject).toBe('نُقْطَة: شكوى من زكي');
  expect(draft.body).toBe(
    [
      'الاسم: زكي',
      'النوع: شكوى',
      '',
      'النسخة مش بتترفع',
      '',
      '—',
      'إصدار التطبيق: 1.2.0',
      'التحديث: 1.2.0.1 (0beeb0a6)',
      'الجهاز: Android 15',
    ].join('\n'),
  );
  expect(draft.imageUris).toEqual(['file:///p.jpg']);
});

test('English, no name: the subject and body leave the name out', async () => {
  await i18n.changeLanguage('en');
  const draft = buildSupportDraft(
    i18n.t,
    { kind: 'question', name: ' ', message: 'How do I restore?', imageUris: [] },
    context,
  );
  expect(draft.subject).toBe('Nuqta: Question');
  expect(draft.body.split('\n')[0]).toBe('Type: Question');
  expect(draft.body).not.toContain('Name:');
  expect(draft.imageUris).toEqual([]);
});

test("the APK's own code, with no quick update, says so", async () => {
  await i18n.changeLanguage('en');
  const draft = buildSupportDraft(
    i18n.t,
    { kind: 'question', name: '', message: 'Hi', imageUris: [] },
    { ...context, update: null },
  );
  expect(draft.body.split('\n').slice(-3)).toEqual([
    'App version: 1.2.0',
    'Update: none',
    'Phone: Android 15',
  ]);
});

test('DC-004: the copy for a phone with no mail app has the address, the subject and the body', async () => {
  await i18n.changeLanguage('en');
  const draft = buildSupportDraft(
    i18n.t,
    { kind: 'question', name: 'Zaki', message: 'How do I restore?', imageUris: [] },
    context,
  );
  expect(supportCopyText(i18n.t, draft)).toBe(
    ['To: baha2.youssef@gmail.com', 'Subject: Nuqta: Question from Zaki', '', draft.body].join(
      '\n',
    ),
  );
});
