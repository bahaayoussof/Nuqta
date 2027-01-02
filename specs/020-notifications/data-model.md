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
| `unsavedSince`      | time or none   | none    | When the app first saw a change that Drive doesn't have, or the sign-out if it came later. Kept even while notifications are off |
| `linked`            | yes, no or none | none   | Whether a Google account was linked at the last look. None on a phone that comes from 1.2.0, until the first look |
| `plannedFrom`       | time or none   | none    | The app's last look at the reminders. The 8 that come with the app closed are the 8 after it. None as for `linked`; the daily check then counts from `unsavedSince` |

Changes are saved one after another, so two quick ones don't undo each other.

## What the switch shows

| The choice | Android's permission | Status    | Switch | Notifications |
| ---------- | -------------------- | --------- | ------ | ------------- |
| on         | allowed              | `on`      | on     | sent          |
| off        | allowed              | `off`     | off    | none          |
| any        | can still be asked   | `off`     | off    | none          |
| any        | can't be asked again | `blocked` | off    | none          |

## The booked reminder

At most one. Android holds it, with a copy kept by the library so that it survives a restart.

| Part    | Value                                                            |
| ------- | ---------------------------------------------------------------- |
| Id      | The id of the reminder on screen, or `backup-reminder-1`. 1.2.0 booked eight, `backup-reminder-1` to `-8`, so a phone that updates can have another of them on screen |
| Time    | 20:00 local, on the day `unsavedSince` + 7, 14, 21… days: the first still to come, among the 8 after `plannedFrom`. With no account linked: + 7, 14, 21, 51, 81… days |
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
| The app sees that nothing is waiting                           | None; the booked reminder is cancelled, and the one on screen goes |
| The app can't tell, or the notebook is closed                  | Same, and so are the reminders        |
| Sign-out from Google                                           | The time it was noticed               |
| Linking an account                                             | Same, until a backup takes the changes |
| "Delete account"                                               | None; nothing stays booked or on screen |

## The daily check

One task, `nuqta-update-check`, held by Android. It is registered while the status is `on`, and removed at the next look otherwise. "Delete account" removes it too. Before it looks for a version, it books the next reminder, if the last one has come and nothing is booked.
