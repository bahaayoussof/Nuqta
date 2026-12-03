// T048 (FR-029a, research R13): `allowBackup: false` in app.json stops Auto Backup, but on Android
// 12+ it does not stop device-to-device transfer, which only `dataExtractionRules` controls.
// Excludes the expo-sqlite directory (`filesDir/SQLite`: nuqta-*.db, -wal, -shm) from both.
const fs = require('node:fs');
const path = require('node:path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

const EXCLUDE = '<exclude domain="file" path="SQLite/" />';
const RULES = `<?xml version="1.0" encoding="utf-8"?>
<data-extraction-rules>
  <cloud-backup>${EXCLUDE}</cloud-backup>
  <device-transfer>${EXCLUDE}</device-transfer>
</data-extraction-rules>
`;

module.exports = function withDataExtractionRules(config) {
  const withManifest = withAndroidManifest(config, (next) => {
    const application = next.modResults.manifest.application[0];
    application.$['android:dataExtractionRules'] = '@xml/data_extraction_rules';
    return next;
  });
  return withDangerousMod(withManifest, [
    'android',
    (next) => {
      const dir = path.join(next.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'data_extraction_rules.xml'), RULES);
      return next;
    },
  ]);
};
