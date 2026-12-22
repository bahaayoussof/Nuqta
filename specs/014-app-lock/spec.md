# Feature Specification: App Lock

**Feature Branch**: `feature/014-app-lock`

**Created**: 2026-12-22

**Status**: Implemented, waiting on the owner's phone test (targets `release/1.0.2`)

**Input**: Owner (2026-12-22): "قفل البصمة أو pin code أو face id" — lock Nuqta with the fingerprint,
a PIN code or Face ID.

## Decisions

- **One lock: the phone's own.** Nuqta is Android only, so "Face ID" is the phone's face unlock.
  The prompt is Android's BiometricPrompt (expo-local-authentication): fingerprint or face where
  the phone has them (class 2 or 3), and the phone's own PIN, pattern or password always as the
  way around them. There is no separate Nuqta PIN: nothing new to remember, no PIN to forget and
  lose the notebook over, and no secret stored by the app. The app never sees a fingerprint, face
  or PIN; the system answers only yes or no. A separate in-app PIN is a possible follow-up.
- **Off by default**, per phone (AsyncStorage `nuqta.appLock`), not in the backup, kept after
  Delete account like the language and appearance.
- **Turning it on or off asks for the phone's lock first.** On: nobody turns on a lock they cannot
  open. Off: whoever holds an already-open app cannot quietly remove it. The switch shows the saved
  choice only; it flips once the phone said yes.
- **When it locks**: every cold start, and coming back after 30 seconds or more away
  (`RELOCK_AFTER_MS`). A shorter trip (a support photo, Google's consent screen, a quick look at
  another app) only covers the screen while away, so the first frame back shows no amounts (Recent
  apps usually too, but Android may take its picture before the cover draws), then opens again
  without asking.
- **Open speed**: the choice is read with the language and appearance before the first screen
  draws (one extra AsyncStorage read in parallel). The screens mount under the lock screen, so the
  store opens while the prompt is up; nothing waits for the unlock.

## Behaviour

- Settings → الخصوصية / Privacy: first row "قفل التطبيق / App lock" with a switch.
- Phone without any screen lock: the switch stays off and a line under the card says to set one
  in the phone's settings first. If the phone's screen lock is removed later while the app lock is
  on, the app opens without asking (there is nothing to check; it never stays shut for good).
- Lock screen: lock icon, "نُقْطَة مقفول", how to open it, and an "افتح" button. The prompt
  opens by itself on the lock screen; cancelling it leaves the lock screen, and the button asks
  again. Too many wrong tries: a line says to wait and try again.
- Back on the lock screen leaves the app; it never reaches the screen underneath.
- Sheets and tours are their own native windows above the app, so each draws the lock screen
  inside itself too (`LockCover`), and Back does not close a sheet under the lock.
- The prompt's own PIN screen pauses the app; that pause is not a trip away and never asks again.

## Tests

- `tests/unit/appLock/appLock.test.ts`: stored choice, screen-lock check, every prompt answer.
- `tests/integration/appLock/app-lock-gate.test.tsx`: cold start, cancel, lockout, no screen
  lock, short and long trips, the prompt's own pause, Back.
- `tests/integration/settings/settings-screen.test.tsx`: the switch on, off, cancelled, and no
  screen lock.

## Native change

Adds `expo-local-authentication` (native module): a new debug build is needed, and no OTA can
bring this to 1.0.1. `androidx.biometric` is already in the APK through expo-secure-store, so the
size grows only by the module's own few classes.
