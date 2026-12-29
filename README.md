# nuqta (نُقْطَة)

An Arabic-first Android app for recording the money given and received between people at occasions:
weddings, births, visits. It answers "who do I still owe, and who still owes me?" without paper.

- **Works offline.** Everything is kept on the phone, in SQLite. There is no server and no account is
  needed.
- **Optional backup.** Link a Google account and the app keeps the last three copies in a "Nuqta"
  folder on that account's own Drive, and restores or merges them on another phone.
- **Import.** A CSV from Google Sheets or Excel becomes people and transactions after a review.
- **Arabic and English**, right to left and left to right, light and dark.

Installed from this repository's [Releases](https://github.com/bahaayoussof/nuqta/releases) page.

## Run it

You need Node 22, the Android SDK with a JDK (Android Studio brings both), and a phone or emulator
with USB debugging on.

```sh
npm install
npm run android        # builds and installs a debug build, then starts Metro
```

The debug build is **Nuqta Dev** (`com.nuqta.app.dev`), so it installs beside the released app and
leaves its data alone. `npm run android` passes `--app-id com.nuqta.app.dev`; with a plain
`npx expo run:android`, pass it yourself or the released app is the one that opens. Linking Google
in it needs an Android OAuth client for that package and the debug keystore's SHA-1, in the same
Google Cloud project. Both apps see the same Drive backups on one Google account, so link Nuqta Dev
to a test account.

Later runs only need `npx expo start`, until something native changes (a package with native code,
`modules/`, `plugins/`, `app.config.ts`): then run `npm run android` again. Expo Go can't run the
app, because it has native modules of its own.

A debug build doesn't check for updates and sends no crash reports.

### A release build beside the released app

Nuqta Dev as a release APK: it runs without Metro. In PowerShell, from the repository:

```powershell
$env:NUQTA_DEV_RELEASE="1"
npx expo prebuild --platform android --no-install
cd android
.\gradlew assembleRelease
adb install -r app\build\outputs\apk\release\app-release.apk
cd ..
```

With the flag, the release build is `com.nuqta.app.dev`, takes no OTA or APK updates, sends no crash
reports and uploads no source maps. It is signed with the debug keystore, like the debug build. To
build the normal release again, clear the flag (`Remove-Item Env:NUQTA_DEV_RELEASE`) and run
prebuild again.

## Check it

```sh
npm run typecheck
npm run lint
npm test
```

The git hooks in `.githooks` run the first two before a commit and the tests before a push. CI runs all
three on every pull request, with `npm audit`.

## Where things are

| Folder                   | What it holds                                                               |
| ------------------------ | --------------------------------------------------------------------------- |
| `src/app/`               | Screens; the file names are the routes (Expo Router)                        |
| `src/features/`          | One folder per feature: its components, hooks, forms and rules              |
| `src/components/`        | Components used by more than one feature                                    |
| `src/services/`          | Data: `db/` (SQLite and migrations), repositories, `backup/` (Google Drive) |
| `src/lib/`, `src/theme/` | Plain helpers (money, dates, search, phone); colours and design tokens      |
| `src/i18n/`              | Every text of the app, in Arabic and English                                |
| `modules/`               | Native Android code: Google sign-in and the in-app APK updater              |
| `plugins/`               | Changes to the Android project at build time, and the bundle's stand-ins    |
| `specs/`                 | What each feature should do and why, the design system and the decisions    |
| `tests/`                 | Unit and integration tests; the store tests run on real SQLite              |

Two rules worth knowing before changing anything: money is a whole number of piasters (`amount_minor`),
never a float, and a balance is always worked out from the transactions, never stored.

## Ship it

- **A new version** (`.github/workflows/release.yml`): raise `version` in `app.json` and write
  `release-notes/v<version>.md` in the same pull request to `master`. The merge tags it, builds the
  APK on EAS and drafts the GitHub release.
- **An over-the-air update** (`.github/workflows/ota-update.yml`): JavaScript, text and images only.
  The update reaches APKs with the same native side; the workflow stops when none has it. It gives
  the update its number (the app's version and a count, 1.1.0.1, shown in About) by itself, and
  waits for an approval once the `ota-release` environment has a required reviewer.

Each workflow file explains itself and the secrets it needs at the top.

## Credits

Icons: Solar Icons by 480 Design, CC BY 4.0, some icons modified.
