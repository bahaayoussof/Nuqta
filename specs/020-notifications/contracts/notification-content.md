# Contract: what a notification holds

**Date**: 2027-01-02 | **Plan**: [../plan.md](../plan.md)

Everything here can show on a locked phone. The texts are in `src/i18n/locales/{ar,en}/settings.json`, under `notifications`.

## The notifications

| Id                       | Channel   | Title                                                             | Text                                                     | Filled in            | `target` |
| ------------------------ | --------- | ----------------------------------------------------------------- | -------------------------------------------------------- | -------------------- | -------- |
| `backup-reminder-1` (up to `8` from 1.2.0) | `backup`  | `backup.unlinkedTitle`, or `backup.daysTitle` in its count form   | `backup.unlinkedBody`, `failingBody` or `pendingBody`    | Number of days       | `backup` |
| `update-<version>`       | `updates` | `update.title`                                                    | `update.body`, or `update.bodyNoSize`                    | Version, size in MB  | `home`   |

- The days are a multiple of 7. With no account linked no number shows, so the monthly ones say the same as the weekly ones.
- The size is rounded up, and left out when unknown.
- `target` is the only hidden value.
- There is never more than one reminder on screen: the next one has the same id, and takes its place.

## Never in a notification

A name, a phone number, an amount, a note, an occasion, the Google account, or an error's text. A change that adds one breaks FR-019 and constitution Principle IV.

## How they show

| Point             | Today                                                                     |
| ----------------- | ------------------------------------------------------------------------- |
| Importance        | Android's default for both channels: with a sound, unless the user changes it |
| While Nuqta is open | Shows, without a sound                                                  |
| Badge             | None asked for                                                            |
| Lock screen       | Nothing set: the phone's own settings decide                              |
| Icon and colour   | `assets/images/notification-icon.png`, `#16A34A`                          |
| Vibration         | The app doesn't have the permission (`app.json`)                          |

## What a tap opens

| `target`      | Screen                                                         |
| ------------- | -------------------------------------------------------------- |
| `backup`      | Account and backup, once                                       |
| `home`        | The Home that is open, with a new check for the version. Over a form, only the check |
| anything else | The app opens, and nothing more                                |
