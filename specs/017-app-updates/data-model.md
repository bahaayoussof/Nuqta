# Data Model: App updates

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** Updates add no table and no column to the notebook, and don't read it. What the outside services must provide is in [contracts/published-update.md](contracts/published-update.md).

## Quick update, in memory

`useAppUpdate` in `appUpdate.ts`. It starts again with the app.

| State         | Meaning                              | Goes to                                                                                                                                                                                         |
| ------------- | ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `idle`        | Nothing to show                      | `large` or `downloading`, after a check finds an update                                                                                                                                         |
| `large`       | Waits for a tap                      | `downloading`, on a tap or once on Wi-Fi                                                                                                                                                        |
| `downloading` | Coming in                            | `ready`; `idle` when there was nothing newer after all; `failed`                                                                                                                                |
| `ready`       | Applied on leaving, or at next start | The app restarts                                                                                                                                                                                |
| `failed`      | Offers "Try again"                   | `downloading` or `large`, if the check still finds it; `ready`, if the late download arrives. `idle`, if the server answers that there is nothing newer; it stays when the check gets no answer |

It also keeps the time of the last check, whether that check got an answer, the size of an update that waits, and whether the user asked for it.

## New version, in memory

`useApkUpdate` in `apkUpdate.ts`. It starts again with the app, but a finished or running download is found again.

| State         | Meaning                       | Goes to                                                                                                                         |
| ------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `idle`        | Nothing newer, or not checked | `available`; `downloaded` or `downloading` when an earlier download is found                                                    |
| `available`   | Offered                       | `downloading`, on a tap                                                                                                         |
| `downloading` | Coming in, with a percent     | `downloaded`, `failed`                                                                                                          |
| `downloaded`  | Waits for the install         | `installing`; `failed`, when the hash check or the permission fails                                                             |
| `installing`  | Android is working            | Android closes the app; `downloaded`, when Android's question is kept for later; `failed`, also after 10 seconds with no answer |
| `failed`      | Offers "Try again"            | `downloading`, or `downloaded` when only the install failed                                                                     |

It also keeps the release (version, link, size, hash link), which step failed, and whether it waits for the permission or for Android's question.

In 1.0.0, which has no native module, `available` opens the browser and goes back to `idle`.

## Kept on the phone

| What                   | Where                                      | Set                                                   | Removed                                    |
| ---------------------- | ------------------------------------------ | ----------------------------------------------------- | ------------------------------------------ |
| Last version seen      | AsyncStorage, `nuqta.lastSeenVersion`      | On the start screen, and when "What's new" closes     | By "Delete account"; then set again        |
| Last version announced | AsyncStorage, inside `nuqta.notifications` | When a notification is posted or a version is offered | By "Delete account"                        |
| Downloaded APK         | App cache, `nuqta-<version>.apk`           | When the download ends                                | When a newer one is in, or when up to date |
| APK on its way         | Android's DownloadManager                  | When Android downloads it                             | When done, failed or up to date            |
| Quick update           | Managed by `expo-updates`                  | When downloaded                                       | By `expo-updates`, or by "Clear data"      |

## Version numbers

- **Installed version**: read from the APK itself. A quick update doesn't change it.
- **Update number**: the version and a count, such as 1.2.0.1. The count in the repository is always 0. With no quick update running, the version is shown alone.
- **Order**: three numbers, compared one by one as numbers. Anything else isn't a version.
