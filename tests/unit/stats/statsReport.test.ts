// The numbers that stats-report.yml sends to Telegram, with made-up data. The repository is public,
// so the other half of what is checked is what reaches the log.
const { run } = jest.requireActual('../../../scripts/stats-report');

const env = {
  TELEGRAM_BOT_TOKEN: 'bot-secret',
  TELEGRAM_CHAT_ID: '987654',
  SENTRY_STATS_TOKEN: 'sentry-secret',
  GITHUB_REPOSITORY: 'owner/repo',
};
const users = (count: number, release?: string) => ({
  by: release ? { release } : {},
  totals: { 'count_unique(user)': count },
});
const TOTALS: Record<string, number> = { '24h': 41, '7d': 52, '30d': 63 };
const releases = [
  {
    tag_name: 'v1.0.1',
    draft: false,
    assets: [
      { name: 'nuqta-v1.0.1.apk', download_count: 23 },
      { name: 'nuqta-v1.0.1.apk.sha256', download_count: 99 },
    ],
  },
  {
    tag_name: 'v1.1.0',
    draft: false,
    assets: [{ name: 'nuqta-v1.1.0.apk', download_count: 10 }],
  },
  {
    tag_name: 'v1.2.0',
    draft: true,
    assets: [{ name: 'nuqta-v1.2.0.apk', download_count: 7 }],
  },
];

/** Answers as the three services do; `status` makes one of them refuse. */
function services(status: Partial<Record<'sentry' | 'telegram', number>> = {}, updates = []) {
  const sent: { chat_id: string; text: string }[] = [];
  const fetchFn = jest.fn(async (address: string, options: { body?: string }) => {
    const url = new URL(address);
    const answer = (body: unknown, code = 200) => ({
      ok: code === 200,
      status: code,
      json: async () => body,
    });
    if (url.host === 'api.github.com') return answer(releases);
    if (url.host === 'api.telegram.org') {
      if (url.pathname.endsWith('/getUpdates')) return answer({ result: updates });
      sent.push(JSON.parse(options.body ?? '{}'));
      return answer({ result: {} }, status.telegram);
    }
    const grouped = url.searchParams.get('groupBy') === 'release';
    const groups = grouped
      ? [
          users(30, 'com.nuqta.app@1.1.0+12'),
          users(20, 'com.nuqta.app@1.0.1+11'),
          users(2, 'com.nuqta.app@1.0.1+1'),
          users(0, 'com.nuqta.app@1.0.0+8'),
        ]
      : [users(TOTALS[url.searchParams.get('statsPeriod') ?? ''])];
    return answer({ groups }, status.sentry);
  });
  return { fetchFn, sent };
}

async function report(fake = services(), extra: Record<string, string> = {}, mode?: string) {
  const logs: string[] = [];
  const code = await run({
    mode,
    env: { ...env, ...extra },
    fetchFn: fake.fetchFn,
    log: (line: string) => logs.push(line),
    now: new Date('2026-12-27T08:07:00Z'),
  });
  return { code, logs: logs.join('\n'), sent: fake.sent };
}

test('sends phones and downloads to the owner, and logs none of it', async () => {
  const { code, logs, sent } = await report();

  expect(code).toBe(0);
  expect(sent).toHaveLength(1);
  expect(sent[0].chat_id).toBe('987654');
  expect(sent[0].text.split('\n').slice(1)).toEqual([
    '',
    'أجهزة فتحت التطبيق',
    '• آخر 24 ساعة: 41',
    '• آخر 7 أيام: 52',
    '• آخر 30 يوم: 63',
    '',
    'حسب النسخة (آخر 7 أيام)',
    '• 1.1.0: 30',
    '• 1.0.1: 22',
    '',
    'تحميلات الـ APK من GitHub: 33',
    '• 1.1.0: 10',
    '• 1.0.1: 23',
  ]);
  expect(logs).toBe('Report sent.');
});

test('when Sentry refuses, the downloads still arrive and the run fails', async () => {
  const { code, logs, sent } = await report(services({ sentry: 401 }));

  expect(code).toBe(1);
  expect(sent[0].text).toContain('أرقام الأجهزة ما وصلتش (Sentry answered 401)');
  expect(sent[0].text).toContain('تحميلات الـ APK من GitHub: 33');
  expect(sent[0].text).not.toContain('آخر 24 ساعة');
  expect(logs).not.toMatch(/secret|987654|33/);
});

test('without the Telegram secrets a scheduled run passes and a manual one fails', async () => {
  const missing = { TELEGRAM_CHAT_ID: '' };

  expect((await report(services(), { ...missing, GITHUB_EVENT_NAME: 'schedule' })).code).toBe(0);
  const manual = await report(services(), missing);
  expect(manual.code).toBe(1);
  expect(manual.sent).toEqual([]);
});

test('chat-id answers only private chats with their own id, and keeps it out of the log', async () => {
  const chat = (id: number, type: string) => ({ message: { chat: { id, type } } });
  const fake = services({}, [
    chat(111, 'private'),
    chat(111, 'private'),
    chat(-222, 'group'),
  ] as never[]);

  const { code, logs, sent } = await report(fake, {}, 'chat-id');

  expect(code).toBe(0);
  expect(sent.map((m) => m.chat_id)).toEqual([111]);
  expect(sent[0].text).toContain('111');
  expect(logs).not.toContain('111');
});
