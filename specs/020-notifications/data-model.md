# Data Model: Notifications

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

Nothing here is in the notebook or in a backup.

## The choices

One entry, `nuqta.notifications`, in the phone's small storage (`src/services/notifications/notificationPrefs.ts`). Missing or unreadable means the defaults.

| Field               | Type           | Default | Meaning                                                                      |
| ------------------- | -------------- | ------- | ---------------------------------------------------------------------------- |
| `enabled`           | yes or no      | no      | The user wants notifications. It doesn't say that Android allows them        |
| `asked`             | yes or no      | no      | The sheet was answered, or the switch was used                               |
| `lastUpdateVersion` | text or none   | none    | The last version announced, by a notification or by Home                     |
| `unsavedSince`      | time or none   | none    | When the app first saw a change that Drive doesn't have. Kept even while notifications are off |

Changes are saved one after another, so two quick ones don't undo each other.

## What the switch shows

| The choice | Android's permission | Status    | Switch | Notifications |
| ---------- | -------------------- | --------- | ------ | ------------- |
| on         | allowed              | `on`      | on     | sent          |
| off        | allowed              | `off`     | off    | none          |
| any        | can still be asked   | `off`     | off    | none          |
| any        | can't be asked again | `blocked` | off    | none          |

## Booked reminders

Android holds them, with a copy kept by the library so that they survive a restart.

| Part    | Value                                                            |
| ------- | ---------------------------------------------------------------- |
| Id      | `backup-reminder-1` to `backup-reminder-8`                       |
| Time    | `unsavedSince` + 7, 14, 21… days; only times still to come       |
| Text    | Fixed when booked. See [contracts/notification-content.md](contracts/notification-content.md) |
| Channel | `backup`                                                         |

**Which text**:

1. No account linked, and the link wasn't lost → "only on this phone".
2. The link was lost, or the last backup failed → "didn't go through".
3. Otherwise → "Tap to back them up".

## The life of `unsavedSince`

| Event                                                          | After it                              |
| -------------------------------------------------------------- | ------------------------------------- |
| The app first sees a change that Drive doesn't have            | The time it was seen                  |
| More changes                                                   | Same                                  |
| The app sees that nothing is waiting                           | None; the reminders are cancelled     |
| The app can't tell, or the notebook is closed                  | None; the reminders are cancelled (Finding 4) |
| Sign-out from Google                                           | Kept, or set at the next look         |
| "Delete account"                                               | None; the reminders stay (Finding 1)  |

## The daily check

One task, `nuqta-update-check`, held by Android. It is registered while the status is `on`, and removed at the next look otherwise. "Delete account" doesn't remove it, but it then stops at its first step because the choice is off.
