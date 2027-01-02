# Implementation Plan: One backup reminder on screen

**Branch**: `feature/023-one-reminder` | **Date**: 2027-01-02 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/023-one-reminder/spec.md`

## Summary

The app goes on booking eight reminders ahead, each with its own id, time and text. What changes is the last step, when Android shows one. A small native module of ours takes over that step from the notification library and shows every backup reminder under **one** shared id. Android itself then puts a new one in the place of the old one. No app code in TypeScript runs, and nothing needs a connection.

The library is made for this: it calls the first receiver in the app that handles its events, gives its own a low priority, and names subclassing it as the way to change how a notification is shown ([research.md](research.md), 1).

## Technical Context

**Language/Version**: Kotlin (the version the Expo build uses), TypeScript ~6.0, React Native 0.88.2, Expo SDK 58

**Primary Dependencies**: `expo-notifications` 58.1.12, already in the app. No new library.

**Storage**: None. The library keeps the booked reminders, as today.

**Testing**: Jest for the TypeScript side and for the ids that both sides share. The native side is checked on an emulator and a phone ([quickstart.md](quickstart.md)): Jest can't run Kotlin, and a Kotlin test runner would be a new library.

**Target Platform**: Android 7 and later

**Project Type**: Mobile app with local native modules (`modules/`)

**Performance Goals**: None. The work is one comparison when a notification shows.

**Constraints**: App closed and offline; no new permission; no change to times, texts or cadence; a new APK only.

**Scale/Scope**: One new module of four small files (about 40 lines of Kotlin), two TypeScript files changed

## Constitution Check

_Checked before the research and again after the design, against constitution 2.2.0. Same result._

| Principle               | Status         | Notes                                                                                          |
| ----------------------- | -------------- | ---------------------------------------------------------------------------------------------- |
| I. Spec-Driven          | Met            | No code before the owner approves these documents.                                             |
| II. Simplicity          | Met            | One step is replaced. Booking, restarts and taps stay with the library.                        |
| III. Domain Correctness | Not applicable | No money and no records.                                                                       |
| IV. Security            | Met            | Nothing new is stored, sent or shown. The receiver isn't open to other apps.                   |
| V. Design System        | Not applicable | No screen changes.                                                                             |
| VI. Arabic/RTL          | Met            | No new words.                                                                                  |
| VII. Tests              | Met            | The required kinds don't apply. The TypeScript side is tested, and the native side is checked on a device. |
| VIII. Boundaries        | Met            | The ids stay in `src/services/notifications/`; the native side only shows.                     |
| IX. Scope               | Met            | Still local notifications with no push (ADR-032).                                              |
| X. Agent Safety         | Met            | One new module; nothing else is refactored.                                                    |

## Project Structure

### Documentation (this feature)

```text
specs/023-one-reminder/
├── spec.md
├── plan.md                       # this file
├── research.md
├── data-model.md                 # the ids
├── contracts/reminder-ids.md     # what the two sides agree on
├── quickstart.md                 # how to check it
├── checklists/requirements.md
└── tasks.md
```

### Source Code (repository root)

```text
modules/backup-reminder/                                    # new
├── package.json
├── expo-module.config.json
└── android/
    ├── build.gradle                                        # compiles against the library in the app
    └── src/main/
        ├── AndroidManifest.xml                             # our receiver, before the library's
        └── java/expo/modules/nuqtabackupreminder/NuqtaNotificationsService.kt

src/services/notifications/backupReminder.ts                # the new booking ids
src/services/notifications/bookings.ts                      # knows the shared id and the old ones

tests/mocks/notifications.ts                                # the simulated Android shows as ours does
tests/unit/notifications/reminders.test.ts
tests/unit/notifications/backupReminder.test.ts
tests/unit/notifications/nativeIds.test.ts                  # new: both sides hold the same ids

specs/decisions.md                                          # ADR-034
specs/020-notifications/                                    # KI-001 closed
```

**Structure Decision**: A local module in `modules/`, like the four already there. `android/` is generated, so nothing is written in it.

## How it works

**Booking** (TypeScript, as today): eight reminders with eight ids, `backup-reminder-ahead-1` to `-8`.

**A reminder comes, app closed**: Android's alarm wakes the receiver, with no TypeScript → the library reads the booked text → our subclass sees a backup reminder → removes what 1.2.0 left under its old ids → hands it to the library under the shared id `backup-reminder` → Android replaces the one on screen.

**A reminder comes, app open**: the library asks TypeScript how to show it, as today, and then goes through the same last step.

**Anything else**, such as "new version": our subclass passes it on untouched.

**Removing** (TypeScript, as today): "what is on screen" now has the shared id, and the eight old ones for a phone that has just updated.

**A phone that updates**: see [research.md](research.md), 4.

## Release

- `modules/` is native, so the runtime changes. An update published from a branch with this module reaches only APKs built with it. The OTA workflow stops before publishing when no finished APK has that runtime.
- **Merge this only when the next APK is being prepared.** From then on, a quick update for 1.2.0 would need a branch without it.
- No version is changed here: that is the release's own step.

## Risks

| Risk | How it is handled |
| ---- | ----------------- |
| The module doesn't compile against the library, which Expo ships already built | The first task builds it, before anything else. The library's bundled repository is open to every module (research.md, 2) |
| A later version of the library changes the step we replace | The Kotlin `override` stops compiling if its shape changes. The quickstart is run again on each upgrade. The version is read from the app, not written twice |
| Our receiver isn't the one called | Seen at once in the quickstart: two reminders would show |
| Bookings made by the earlier version | New ids, and a check of an update over the earlier build (research.md, 4) |

## Complexity Tracking

No violation to explain.
