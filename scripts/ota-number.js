// The over-the-air update's number, for .github/workflows/ota-update.yml.
// Run from the root of the repository:
//   node scripts/ota-number.js <runtime>
// It takes the highest number among the earlier updates for that runtime, adds one, writes it into
// src/features/updates/otaNumber.ts (About shows it) and prints it. The first one is 0.0.1.
// A published update carries its number at the start of its message, "OTA 0.0.1: ...". Updates
// published before Dec 25, 2026, or by hand without the workflow, have none and are not counted.
const { execFileSync } = require('child_process');
const fs = require('fs');

const FILE = 'src/features/updates/otaNumber.ts';
/** The most `eas update:list` gives at once. */
const PAGE = 50;

/** `listPage(offset)` gives the update groups from there on, as `eas update:list --json` does. */
function nextNumber(listPage) {
  let last = [0, 0, 0];
  for (let offset = 0; ; offset += PAGE) {
    const groups = listPage(offset);
    // Anything else means that the list could not be read, which must never pass as "no updates".
    if (!Array.isArray(groups)) throw new Error('Could not read the list of earlier updates.');
    for (const group of groups) {
      // The list puts the message in quotes and adds its age and author after it.
      const found = /^"OTA (\d+)\.(\d+)\.(\d+): /.exec(String(group.message));
      if (!found) continue;
      const number = found.slice(1).map(Number);
      const at = number.findIndex((part, i) => part !== last[i]);
      if (at !== -1 && number[at] > last[at]) last = number;
    }
    if (groups.length < PAGE) return `${last[0]}.${last[1]}.${last[2] + 1}`;
  }
}

function writeNumber(source, number) {
  const line = /(export const OTA_NUMBER = ')\d+\.\d+\.\d+(';)/;
  if (!line.test(source)) throw new Error(`No OTA_NUMBER to write in ${FILE}.`);
  return source.replace(line, (_, before, after) => before + number + after);
}

const easPage = (runtime) => (offset) =>
  JSON.parse(
    execFileSync(
      'eas',
      [
        'update:list',
        '--all',
        ...['--platform', 'android', '--runtime-version', runtime],
        ...['--limit', String(PAGE), '--offset', String(offset)],
        '--json',
        '--non-interactive',
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
    ),
  ).currentPage;

module.exports = { FILE, PAGE, nextNumber, writeNumber };

if (require.main === module) {
  try {
    const runtime = process.argv[2];
    if (!runtime) throw new Error('Give the runtime: node scripts/ota-number.js <runtime>.');
    const number = nextNumber(easPage(runtime));
    fs.writeFileSync(FILE, writeNumber(fs.readFileSync(FILE, 'utf8'), number));
    console.log(number);
  } catch (error) {
    // stderr: stdout is the number.
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
