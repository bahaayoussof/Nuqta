# Quickstart: checking notifications

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive**, and brought up to #222. A guide for checking that the feature works. It is not a record of a test. What is known about phone tests is in [tasks.md](tasks.md).

## Automated tests

```sh
npx jest tests/unit/notifications tests/integration/settings/notifications tests/integration/home/update-sheet tests/unit/startup/afterHome
```

Expected: every test passes. Android is simulated, so no test shows that a reminder really comes, or comes after a restart.

## Without a phone

1. **The texts**: read `notifications` in both `settings.json` files against [contracts/notification-content.md](contracts/notification-content.md). Expected: only days, a version and a size are filled in.

## On a real phone

Use Android 13 or later, and sample people and amounts only. Steps 2 to 7 use Nuqta Dev (`npm run android`), a debug build, with two settings in `.env.local` that release builds ignore. After a change, start with `npx expo start -c`.

```sh
EXPO_PUBLIC_BACKUP_REMINDER_MINUTES=5      # each 7 days becomes 5 minutes, with no waiting for 20:00
EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION=1     # the newest release always looks new
```

2. **Asking**: on a fresh install, add a transaction. Expected: the sheet shows. Tap "Not now": it closes, Android asks nothing, and another transaction doesn't bring it back.
3. **Refusing and allowing**: turn on the switch in Settings and refuse. Expected: the switch goes back to off, and Android's settings don't open. Turn it on again and allow. Expected: it stays on. (Refused twice, Android can't ask again: the settings open only on the next tap.)
4. **A reminder**: with no Google account linked, leave the app and lock the phone. Expected: within about 5 minutes, or a little later, "Your notebook is only on this phone", and no name or amount on the lock screen. The fourth comes after about 21 minutes instead of 5: that is the monthly step. Then back up with an account linked. Expected: the reminder on screen goes, and no other comes.
   **Never two**: with a connection, leave the app closed and the reminder on screen for about 15 minutes. Expected: a later reminder takes its place, and there is never a second one beside it. With this setting the daily check runs about every minute, and Android can hold it back, so some reminders can be skipped here. If notifications were already on before the setting was added, turn the switch off and on once.
5. **A phone restart**: with reminders booked, restart the phone and don't open the app. Expected: the next reminder still comes. One that was due while the phone was off is lost.
6. **A new version**: with a connection, leave the app. Expected: one notification with the newest version and its size, and no second one the next time. To see it again, clear the app's data.
7. **Taps and language**: tap each one with the app closed, and again with it open. Expected: a reminder opens the account and backup screen, and a new version opens Home. Home offers nothing in a debug build. Back leaves the screen once. With a half-typed form open, tap a new version: the form is still there. Then change the language and leave the app. Expected: the next reminder, and the two names in Android's settings, are in the new language.

8. **"Delete account"**: with reminders booked and one on screen, delete the account. Expected: the one on screen goes, and none comes after it.

What only a released APK can show is the daily check by itself, and reminders at 20:00: with the switch on and a newer version published, leave the app closed for a day or more. With changes that aren't on Drive, leave it closed for two weeks, with the first reminder left on screen: on day 14 the second takes its place.
