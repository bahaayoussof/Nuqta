// ESLint 9 flat config (audit L4): ESLint 8 is end-of-life. `.eslintrc.json` is still in the repo
// because the GitHub connector cannot delete files — ESLint 9 ignores it; delete it by hand.
// The solar-icon rules are carried over verbatim (FR-001 / FR-003).
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

const SOLAR_BARRELS = [
  '@solar-icons/react-native',
  '@solar-icons/react-native/broken',
  '@solar-icons/react-native/bold',
  '@solar-icons/react-native/linear',
  '@solar-icons/react-native/outline',
  '@solar-icons/react-native/line-duotone',
  '@solar-icons/react-native/bold-duotone',
];
const FR003 =
  'FR-003: barrel/root import pulls ~1,747 modules / 4.6 MB; import @solar-icons/react-native/<style>/<name> in src/design-system/Icon.tsx';

module.exports = defineConfig([
  expoConfig,
  { ignores: ['dist/**'] },
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: SOLAR_BARRELS.map((name) => ({ name, message: FR003 })),
          patterns: [
            {
              group: ['@solar-icons/*'],
              message: 'FR-001: icons only through src/design-system/Icon.tsx',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/design-system/Icon.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: SOLAR_BARRELS.map((name) => ({ name, message: FR003 })) },
      ],
    },
  },
]);
