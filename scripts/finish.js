// npm run finish -- "commit message"
// Commits any remaining changes, pushes the current branch, opens a PR to master.
const { execFileSync } = require('child_process');

const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });
const out = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8' }).trim();

const branch = out('git', ['rev-parse', '--abbrev-ref', 'HEAD']);
if (branch === 'master' || branch === 'HEAD') {
  console.error(
    `finish: refusing to run on ${branch === 'HEAD' ? 'a detached HEAD' : 'master'}; a PR needs a branch.`,
  );
  process.exit(1);
}

const message = process.argv.slice(2).join(' ').trim();
if (out('git', ['status', '--porcelain'])) {
  if (!message) {
    console.error(
      'finish: uncommitted changes; pass a commit message: npm run finish -- "message"',
    );
    process.exit(1);
  }
  run('git', ['add', '-A']);
  run('git', ['commit', '-m', message]);
}

try {
  run('git', ['push', '-u', 'origin', branch]);
  run('gh', ['pr', 'create', '--base', 'master', '--head', branch, '--fill']);
} catch {
  process.exit(1); // git/gh already printed the reason
}
