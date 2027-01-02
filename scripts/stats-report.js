// Nuqta's user numbers on Telegram, for .github/workflows/stats-report.yml.
//   node scripts/stats-report.js            sends the report
//   node scripts/stats-report.js chat-id    tells whoever messaged the bot their chat id
// Phones come from Sentry's release health (the code each phone sends when the app opens, a hash of
// its Android ID since 1.2.0; debug builds and Nuqta Dev send nothing since spec 018, T022, and
// older ones are still counted). Downloads come from the APKs on this repository's Releases.
//
// The repository is public, so its Actions logs are too: nothing here prints a number, a chat id,
// a token or a response body. Errors say which service refused and with which status, no more.

const SENTRY = 'https://de.sentry.io/api/0/organizations/0a087956f70f/sessions/';
/** The Nuqta project in Sentry, as the end of the DSN names it (src/services/diagnostics). */
const PROJECT = '4512629321564240';
const USERS = 'count_unique(user)';

class Refused extends Error {
  constructor(service, status) {
    super(status ? `${service} answered ${status}` : `${service} could not be reached`);
    this.status = status;
  }
}

/** JSON from a service. The thrown message never carries the address: Telegram's holds the token. */
async function getJson(fetchFn, service, url, options) {
  let response;
  try {
    response = await fetchFn(url, { ...options, signal: AbortSignal.timeout(30000) });
  } catch {
    throw new Refused(service);
  }
  if (!response.ok) throw new Refused(service, response.status);
  return response.json();
}

