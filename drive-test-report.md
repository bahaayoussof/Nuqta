# Google Drive backup trial: phone test report

**Status: in progress** (2026-12-12, about 14:25). No phone test is finished yet.

- **Commit:** `6912f2a` on `spike/drive-backup`
- **Phone:** NE2215, Android 15
- **Build:** debug APK, built in 18m 53s and installed over the existing app

## Tests

| # | Test | Result | What was seen |
|---|------|--------|---------------|
| 1 | Link Drive, backup made right away | Not done (started) | Google's window opened, then was closed with Back at 14:21. No later attempt appears in the log. |
| 2 | "Back up now" after an hour, no new sign-in | Not done | |
| 3 | Access removed in Google account, app asks to link again | Not done | |
| 4 | Unlink, then link again | Not done | |
| 5 | Automatic backup after a change and closing the app | Not done | |
| 6 | Clear data, then "Restore from Drive" | Not done | |
| 7 | Two phones, three choices shown | Not done | Only one phone connected so far |

## Errors and warnings

No build step failed, and the log shows no Nuqta crash.

| When | Where | Message |
|------|-------|---------|
| Setup | `npm install` | `ERESOLVE overriding peer dependency`: `expo-modules-core@57.0.23` accepts `react-native-worklets` up to `^0.10.0`, but `0.12.2` is installed. The build still passed. |
| Build | Kotlin, `NuqtaGoogleAuthModule.kt:117` | `'static field SERVICE_DISABLED: Int' is deprecated. Deprecated in Java.` (warning) |
| Before 14:08 | Metro start | `Error while reading cache, falling back to a full crawl: Error: Unable to deserialize cloned data.` It recovered by itself. |
| After 14:08 | adb | `error: no devices/emulators found`. The phone dropped off USB and was back by 14:18. |
| 14:21:16 | Google sign-in | `[Authorization_flowRunner] Flow failed.` / `[16] Cancelled by user.` (Back was pressed) |

## Confusing or slow on screen

Nothing reported yet. Nuqta was force-stopped from the phone's Settings at 14:18:46 and 14:24:51; the reason is not known yet.

## Setup notes

- The tested code differs from the commit in the link button's text: at 14:23-14:24 the link button text was changed locally, in English from "Link Google Drive" to "Link Google Account", and likewise in Arabic. Later a caption was added under it: "Backs up to your Google Drive" (`backup.tsx` and `src/i18n/locales/*/backup.json`, not committed).
- An older Metro held port 8081 and did not answer, so a new one ran on 8082, with the phone's port 8081 forwarded to it.
- `npm install` removed one `"dev": true` line from `package-lock.json` (not committed). Prebuild changed the `android` and `ios` scripts in `package.json`; that was undone.
- The log was not watched from the USB drop until 14:18:10.
