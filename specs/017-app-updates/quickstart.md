# Quickstart: checking app updates

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** A guide for checking that the shipped feature works. It is not a record of a test. What is known about phone tests is in [tasks.md](tasks.md).

## Automated tests

```sh
npx jest tests/unit/updates tests/integration/home/apk tests/integration/home/update-sheet tests/integration/settings/about-update tests/integration/settings/update-row tests/integration/start/whats-new
```

Expected: every test passes. Expo, GitHub and Android are simulated.

## On a phone: a quick update

Needs a released APK, not a debug build or Nuqta Dev. Publishing reaches real users, so do this with an update that is going out anyway.

1. **Publish**: run the "OTA update" workflow from `master`. Expected: it waits for the owner's approval before doing anything.
2. **On Wi-Fi**: open the app and wait a minute. Expected: no sheet. Settings shows "Update ready".
3. **From a form**: open a new transaction, leave the app and come back. Expected: the form is still there.
4. **From a tab**: go to Home, leave and come back. Expected: About shows the new number.
5. **On mobile data, over 10 MB**: Expected: Home offers it with its size. This needs an update that big.

## On a phone: a new version

Needs an older release installed and a newer one published.

6. **Offer and install**: open Home and tap "Update". Expected: a percent, then the setting that allows Nuqta to install apps (the first time), then the install. The notebook is the same afterwards, and "What's new" shows once.
7. **Close the sheet while it downloads**, on Android 12 or later with the permission given, then leave from a tab. Expected: the new version is installed.
8. **No connection**: tap "Check for update" in Settings. Expected: "Couldn't check. Check your internet."

## Before the next release

9. **From 1.2.0 to the new version** (spec, Open question 1): steps 6 and 7 on Android 12 or later, and step 6 on Android 8 to 11. Close the app in the middle of the download and open it again. Expected: the download goes on and the version installs.

   The app reads only published releases of the real repository, so this can't be tried on a draft. To try it before publishing, use a test build that reads releases from another repository. Otherwise, try it right after publishing.

## Fixed in #211, not tried on a phone

These need a released APK, because updates are off in debug builds and in Nuqta Dev:

- **Finding 3**: refuse the install on Android 8 to 11, then close and open the app. Android's install screen doesn't open by itself; the "Update available" sheet offers it.
- **Finding 5**: open the app with no connection, connect, and come back within the hour. A quick update is looked for.
