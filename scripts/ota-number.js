// The over-the-air update's number, for .github/workflows/ota-update.yml.
// Run from the root of the repository:
//   node scripts/ota-number.js             prints OTA_NUMBER; stops when it was not raised from 0.0.0
//   node scripts/ota-number.js <runtime>   also stops when an update for that runtime already had it
// A published update carries its number at the start of its message, "OTA 0.0.1: ...". Updates
// published before Dec 25, 2026, or by hand without the workflow, have none and are not counted.
const { execFileSync } = require('child_process');
const fs = require('fs');

const FILE = 'src/features/updates/otaNumber.ts';
/** The most `eas update:list` gives at once. */
const PAGE = 50;

function readNumber(source) {
  const number = /export const OTA_NUMBER = '(\d+\.\d+\.\d+)';/.exec(source)?.[1];
  if (!number) throw new Error(`No OTA_NUMBER like 0.0.1 in ${FILE}.`);
  if (number === '0.0.0') {
    throw new Error(`OTA_NUMBER in ${FILE} is still 0.0.0. Raise it (0.0.1, 0.0.2, ...) first.`);
  }
  return number;
}

/** `listPage(offset)` gives the update groups from there on, as `eas update:list --json` does. */
function assertUnused(number, listPage) {
  for (let offset = 0; ; offset += PAGE) {
    const groups = listPage(offset);
    // Anything else means that the list could not be read, which must never pass as "unused".
    if (!Array.isArray(groups)) throw new Error('Could not read the list of earlier updates.');
    // The list puts the message in quotes and adds its age and author after it.
    if (groups.some((group) => String(group.message).startsWith(`"OTA ${number}: `))) {
      throw new Error(
        `An earlier update for the same APKs already has the number ${number}. Raise OTA_NUMBER in ${FILE}.`,
      );
    }
    if (groups.length < PAGE) return;
  }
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

module.exports = { FILE, PAGE, readNumber, assertUnused };

if (require.main === module) {
  try {
    const number = readNumber(fs.readFileSync(FILE, 'utf8'));
    const runtime = process.argv[2];
    if (runtime) assertUnused(number, easPage(runtime));
    console.log(number);
  } catch (error) {
    // stderr: stdout is the number.
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
