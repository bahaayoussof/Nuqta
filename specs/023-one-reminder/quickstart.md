# Quickstart: checking that there is one reminder

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

## Automated tests

```sh
npx jest tests/unit/notifications tests/integration/settings/notifications
```

Expected: every test passes. Android is simulated, so they prove the ids and the TypeScript side, not what Android shows.

## On an emulator, then on a phone

Use sample data only. In `.env.local`, then `npm run android` (a native build) and `npx expo start -c`:

```sh
EXPO_PUBLIC_BACKUP_REMINDER_MINUTES=1      # each 7 days becomes a minute
```

Keep the screen on: a sleeping phone holds reminders back.

1. **Closed and offline** (SC-001, SC-002): link an account, turn on airplane mode, add a transaction, leave the app and swipe it out of the recent apps. Expected: after each minute one reminder, "7 days", "14 days", up to "56 days", and never two.
2. **Swiped away**: swipe the reminder away. Expected: the next one shows alone.
3. **App open**: stay in the app for two reminders. Expected: one in the list.
4. **A tap**: tap it with the app closed. Expected: the account and backup screen, once.
5. **With "new version"**: add `EXPO_PUBLIC_TEST_UPDATE_NOTIFICATION=1` and a connection. Expected: that one and one reminder, side by side.
6. **Removing**: with one on screen, back up; again with the switch; again with "Delete account". Expected: it goes, and no other comes.
7. **A restart**: book, restart the phone, don't open the app. Expected: the next one comes, and then replaces itself.
8. **Update over the earlier version** (SC-003, SC-004): install a build from `6072263` with the setting at 5 minutes, leave the app, and wait for two reminders side by side. Install the new build over it, and don't open it. Expected: the next reminder leaves one on screen. Then open the app, back up, wait two minutes, add a change and leave. Without the backup the new times would be the same as the old ones, and this would prove nothing. Expected: reminders come only at the new times, two minutes or more after the old ones.

On an emulator, `adb shell dumpsys notification --noredact` lists what is on screen, and `adb shell dumpsys alarm` lists what is booked. Count with them, not by eye.

## Before the release

- The release APK, and not only the debug one, shows one reminder: a release build shortens and renames code.
- SC-005: the runtime of this branch differs from the one of 1.2.0 (`npx expo-updates runtimeversion:resolve --platform android`).
