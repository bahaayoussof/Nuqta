# Contract: what leaves the phone

**Date**: 2027-01-02 | **Plan**: [plan.md](../plan.md)

> **Retroactive.** What the real app and Sentry's library send today, and what Sentry needs to read it. Any change here must also change the privacy policy (FR-024). The columns come from the code, and from Sentry's library at 8.39.0 (Android 8.67.0). They were not compared with a real report. A debug build and Nuqta Dev send none of it (#217).

## The two kinds of report

| Part                                  | From the app code                                                       | From the Android side                         |
| ------------------------------------- | ----------------------------------------------------------------------- | --------------------------------------------- |
| Error kind and position               | Yes                                                                     | Yes                                           |
| Error text                            | Phones, emails and long numbers replaced. Names and short numbers stay  | **As it is**                                  |
| Version, build, quick update's id     | Yes                                                                     | Version and build; the update's id isn't checked |
| `scope`, the area                     | On handled failures                                                     | No                                            |
| User field                            | Removed                                                                 | The phone's id                                |
| Extra data, request details           | Removed                                                                 | As the library sets them                      |
| Phone, system, app, language settings | Yes, with the phone's id, battery, storage and more (FR-010)            | Yes                                           |
| Any other group of facts              | Removed                                                                 | As the library sets them                      |
| Trail                                 | Without data or taps, and its text cleaned                              | App code's entries clean. Android's own as they are |
| Internet address                      | Sentry is told not to work it out                                       | Seen with the connection                      |

Installs without update 1.2.0.1 also have taps in the trail (Finding 2).

## Placeholders

| In the text                                                                     | Becomes    |
| ------------------------------------------------------------------------------- | ---------- |
| An email address                                                                | `[email]`  |
| A number that starts like a phone number, with spaces, dashes, dots or brackets | `[phone]`  |
| Six digits or more together, or nine or more with spaces or dashes              | `[number]` |

Arabic and Persian digits become Western ones first. Nothing else is replaced: "Amal 5000" stays.

## The "app opened" signal

The phone's id, the version, the start time, the duration, the number of errors, and how the visit ended. Sent by the Android side.

## Never sent

- Screenshots, recordings, performance traces or logs.
- The notebook, a backup, a Google token or the Android ID itself.

The app puts nothing from the notebook in a report. No check in the code can prove that an error text made by Android or a library never does (Finding 5).

## Source maps

| For          | Uploaded by                                    | Needs                                       | Without it                                |
| ------------ | ---------------------------------------------- | ------------------------------------------- | ----------------------------------------- |
| APK          | Sentry's plugin, in the build on Expo's service | `SENTRY_AUTH_TOKEN` on Expo                 | Not tried                                 |
| Quick update | The last step of `ota-update.yml`              | `SENTRY_AUTH_TOKEN` in GitHub's secrets     | A warning, and the update still goes out  |
| Nuqta Dev    | Nobody, in a release build                     | Nothing                                     | —                                         |

The Android code's own map isn't uploaded (Finding 6).