async function sentryGroups(fetchFn, token, period, interval, groupBy) {
  const query = new URLSearchParams({
    project: PROJECT,
    field: USERS,
    statsPeriod: period,
    interval,
  });
  if (groupBy) query.set('groupBy', groupBy);
  const body = await getJson(fetchFn, 'Sentry', `${SENTRY}?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!Array.isArray(body.groups)) throw new Refused('Sentry', 'with no groups');
  return body.groups;
}

/** "com.nuqta.app@1.1.0+12" is version 1.1.0. */
function versionOf(release) {
  return String(release).replace(/^.*@/, '').replace(/\+.*$/, '');
}

/** Newest version first, 1.10.0 above 1.9.0. */
function byVersion([a], [b]) {
  return b.localeCompare(a, 'en', { numeric: true });
}

/** Phones that opened the app: in the last day, week and 30 days, and per version in the week. */
async function phones(fetchFn, token) {
  const total = async (period, interval) => {
    const groups = await sentryGroups(fetchFn, token, period, interval);
    return groups[0]?.totals?.[USERS] ?? 0;
  };
  const day = await total('24h', '1h');
  const week = await total('7d', '1d');
  const month = await total('30d', '1d');
  const versions = new Map();
  for (const group of await sentryGroups(fetchFn, token, '7d', '1d', 'release')) {
    const count = group.totals?.[USERS] ?? 0;
    if (!count) continue;
    const version = versionOf(group.by.release);
    versions.set(version, (versions.get(version) ?? 0) + count);
  }
  return { day, week, month, versions: [...versions].sort(byVersion) };
}

/** APK downloads of the published releases, per version. The .sha256 files are not counted. */
async function downloads(fetchFn, repository, token) {
  const releases = await getJson(
    fetchFn,
    'GitHub',
    `https://api.github.com/repos/${repository}/releases?per_page=100`,
    {
      headers: {
        Accept: 'application/vnd.github+json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    },
  );
  const versions = releases
    .filter((release) => !release.draft)
    .map((release) => [
      release.tag_name.replace(/^v/, ''),
      release.assets
        .filter((asset) => asset.name.endsWith('.apk'))
        .reduce((sum, asset) => sum + asset.download_count, 0),
    ])
    .sort(byVersion);
  return { total: versions.reduce((sum, [, count]) => sum + count, 0), versions };
}

/** The message. A part that could not be read says so instead of showing zeros. */
function message({ now, devices, apks, problems }) {
  const when = new Intl.DateTimeFormat('ar-EG-u-nu-latn', {
    timeZone: 'Africa/Cairo',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(now);
  const lines = [`نقطة · ${when}`];
  if (devices) {
    lines.push(
      '',
      'أجهزة فتحت التطبيق',
      `• آخر 24 ساعة: ${devices.day}`,
      `• آخر 7 أيام: ${devices.week}`,
      `• آخر 30 يوم: ${devices.month}`,
    );
    if (devices.versions.length) {
      lines.push('', 'حسب النسخة (آخر 7 أيام)');
      for (const [version, count] of devices.versions) lines.push(`• ${version}: ${count}`);
    }
  }
  if (apks) {
    lines.push('', `تحميلات الـ APK من GitHub: ${apks.total}`);
    for (const [version, count] of apks.versions) lines.push(`• ${version}: ${count}`);
  }
  if (problems.length) lines.push('', ...problems);
  return lines.join('\n');
}

async function telegram(fetchFn, token, method, body) {
  const answer = await getJson(
    fetchFn,
    'Telegram',
    `https://api.telegram.org/bot${token}/${method}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  return answer.result;
}

/**
 * Each private chat that wrote to the bot gets its own id back, on Telegram only. So a stranger who
 * finds the bot learns nothing but their own number; reports go to TELEGRAM_CHAT_ID alone.
 */
async function sendChatIds(fetchFn, token) {
  const updates = await telegram(fetchFn, token, 'getUpdates', {});
  const chats = new Set(
    updates.filter((u) => u.message?.chat?.type === 'private').map((u) => u.message.chat.id),
  );
  for (const id of chats) {
    await telegram(fetchFn, token, 'sendMessage', {
      chat_id: id,
      text: `رقم المحادثة: ${id}\nضيفه في GitHub secret باسم TELEGRAM_CHAT_ID`,
    });
  }
  return chats.size;
}

/** Returns the exit code. */
async function run({ mode, env, fetchFn, log, now }) {
  const bot = env.TELEGRAM_BOT_TOKEN;
  const scheduled = env.GITHUB_EVENT_NAME === 'schedule';

  if (mode === 'chat-id') {
    if (!bot) {
      log('::error::The TELEGRAM_BOT_TOKEN secret is not set.');
      return 1;
    }
    if (!(await sendChatIds(fetchFn, bot))) {
      log('::error::No message to the bot was found. Send it /start, then run this again.');
      return 1;
    }
    log('Sent. The chat id is in Telegram.');
    return 0;
  }

  if (!bot || !env.TELEGRAM_CHAT_ID) {
    // Until the secrets are added, the scheduled runs pass quietly instead of failing 3 times a day.
    log(
      `::${scheduled ? 'warning' : 'error'}::Add the TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID secrets.`,
    );
    return scheduled ? 0 : 1;
  }

  const problems = [];
  const read = async (what, work) => {
    try {
      return await work();
    } catch (error) {
      const reason = error instanceof Refused ? error.message : 'unexpected answer';
      log(`::error::${reason}`);
      problems.push(`${what} ما وصلتش (${reason})`);
      return null;
    }
  };
  let devices = null;
  if (env.SENTRY_STATS_TOKEN) {
    devices = await read('أرقام الأجهزة', () => phones(fetchFn, env.SENTRY_STATS_TOKEN));
  } else {
    log('::error::The SENTRY_STATS_TOKEN secret is not set.');
    problems.push('أرقام الأجهزة ناقصة: ضيف SENTRY_STATS_TOKEN');
  }
  const apks = await read('أرقام التحميلات', () =>
    downloads(fetchFn, env.GITHUB_REPOSITORY, env.GITHUB_TOKEN),
  );

  await telegram(fetchFn, bot, 'sendMessage', {
    chat_id: env.TELEGRAM_CHAT_ID,
    text: message({ now, devices, apks, problems }),
  });
  log('Report sent.');
  // A missing part still fails the run, so GitHub tells the owner.
  return problems.length ? 1 : 0;
}

module.exports = { run, message, versionOf, getJson, telegram, Refused, PROJECT };

if (require.main === module) {
  run({
    mode: process.argv[2],
    env: process.env,
    fetchFn: fetch,
    log: console.log,
    now: new Date(),
  }).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.log(`::error::${error instanceof Refused ? error.message : 'The report failed.'}`);
      process.exitCode = 1;
    },
  );
}
