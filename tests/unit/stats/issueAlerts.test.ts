// The new-issue alert that issue-alerts.yml sends, with made-up issues. The repository is public,
// so this also checks what reaches the log, and that an error's own words never leave Sentry.
const { run } = jest.requireActual('../../../scripts/issue-alerts');

const env = {
  GITHUB_EVENT_NAME: 'schedule',
  TELEGRAM_BOT_TOKEN: 'bot-secret',
  TELEGRAM_CHAT_ID: '987654',
  SENTRY_STATS_TOKEN: 'sentry-secret',
};
const issue = (id: number, type = 'TypeError') => ({
  id: String(id),
  shortId: `NUQTA-${id}`,
  title: `${type}: cannot open /Download/ahmed.xlsx`,
  metadata: { type, value: 'cannot open /Download/ahmed.xlsx' },
  count: '3',
  permalink: `https://example.sentry.io/issues/${id}/`,
});

type State = { seen?: string[]; broken?: boolean } | null;

async function check(
  issues: unknown,
  state: State,
  { status = 200, extra = {} }: { status?: number; extra?: Record<string, string> } = {},
) {
  const sent: string[] = [];
  const logs: string[] = [];
  let saved: State | undefined;
  const code = await run({
    env: { ...env, ...extra },
    fetchFn: async (address: string, options: { body?: string }) => {
      const telegram = new URL(address).host === 'api.telegram.org';
      if (telegram) sent.push(JSON.parse(options.body ?? '{}').text);
      const answered = telegram ? 200 : status;
      return {
        ok: answered === 200,
        status: answered,
        json: async () => (telegram ? { result: {} } : issues),
      };
    },
    log: (line: string) => logs.push(line),
    load: () => state,
    save: (next: State) => {
      saved = next;
    },
  });
  return { code, sent, logs: logs.join('\n'), saved };
}

test('the first run says it works and remembers what is already there', async () => {
  const { sent, saved } = await check([issue(2), issue(1)], null);

  expect(sent).toEqual(['تنبيه الأعطال اشتغل. هبعتلك لما يظهر عطل جديد.']);
  expect(saved).toEqual({ seen: ['2', '1'] });
});

test('a new issue is sent once, without its words, and nothing of it is logged', async () => {
  const first = await check([issue(3), issue(2)], { seen: ['2'] });

  expect(first.sent).toEqual([
    'نقطة · عطل جديد\n\n• NUQTA-3 · TypeError · حصل 3 مرة\nhttps://example.sentry.io/issues/3/',
  ]);
  expect(first.saved).toEqual({ seen: ['3', '2'] });
  expect(first.logs).toBe('Checked.');

  const again = await check([issue(3), issue(2)], first.saved ?? null);
  expect(again.sent).toEqual([]);
  expect(again.saved).toBeUndefined();
});

test('a kind that is not a class name is left out', async () => {
  const { sent } = await check([issue(4, 'could not read ahmed')], { seen: [] });

  expect(sent[0]).toContain('• NUQTA-4 · حصل 3 مرة');
  expect(sent[0]).not.toContain('ahmed');
});

test('a refused token is said once and does not fail the scheduled runs', async () => {
  const first = await check([], { seen: ['1'] }, { status: 403 });

  expect(first.code).toBe(0);
  expect(first.sent).toHaveLength(1);
  expect(first.sent[0]).toContain('Issue & Event: Read');
  expect(first.saved).toEqual({ seen: ['1'], broken: true });
  expect((await check([], first.saved ?? null, { status: 403 })).sent).toEqual([]);

  const back = await check([issue(1)], first.saved ?? null);
  expect(back.saved).toEqual({ seen: ['1'] });
});

test('a passing fault says nothing on Telegram', async () => {
  const { code, sent, saved } = await check([], { seen: ['1'] }, { status: 503 });

  expect([code, sent, saved]).toEqual([0, [], undefined]);
});

test('a run by hand always answers, and fails when Sentry refuses', async () => {
  const manual = { GITHUB_EVENT_NAME: 'workflow_dispatch' };

  const quiet = await check([issue(1)], { seen: ['1'] }, { extra: manual });
  expect(quiet.sent).toEqual(['تنبيه الأعطال شغال، ومفيش عطل جديد.']);

  const refused = await check([], { seen: ['1'], broken: true }, { status: 401, extra: manual });
  expect(refused.code).toBe(1);
  expect(refused.sent).toHaveLength(1);
});
