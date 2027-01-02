# Research: One backup reminder on screen

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

Read in the source of `expo-notifications` 58.1.12 in `node_modules`, and of the Expo build plugin. Nothing was run on a device yet.

## 1. Where to make two into one

- **Decision**: A subclass of the library's receiver, `NotificationsService`, that replaces only its last step, `presentNotification`. It shows each backup reminder under one shared id.
- **Rationale**:
  - Android replaces a notification with one that has the same tag and number. The library uses the id as the tag and always 0 as the number (`ExpoPresentationDelegate.kt`). So one shared id is enough, and the replacing is Android's own, in one step.
  - The eight bookings keep their own ids until then, so all eight can be held, each with its text and time.
  - Every way a notification shows goes through this step: app closed, in the background or open (`ExpoHandlingDelegate.kt`, `SingleNotificationHandlerTask.java`).
  - The library supports it: it sends its events to the first receiver that handles them, its own has priority -1, the class and the method that gives the delegate are open, and its changelog names a receiver that subclasses `NotificationsService` as the way to do this (#10558).
- **Alternatives considered**:
  - **Removing the old one as the new one comes**: two late ones that come together could each miss the other.
  - **Our own alarms and our own notification**: we would have to rebuild restarts, app updates, taps and languages.
  - **Changing the library's files**: lost or broken at each upgrade.
  - **TypeScript only**: the library runs none of it when a booked reminder comes with the app closed. Booking only the next one misses reminders (tried in #222, `bfbe59e`, and taken back).
  - **A server that sends them**: needs a connection, and is out of scope (constitution, Principle IX).

## 2. Compiling against the library

- **Decision**: `compileOnly "host.exp.exponent:expo.modules.notifications:<version>"`, with the version read from the library's own `package.json`.
- **Rationale**: Expo uses the library already built, so there is no Gradle project to point at. Its bundled repository is added to every project in the build (`SettingsManager.kt`, `useExpoModules`). The app already holds the library, so the module needs it only to compile.
- **Alternatives considered**: Building the library from source, which makes every build slower and changes how the app is built for one class.
- **To confirm**: by the first build.

## 3. How our receiver comes first

- **Decision**: Declared in the module's manifest for the library's event only, with the default priority 0, and not exported.
- **Rationale**: The library looks for receivers of that event inside the app and takes the first. Android orders them by priority, and the library's is -1. The library's own receiver stays, and goes on hearing about a phone restart and an app update.

## 4. A phone that updates from an earlier version

- **Decision**: New booking ids, `backup-reminder-ahead-1` to `-8`. The old ones are cancelled the first time the app books, and are treated as backup reminders wherever they still come.
- **Rationale**: Android ties an alarm to the receiver that was set when it was booked. The earlier version's alarms point to the library's receiver, and ours can't cancel them. Android is expected to keep them across an update. If the same ids were booked again, such an alarm could go off at its old time and find the new booking under its id: a reminder on the wrong day. With new ids it finds nothing, and the library does nothing (`triggerNotification`, which removes an id that has no booking).
- **Before the app is opened**: the library books again after an update, now for our receiver, so the same reminder can go off twice in the same minute. Both show under the shared id, so one is on screen. It can sound twice.
- **On screen from before**: each time a reminder comes, the eight old ids are removed from the screen. Opening the app removes them too, as today.
- **Alternatives considered**: Keeping the ids and cancelling the old alarms from native code when the app is updated. It copies how the library names its alarms inside, and fails silently if that changes.
- **To confirm**: on an emulator, by installing over a build from before this feature.

## 5. Sharing the ids between the two sides

- **Decision**: Written once in Kotlin and once in TypeScript, with a test that reads both files and compares.
- **Rationale**: The shared id must be known with no TypeScript running. A test is smaller than a build step.
- **Alternatives considered**: Sending the shared id inside each booking. It would add a hidden value to the notification, which spec 020's contract keeps to one.

## 6. Testing the native side

- **Decision**: On an emulator and then a phone, with the debug setting that makes 7 days a minute, in airplane mode.
- **Rationale**: What matters is Android's behaviour. A Kotlin test would simulate exactly that part, and its runner is a new library.
