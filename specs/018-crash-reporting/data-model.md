# Data Model: Crash reporting

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** Reporting adds no table and no column to the notebook, and doesn't read it. What leaves the phone is in [contracts/sentry-report.md](contracts/sentry-report.md).

## Kept on the phone

| What                    | Where                                | Set                              | Removed                                                        |
| ----------------------- | ------------------------------------ | -------------------------------- | -------------------------------------------------------------- |
| The phone's id          | App's private files, `INSTALLATION`  | At every start, before Sentry    | On uninstall. The next install writes the same one             |
| Reports waiting         | App's cache, `sentry/`. At most 30   | When a report is made            | When sent, or by "Delete account" (#217)                        |
| Trail                   | In memory, at most 100 entries, with a copy on the Android side | As things happen | When the app closes, unless a crash report carries it |

"Delete account" doesn't change the id.

## The phone's id

| Rule       | Value                                                                                            |
| ---------- | ------------------------------------------------------------------------------------------------ |
| Made from  | SHA-256 of `com.nuqta.app:device:` followed by the Android ID, first 32 hexadecimal characters   |
| Same after | A reinstall, an update, "Delete account"                                                         |
| New after  | A factory reset, for another Android user, or with another signing key                           |
| Fallback   | Sentry's own random id, when there is no Android ID                                              |

Nuqta Dev is signed with another key, so it has another id on the same phone.

## Visit

Sentry's Android side keeps one visit at a time.

| State   | Starts when                                                           | Ends when                                     |
| ------- | --------------------------------------------------------------------- | --------------------------------------------- |
| Open    | The app opens, or returns after 30 seconds or more away                | The app has been away for 30 seconds, or stops |
| Ended   | The visit closed normally                                             | It is sent                                    |
| Crashed | The app stopped on an error                                           | It is sent, at the latest at the next start   |

## Areas that report

The tag `scope` on a report names where a handled failure came from. Errors that nothing handled have none.

| Scope             | What failed                                              | Left out                             | Where                             |
| ----------------- | -------------------------------------------------------- | ------------------------------------ | --------------------------------- |
| `render`          | Drawing a screen                                         | Nothing                              | `ErrorScreen.tsx`                 |
| `store-gate`      | Opening the notebook                                     | Newer version, phone full            | `useStoreGate.ts`                 |
| `store`           | Reading or saving a person, occasion or transaction      | Phone full                           | The three repositories            |
| `start`           | Passing the start screen                                 | Nothing                              | `start.tsx`                       |
| `store-copy`      | Saving a copy of a damaged notebook                      | Nothing                              | `RecoveryActions.tsx`             |
| `backup`          | A backup, restore or merge, and records a merge skipped  | Every failure with its own message   | `backupService.ts`                |
| `auto-backup`     | An automatic backup that broke outside the service       | Nothing                              | `useBackup.ts`                    |
| `backup-keystore` | Android's secure storage, once per run for each kind     | Nothing                              | `deviceState.ts`                  |
| `whats-new`       | The "What's new" mark                                    | Nothing                              | `whatsNew.ts`                     |
| `apk-update`      | An APK with a wrong, missing or malformed hash           | No connection                        | `apkUpdate.ts`                    |

Import and export have no scope on this branch (Finding 7). #212 adds `sheet-import` and #213 adds `sheet-export`.
