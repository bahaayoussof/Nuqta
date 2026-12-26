// The over-the-air update's number, for .github/workflows/ota-update.yml.
// Run from the root of the repository:
//   node scripts/ota-number.js
// The number is the app's version (app.json) and a count (Zaki, Dec 26): 1.1.0.1 is the first update
// of 1.1.0, then 1.1.0.2; version 1.2.0 starts over at 1.2.0.1. This takes the highest count among
// the version's earlier updates, adds one, writes the count into src/features/updates/otaNumber.ts
// (About puts it after the version) and prints the whole number. It only reads app.json.
// It goes by the version and not by the runtime: two versions can share a runtime, and one number
// must never name two updates.
// A published update carries its number at the start of its message, "OTA 1.1.0.1: ...". Updates
// published by hand, without the workflow, have none and are not counted.
const { execFileSync } = require('child_process');
const fs = require('fs');

const FILE = 'src/features/updates/otaNumber.ts';
/** The most `eas update:list` gives at once. */
const PAGE = 50;

/**
 * The count for the next update of `version`. `listPage(offset)` gives the update groups from there
 * on, as `eas update:list --json` does.
 */
function nextCount(version, listPage) {
  let last = 0;
  for (let offset = 0; ; offset += PAGE) {
    const groups = listPage(offset);
    // Anything else means that the list could not be read, which must never pass as "no updates".
    if (!Array.isArray(groups)) throw new Error('Could not read the list of earlier updates.');
    for (const group of groups) {
      // The list puts the message in quotes and adds its age and author after it.
      const found = /^"OTA (\d+\.\d+\.\d+)\.(\d+): /.exec(String(group.message));
      if (found && found[1] === version) last = Math.max(last, Number(found[2]));
    }
    if (groups.length < PAGE) return last + 1;
  }
}

function writeCount(source, count) {
  const line = /(export const OTA_COUNT: number = )\d+(;)/;
  if (!line.test(source)) throw new Error(`No OTA_COUNT to write in ${FILE}.`);
  return source.replace(line, (_, before, after) => before + count + after);
}

/** The version in app.json's text: three numbers, or it stops. */
function appVersion(appJson) {
  const version = JSON.parse(appJson).expo?.version;
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('No version like 1.1.0 in app.json.');
  return version;
}

const easPage = (offset) =>
  JSON.parse(
    execFileSync(
      'eas',
      [
        'update:list',
        '--all',
        ...['--platform', 'android'],
        ...['--limit', String(PAGE), '--offset', String(offset)],
        '--json',
        '--non-interactive',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
    ),
  ).currentPage;

module.exports = { FILE, PAGE, appVersion, nextCount, writeCount };

if (require.main === module) {
  try {
    const version = appVersion(fs.readFileSync('app.json', 'utf8'));
    const count = nextCount(version, easPage);
    fs.writeFileSync(FILE, writeCount(fs.readFileSync(FILE, 'utf8'), count));
    console.log(`${version}.${count}`);
  } catch (error) {
    // stderr: stdout is the number.
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
