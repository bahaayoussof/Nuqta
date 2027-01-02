# Quickstart: checking notifications

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** A guide for checking that the shipped feature works. It is not a record of a test. What is known about phone tests is in [tasks.md](tasks.md).

## Automated tests

```sh
npx jest tests/integration/settings/notifications tests/integration/home/update-sheet tests/unit/startup/afterHome
```

Expected: every test passes. Android is simulated, and no test covers a reminder, the daily check or a tap (Finding 7).

## Without a phone

1. **The texts**: read `notifications` in both `settings.json` files against [contracts/notification-content.md](contracts/notification-content.md). Expected: only days, a version and a size are filled in.

## On a real phone

Use Android 13 or later, and sample people and amounts only. Steps 2 to 7 use Nuqta Dev (`npm run android`), a debug build, with two settings in `.env.local` that release builds ignore. After a change, start with `npx expo start -c`.

```sh
EXPO_PUBLIC_BACKUP_REMINDER_MINUTES=5      # each 7 days becomes 5 minutes
EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION=1     # the newest release always looks new
```

2. **Asking**: on a fresh install, add a transaction. Expected: the sheet shows. Tap "Not now": it closes, Android asks nothing, and another transaction doesn't bring it back.
3. **Refusing and allowing**: turn on the switch in Settings and refuse. Expected: the switch goes back to off. Turn it on again and allow. Expected: it stays on.
4. **A reminder**: with no Google account linked, leave the app and lock the phone. Expected: within about 5 minutes, or a little later, "Your notebook is only on this phone", and no name or amount on the lock screen.
5. **A phone restart**: with reminders booked, restart the phone and don't open the app. Expected: the next reminder still comes. One that was due while the phone was off is lost.
6. **A new version**: with a connection, leave the app. Expected: one notification with the newest version and its size, and no second one the next time. To see it again, clear the app's data.
7. **Taps and language**: tap each one with the app closed, and again with it open. Expected: a reminder opens the account and backup screen, and a new version opens Home. Home offers nothing in a debug build. Then change the language and leave the app. Expected: the next reminder, and the two names in Android's settings, are in the new language.

What only a released APK can show is the daily check by itself: with the switch on and a newer version published, leave the app closed for a day or more.

## Known problems

Today these end badly (spec, [Findings](spec.md#findings)):

- **Finding 1**: with reminders booked, use "Delete account" and wait. They still come.
- **Finding 2**: let three reminders come without opening the app. All three stay, even after a backup.
- **Finding 3**: refuse Android's prompt twice. Android's settings open after the second.
- **Finding 6**: with the account and backup screen open, tap a reminder. Back shows the same screen again.
