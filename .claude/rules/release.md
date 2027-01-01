---
paths:
  - "{app.json,app.config.ts,eas.json,package.json,fingerprint.config.js,metro.config.js}"
  - "{modules,plugins,release-notes,certs}/**/*"
  - "src/content/changelog.ts"
  - "src/features/updates/**/*"
  - ".github/workflows/**/*"
---

# Releases and native changes

Each workflow in `.github/workflows/` explains itself at the top. Read that before changing one.

## A new version

- Merging a new `version` in `app.json` into `master` tags it, builds the APK and drafts a release.
  MUST NOT change `version`, or push a `v*` tag, unless the user asks for a release.
- The same PR MUST add `release-notes/v<version>.md`: plain words, no PR links or lists. Without it the
  run stops.
- What the user should hear about goes in `src/content/changelog.ts`, with its texts in both
  `changelog.json` files.

## Over-the-air updates

- An update carries JavaScript, texts and images only, and reaches only APKs with the same native side.
- These are native and need a new APK: a package with native code, `modules/`, `plugins/`, a
  permission, the app icon or splash, and native settings in `app.config.ts` or `app.json`. Tell the
  user when a change is native.
- Changing `fingerprint.config.js` moves the runtime of every later build, so change it only together
  with a new APK.
- Code signing for updates is off on purpose. MUST NOT add `codeSigningCertificate`: an APK with it
  refuses the unsigned updates.

## Dependencies

- Some need an ADR: see "Decisions" in `.claude/rules/architecture.md`.
- Add Expo packages with `npx expo install`. `package.json` leaves some native packages out of the
  build (`expo.autolinking.exclude`); read the note there before using a drawer, Reanimated or
  `@expo/ui`.
- CI fails on any `npm audit` finding. With no fixed release, pin a patched version in `overrides`.
  MUST NOT run `npm audit fix --force`.

## Running it

Expo Go can't run the app. `npm run android` builds Nuqta Dev (`com.nuqta.app.dev`) beside the released
app and leaves that app's data alone. With a plain `npx expo run:android`, pass
`--app-id com.nuqta.app.dev` yourself, or the released app is the one that opens.
