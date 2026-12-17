// The support mail the user sees in their mail app before sending (Dec 12).
import { buildSupportDraft } from '@/features/support/supportEmail';
import i18n from '@/i18n';

const context = { appVersion: '1.0.0', os: 'Android', osVersion: '35' };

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
      'إصدار التطبيق: 1.0.0',
      'الجهاز: Android 35',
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
