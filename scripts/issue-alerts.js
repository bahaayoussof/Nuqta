// A Telegram message when a new Sentry issue appears, for .github/workflows/issue-alerts.yml.
//   node scripts/issue-alerts.js
// What it has already seen is kept in STATE, which the workflow carries from one run to the next
// in the Actions cache. It goes by the issue's id and not by when it was first seen: a phone that
// was offline sends an old crash late.
//
// The repository is public, so its Actions logs are too: nothing here prints an issue, a number,
// an id or a token. The message leaves out an issue's title, which holds the error's own words
// (a file name, for one): it names the kind of error and links to Sentry for the rest.
const fs = require('fs');

const { getJson, telegram, Refused, PROJECT } = require('./stats-report');

const ISSUES = 'https://de.sentry.io/api/0/organizations/0a087956f70f/issues/';
const STATE = '.alerts-state.json';
/** Ids remembered, newest first; and how many new issues one message lists. */
const KEEP = 500;
const SHOW = 5;
/** Refusals that stay until somebody changes something: the token, or the request. */
const LASTING = [400, 401, 403, 404];

async function newestIssues(fetchFn, token) {
  // An empty query: resolved and ignored issues too, so that one coming back is not "new".
  const query = new URLSearchParams({ project: PROJECT, query: '', sort: 'new', limit: '100' });
  const issues = await getJson(fetchFn, 'Sentry', `${ISSUES}?${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!Array.isArray(issues)) throw new Refused('Sentry');
  return issues;
}

/** "NUQTA-B · TypeError". Only a class name passes as the kind, never a sentence. */
function nameOf(issue) {
  const kind = String(issue.metadata?.type ?? '');
  return [issue.shortId, /^[\w.$]{1,60}$/.test(kind) ? kind : null].filter(Boolean).join(' · ');
}

function alert(issues) {
  const lines = [issues.length === 1 ? 'نقطة · عطل جديد' : `نقطة · أعطال جديدة: ${issues.length}`];
  for (const issue of issues.slice(0, SHOW)) {
    lines.push('', `• ${nameOf(issue)} · حصل ${issue.count} مرة`, issue.permalink);
  }
  if (issues.length > SHOW) lines.push('', `وكمان ${issues.length - SHOW} في Sentry`);
  return lines.join('\n');
}

/** Returns the exit code. A scheduled run never fails on Sentry, or GitHub would mail every time. */
async function run({ env, fetchFn, log, load, save }) {
  const manual = env.GITHUB_EVENT_NAME !== 'schedule';
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_CHAT_ID) {
    log(
      `::${manual ? 'error' : 'warning'}::Add the TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID secrets.`,
    );
    return manual ? 1 : 0;
  }
  const send = (text) =>
    telegram(fetchFn, env.TELEGRAM_BOT_TOKEN, 'sendMessage', {
      chat_id: env.TELEGRAM_CHAT_ID,
      text,
      disable_web_page_preview: true,
    });
  const state = load() ?? {};

  let issues;
  try {
    issues = await newestIssues(fetchFn, env.SENTRY_STATS_TOKEN);
  } catch (error) {
    const reason = error instanceof Refused ? error.message : 'unexpected answer';
    log(`::${manual ? 'error' : 'warning'}::${reason}`);
    // Said once, on Telegram, until it works again.
    if (LASTING.includes(error.status) && (manual || !state.broken)) {
      await send(
        `تنبيه الأعطال مش شغال (${reason}). اتأكد إن مفتاح Sentry فيه Issue & Event: Read.`,
      );
      save({ ...state, broken: true });
    }
    return manual ? 1 : 0;
  }

  const ids = issues.map((issue) => String(issue.id));
  if (!state.seen) {
    // The first run that works: what is already there is old news.
    await send('تنبيه الأعطال اشتغل. هبعتلك لما يظهر عطل جديد.');
    save({ seen: ids });
  } else {
    const seen = new Set(state.seen);
    const fresh = issues.filter((issue) => !seen.has(String(issue.id)));
    if (fresh.length) await send(alert(fresh));
    else if (manual) await send('تنبيه الأعطال شغال، ومفيش عطل جديد.');
    if (fresh.length || state.broken) {
      save({ seen: [...fresh.map((issue) => String(issue.id)), ...state.seen].slice(0, KEEP) });
    }
  }
  log('Checked.');
  return 0;
}

module.exports = { run };

if (require.main === module) {
  run({
    env: process.env,
    fetchFn: fetch,
    log: console.log,
    load: () => {
      try {
        return JSON.parse(fs.readFileSync(STATE, 'utf8'));
      } catch {
        return null;
      }
    },
    save: (state) => {
      fs.writeFileSync(STATE, JSON.stringify(state));
      // Tells the workflow to keep the file for the next run.
      if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, 'changed=true\n');
    },
  }).then(
    (code) => {
      process.exitCode = code;
    },
    (error) => {
      console.log(`::error::${error instanceof Refused ? error.message : 'The check failed.'}`);
      process.exitCode = 1;
    },
  );
}
