# Contract: what gets published

**Date**: 2027-01-02 | **Plan**: [../plan.md](../plan.md)

> **Retroactive.** This is what installed apps and the workflows rely on today. An app already on a phone can't be changed before it reads the next release, so breaking one of these can cut people off from updates.

## A new version (GitHub release)

| Part         | Must be                                                                                     | If not                                                  |
| ------------ | ------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| Tag          | `v` and three numbers, such as `v1.3.0`. Equal to `version` in `app.json`                  | The app ignores it. The workflow stops on a mismatch    |
| State        | Published. Not a draft or a pre-release                                                     | The app ignores it                                      |
| Place        | Among the 20 newest releases of the repository                                              | The app doesn't see it                                  |
| APK          | A file ending in `.apk`, on `github.com`, signed with the same key as the installed app    | Ignored with no APK. Android refuses another key        |
| Hash         | A file with the APK's exact name and `.sha256`, starting with 64 hexadecimal characters     | The app downloads the APK but doesn't install it        |
| Version code | Higher than the installed one. Expo's build service raises it by itself                     | Android refuses to go back                              |
| Notes        | `release-notes/v<version>.md` in the repository                                             | The workflow stops before tagging                       |

## A quick update (EAS Update)

| Part     | Must be                                                                        | If not                                                   |
| -------- | ------------------------------------------------------------------------------ | -------------------------------------------------------- |
| Channel  | `preview`, the channel of the released APKs                                    | No released app sees it                                  |
| Platform | Android                                                                        | No released app sees it                                  |
| Runtime  | The same fingerprint as an APK people have                                     | Nobody gets it. The workflow stops when no build fits    |
| Message  | Starts with `OTA <version>.<count>: `. The workflow writes it                  | It isn't counted, and the next number may be used twice  |
| Signing  | None                                                                           | See [research.md](../research.md), section 9             |

Instead of an update, `eas update:roll-back-to-embedded` can publish an instruction to return to the APK's own code. Apps with #211 take it; those without it ignore it (spec, FR-032 and Finding 2).

## What the app sends

| To     | When                                              | What                                                                                  |
| ------ | ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Expo   | Each quick-update check and download              | The requests of `expo-updates`, with a random number for the install (privacy policy) |
| GitHub | Each new-version check, and the daily check       | A request for the list of releases, with the last ETag when the app has one           |
| GitHub | When an APK or its hash is needed                 | A request for the file                                                                |

Nothing from the notebook is in any of them.
