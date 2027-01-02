# Feature Specification: Crash reporting

**Feature Branch**: `feature/018-crash-reporting` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive)

**Input**: User description: "Write a retroactive spec for crash reporting (Sentry): what is sent and when, what is removed before sending, the install id, what the in-app privacy policy says about it, and the source map upload."

> **Retroactive spec.** The feature was built and released before this document. It describes what `master` does at commit `9a93a26` (app version 1.2.0). Reasons are given only where a commit, a pull request or a code comment states them. The owner's answers of 2027-01-02 are in [Clarifications](#clarifications), and what is still unconfirmed or undecided is in [Open questions](#open-questions). Bugs and gaps are in [Findings](#findings). Findings 3, 4, 8 and 9 were fixed afterwards in #217, and the requirements below include those fixes.

## Context

Nuqta has no server, so a crash on someone's phone would otherwise stay unknown. The app sends a technical report to Sentry, an error-tracking service, in its EU region. It also tells Sentry each time the app is opened, so the owner knows how many phones run each version and how many of them crashed.

The notebook holds names, phone numbers, notes and money about people who never agreed to be in it. Most of this feature is therefore about what must not be sent.

Reports come from two places, and the difference matters below:

- **App code** (JavaScript): errors in Nuqta's own code. The app cleans these reports before they leave.
- **Android side** (native): crashes and freezes outside the app code, and the "app opened" signal. Sentry's Android library sends these itself, and Nuqta's cleaning doesn't run on them.

**In scope**: what is sent and when, the cleaning, the install id, the privacy policy's text about it, and the source maps that make reports readable.

**Out of scope**: the Telegram messages built on Sentry's data (the user numbers and the new-issue alert), what Expo and GitHub receive (spec 017), and the random id stored with Drive backups (spec 013), which is a different id.

### Pull requests covered

| PR   | Merged     | What it brought to this feature                                                                                |
| ---- | ---------- | -------------------------------------------------------------------------------------------------------------- |
| #66  | 2026-12-19 | Sentry, the first cleaning rules, and the source map upload for APKs and quick updates                         |
| #69  | 2026-12-20 | Unexpected backup failures, and a bad APK hash, are reported                                                                        |
| #77  | 2026-12-21 | Sentry's screen recorder is left out of the APK                                                                |
| #91  | 2026-12-26 | The app's activity trail is cleaned as it is recorded, so that Android crash reports carry a clean copy        |
| #100 | 2026-12-24 | Failures of Android's secure storage are reported                                                              |
| #101 | 2026-12-24 | The error screen, which reports an error while drawing a screen                                                |
| #102 | 2026-12-24 | The privacy policy in the app describes crash reports                                                          |
| #103 | 2026-12-24 | Debug builds are switched off; phone numbers are hidden however written; the start screen's failures are reported                               |
| #105 | 2026-12-24 | Notebook read and save failures are reported; an unused list is left out of the app's code                     |
| #106 | 2026-12-24 | Failures of the "What's new" mark are reported                                                                 |
| #151 | 2026-12-28 | One id per phone that survives a reinstall, and the policy's text about it                                     |
| #162 | 2026-12-29 | Nuqta Dev is switched off                                                                                      |
| #204 | 2027-01-01 | Taps are no longer recorded                                                                                    |
| #205 | 2027-01-01 | The decision record, ADR-030                                                                                   |

Some were first merged into a release branch; the date is that merge.

### What each release does

| Version                      | Reports | Policy in the app                 | Id                                   | Text of what was tapped |
| ---------------------------- | ------- | --------------------------------- | ------------------------------------ | ----------------------- |
| 1.0.0 (2026-12-18)           | No      | Says there are none (true)        | None                                 | No                      |
| 1.0.1 (2026-12-21)           | Yes     | Says there are none (**untrue**)  | Random, new after a reinstall        | **Recorded**            |
| 1.1.0 (2026-12-26)           | Yes     | Describes them                    | Random, new after a reinstall        | **Recorded**            |
| 1.2.0 (2027-01-01)           | Yes     | Describes them and the new id     | One per phone, kept after a reinstall | **Recorded**            |
| 1.2.0.1 (update, 2027-01-01) | Yes     | Same as 1.2.0                     | Same as 1.2.0                        | No                      |

The policy and id columns describe each APK as released.

### Reasons found in the history

- **Errors only.** A screen recording would show names and amounts, and performance traces and logs could carry record contents (code comment, `src/services/diagnostics/sentry.ts:8`).
- **Two lines of defence.** No pattern can recognise a name, so the first rule is never to put record contents in an error. The cleaning is only the second (`sentry.ts:18`).
- **Cleaned when recorded, not only when sent.** The trail is copied to the Android side, whose crash reports skip the cleaning (#91).
- **Taps are dropped whole.** Their text is often a name, a note or an amount (#204).
- **Expected failures aren't reported** (no internet, Drive full, permission refused), because they aren't bugs and would bury the real ones (`sentry.ts:132`).
- **Test builds are switched off** because their noise would hide real crashes (`sentry.ts:114`).
- **One id per phone**, because a reinstall used to count as a new phone (#151).
- **Sentry is held at version 8.39.0**, because later versions stopped the release build from finishing (`a9fdfe8`).

## Clarifications

### Session 2027-01-02

The owner approved this spec and answered its five questions. The fixes that followed are in #217.

- Q: Do reports already in Sentry hold names, notes or amounts? → A: Yes, three issues do: NUQTA-1, NUQTA-8 and NUQTA-9. All 21 reports in 10 issues were searched for names and amounts on 2027-01-02; only a few were opened in full. The three come from test or debug builds, not from users. Deleting them is the owner's step. Their contents must never be copied into the repository.
- Q: What about phones still on 1.0.1 and 1.1.0? → A: Still open. An update for them is a separate decision of the owner, and a possible exception to spec 017's rule (Open question 1).
- Q: How long does Sentry keep reports, and does it store internet addresses? → A: Later change: turn on Sentry's option not to store addresses, and add the retention period to the policy.
- Q: Should Settings have a switch to turn reports off? → A: Not now. Decide again before Google Play.
- Q: Do the APK's source maps and real crashes reach Sentry? → A: Not confirmed for 1.1.0 and 1.2.0, which have no reports yet. A report from 1.0.1 shows readable file names (Open question 2).

The owner also saw `com.nuqta.app.dev` 1.1.0 and 1.2.0 among Sentry's releases, which supports Finding 3.

- Q: Should anything from Nuqta Dev reach Sentry? → A: No. Sentry doesn't start there at all, or in a debug build, and the policy names everything that the real app sends (#217).
- Q: Are all those facts about the phone needed? → A: No. Reports from the app code keep only what helps to fix a fault (FR-010), and the policy gets shorter with them (#217). Reports from the Android side can't be cut down the same way without a new APK, so the policy covers their extra facts in one sentence until then (task T028).

**When the findings will be fixed**: Findings 3, 4, 8 and 9 went in one pull request, #217, the same day. Finding 7 goes with the import and export fixes, in #212 and #213. Finding 6 goes with the next APK. Finding 5 stays accepted. Finding 1 is the web page, which is the owner's decision. Finding 2 is already fixed for 1.2.0 by update 1.2.0.1; the rest is Open question 1.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - The owner learns about a fault nobody reported (Priority: P1)

Something breaks on a user's phone. The app sends a short report with no action from the user, and the owner can see what broke, in which version and on what kind of phone.

**Why this priority**: It is the reason the feature exists.

**Independent Test**: In a release build of the real app, cause an error while a screen is drawn. The error screen shows, and a report reaches Sentry with the version and the phone model.

**Acceptance Scenarios**:

1. **Given** an error while a screen is drawn, **When** it happens, **Then** the user sees a message with "Try again" instead of the app closing, and a report is sent.
2. **Given** an unexpected failure the app handles, such as a failed save, **When** it happens, **Then** the user sees the usual message and a report is sent with the area it came from.
3. **Given** a crash or freeze on the Android side, **When** the app is opened again, **Then** the report is sent.
4. **Given** no connection, **When** a report is made, **Then** it waits on the phone and is sent later.
5. **Given** an expected failure, such as no internet during a backup, **When** it happens, **Then** nothing is reported.
6. **Given** sending the report itself fails, **When** it does, **Then** the user notices nothing.

---

### User Story 2 - The notebook never leaves in a report (Priority: P1)

A user's app fails while they work on someone's record. The report says what failed and nothing about the person.

**Why this priority**: The people in the notebook never agreed to be in it (constitution, Principle IV; ADR-030).

**Independent Test**: Make the app report an error whose text holds a phone number, an email and a six-digit amount, after tapping a person's name. The report shows placeholders, and no trace of the tap.

**Acceptance Scenarios**:

1. **Given** an error text with a phone number, in Western or Arabic digits and however it is spaced, **When** it is sent, **Then** `[phone]` replaces it.
2. **Given** an email or a number of six digits or more, **When** it is sent, **Then** `[email]` or `[number]` replaces it.
3. **Given** the user tapped a person, a note or an amount before the error, **When** the report is sent, **Then** it holds nothing about the tap.
4. **Given** the app contacted Google Drive before the error, **When** the report is sent, **Then** it can say that a request was made, but not its address.

---

### User Story 3 - Know how many phones run each version (Priority: P2)

The owner sees how many phones opened each version, and on how many it crashed.

**Why this priority**: It shows whether a release is healthy and who still uses an old one. It fixes nothing by itself.

**Independent Test**: Open the app on one phone, uninstall it, install it again and open it. Sentry counts one phone.

**Acceptance Scenarios**:

1. **Given** the app is opened, or returns after 30 seconds or more away, **When** it shows, **Then** Sentry receives the version and the phone's id, and later how that visit ended.
2. **Given** Nuqta is reinstalled, or the user used "Delete account", **When** it opens, **Then** the id is the same.
3. **Given** a factory reset, another Android user on the phone, or an APK signed with another key, **When** it opens, **Then** the id is new.
4. **Given** the phone gives no Android ID, **When** the app opens, **Then** Sentry's own random id is used, and the app opens normally.

---

### User Story 4 - The user can read what is sent (Priority: P2)

A user opens the privacy policy in Settings and finds what the app sends about errors, to whom and why.

**Why this priority**: There is no switch to turn reports off, so the policy is the only way a user learns about them.

**Independent Test**: Read "Crash reports and updates" in Arabic and English, and compare it with a real report.

**Acceptance Scenarios**:

1. **Given** the policy in either language, **When** the user reads it, **Then** it names Sentry, says what the report holds, where it is stored and what the phone's code is.
2. **Given** a change to what is sent, **When** it is released, **Then** the policy in the app and the published page already describe it. (Finding 1: the published page isn't true today.)

---

### User Story 5 - Reports point to real code (Priority: P2)

The app's code is compressed before release. Source maps turn a position in it back into a file and a line.

**Why this priority**: Without them a report says that something broke, but hardly where.

**Independent Test**: Publish a quick update, cause an error in it, and see a real file name and line in Sentry.

**Acceptance Scenarios**:

1. **Given** an APK is built on Expo's service, **When** the build runs, **Then** it uploads that APK's source maps.
2. **Given** a quick update is published, **When** publishing ends, **Then** the workflow uploads that update's source maps.
3. **Given** the upload key is missing on GitHub, **When** a quick update is published, **Then** it still goes out, with a warning that its reports will be unreadable.
4. **Given** a Nuqta Dev release build on the owner's computer, **When** it is built, **Then** nothing is uploaded.

### Edge Cases

- **Names and small amounts in an error text**: they are not removed. "Amal 5000" passes as it is. Only the rule against putting records in errors protects them.
- **A crash before the app code starts**: it isn't reported, because the app code starts Sentry.
- **The daily check for a new version while the app is closed**: its failures aren't reported.
- **The same failure of Android's secure storage again and again**: each kind, reading or writing, is reported once per run.
- **A merge that skipped damaged records**: it is reported with counts per kind only. The merge still ends normally.
- **Two copies of the phone's id**: the Sentry id and the backup's random id are separate. "Delete account" replaces the backup's and keeps the Sentry one.
- **A phone updated to 1.2.0 from an older version**: it can be counted twice until its old id leaves the counting window (#151).

## Requirements *(mandatory)*

### Functional Requirements

**When something is sent**

- **FR-001**: The app MUST report an error that nothing handled, an error while drawing a screen, and an unexpected failure it handled.
- **FR-002**: The handled failures reported MUST be: opening the notebook; reading or saving people, occasions and transactions; passing the start screen; saving a copy of a damaged notebook; backups and merges; Android's secure storage; the "What's new" mark; and an APK with a wrong, missing or malformed hash. Each MUST name its area. (Finding 7: import and export are missing.)
- **FR-003**: Expected failures MUST NOT be reported: no connection, a busy server, Drive full, the phone full, a refused permission, or a notebook from a newer version.
- **FR-004**: Crashes and freezes on the Android side MUST be reported, at the next start when the app couldn't send them at once.
- **FR-005**: The app MUST tell Sentry when it is opened and when it returns after 30 seconds or more away.
- **FR-006**: A report that can't be sent MUST wait on the phone, with at most 30 waiting, and be sent later. "Delete account" MUST delete the waiting ones (#217).
- **FR-007**: Reporting MUST NOT stop, slow or visibly change the app.
- **FR-008**: Debug builds and Nuqta Dev MUST send nothing. Sentry MUST NOT start in them, on the Android side either (#217).

**What is sent**

- **FR-009**: An error report MUST hold the error's kind, text and position in the code, the area, the app's version and build, and the quick update's id.
- **FR-010**: A report from the app code MUST hold only these facts about the phone: maker, brand, model, Android version, language, memory, storage, whether it is online and how, and the phone's id. They come from a list of what may stay, so that a fact added by an upgrade of Sentry's library stays out (#217).
- **FR-011**: A report holds a short trail of what happened before the error, such as the app opening, moving to the background or a request. The Android side MUST NOT record the battery, the screen, the network's state (with the use of a VPN) or taps in it (#217).
- **FR-012**: The "app opened" signal MUST hold only the phone's id, the version, the times, the number of errors and how the visit ended.
- **FR-013**: Screen recording, screenshots, performance tracing and log collection MUST stay off, and the app MUST NOT tell Sentry who the user is.

**What is removed**

- **FR-014**: In reports from the app code, phone numbers, emails and numbers of six digits or more in the error text, its causes and the trail MUST be replaced with placeholders. Arabic digits count too.
- **FR-015**: In the same reports, the user field, extra data, request details and every fact and label that isn't on the app's list MUST be removed: of the phone, the system, the app, the runtime and the language settings, only the fields that FR-009 and FR-010 need stay.
- **FR-016**: The trail MUST lose its attached data, such as web addresses, when the app code records it. Taps MUST NOT be recorded at all. (Finding 2: installs without update 1.2.0.1 still record them.)
- **FR-017**: Names, phones, amounts and notes MUST NOT be put in an error text, because the cleaning can't recognise a name.
- **FR-018**: Reports from the Android side are sent as Sentry's library makes them, without FR-010, FR-014 and FR-015. They also hold the battery, processor, time zone, screen, the phone's last start, whether it is rooted, where the app was installed from and its permissions. Their trail follows FR-011. (Finding 5, task T028.)

**The phone's id**

- **FR-019**: The id MUST be the first 32 characters of a SHA-256 hash of the Android ID with a Nuqta prefix. The Android ID itself MUST NOT be stored or sent.
- **FR-020**: The id MUST be ready before Sentry starts, survive a reinstall and "Delete account", and change after a factory reset.
- **FR-021**: A problem with the id MUST NOT stop the app from opening.
- **FR-022**: An upgrade of Sentry's Android library MUST fail a test until someone checks that it still reads the id, and keeps the waiting reports, in the same places.

**The privacy policy**

- **FR-023**: The policy in the app MUST say, in Arabic and English, that reports go to Sentry, everything that those from the app code hold (FR-009 to FR-012), that those from the Android side hold more, that they are stored in the EU, what the phone's code is and when it changes, and that Sentry sees the phone's internet address.
- **FR-024**: A change to what is sent MUST change the policy in the same change, and the published page before the release. (Finding 1.)

**Source maps**

- **FR-025**: Every APK built on Expo's service and every quick update MUST have its source maps uploaded to the same Sentry project, and each map MUST match its code by an id placed in both.
- **FR-026**: The upload key MUST be kept as a secret on Expo and GitHub, and MUST NOT be in the repository or the app. The address the app sends reports to is public by design.
- **FR-027**: A missing key MUST NOT stop a quick update. It MUST leave a warning.

### What the policy says, checked against the app

| The policy in the app says                                         | What the app does                                                                                  | Match |
| ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ----- |
| A report is sent when the app stops or hits an unexpected error    | Yes                                                                                                | Yes   |
| It holds the error, and the facts about the app and the phone that it lists, with a short trail | The same, for the app code (FR-009 to FR-011) | Yes |
| The app doesn't record what the user taps                          | Yes, on both sides, from #217. Before it, the Android side noted that something was tapped, without its text | Yes |
| A fault in the Android part sends other technical details          | Yes (FR-018)                                                                                       | Yes, in general words |
| It is stored in the EU                                             | Reports go to Sentry's EU address                                                                  | Yes   |
| The app puts no names, amounts or notes in it                      | True from 1.2.0.1. Before it, the text of taps was recorded                                         | **Not for older installs** (Finding 2) |
| The version and a code are sent when the app opens or after 30 seconds away, then how long it was used and how that ended | Yes | Yes |
| "Delete account" deletes the waiting reports                       | Yes                                                                                                | Yes   |
| The code is a one-way fingerprint of the Android ID                | Yes, from 1.2.0                                                                                    | Yes   |
| It survives a reinstall and "Delete account", not a factory reset  | Yes, by Android's rules. Not tried on a phone                                                      | Yes   |
| The code is also in every crash report                             | Yes                                                                                                | Yes   |
| Sentry sees the internet address                                   | It can, as with any connection. Reports from the app code tell Sentry not to work it out           | Yes   |

### Key Entities

- **Error report**: one fault, with its text, position, area, version, phone facts and trail.
- **Trail**: short notes of what happened before the fault. At most 100.
- **Visit**: one period of using the app. It carries the phone's id and how it ended.
- **Phone's id**: a hash of the Android ID. It is kept in a file where Sentry's library looks for its own id.
- **Source map**: the file that turns a position in the released code into a real file and line.

## Success Criteria *(mandatory)*

These outcomes were written from the finished feature. No targets were recorded when it was built.

### Measurable Outcomes

- **SC-001**: 100% of unexpected errors in the areas of FR-002 produce a report with no action from the user. (Finding 7 is a gap outside these areas.)
- **SC-002**: No report holds a name, phone number, amount or note from the notebook. (Finding 2 is a gap.)
- **SC-003**: One phone is counted once, however many times Nuqta is reinstalled on it.
- **SC-004**: Everything a report from the app code holds is named in the policy, in both languages and on the published page, and so is the fact that Android reports hold more. (Finding 1 is a gap.)
- **SC-005**: Every report from the app code of a released version shows the real file and line. (Not confirmed for 1.1.0 and 1.2.0: Open question 2.)
- **SC-006**: No test build adds a crash or a phone to the owner's numbers. Test builds made before #217 still do.

## Assumptions

- Sentry and its EU region keep the data as their own terms say. The repository can't show this, nor the project's settings for retention and internet addresses.
- Android gives each phone a different Android ID per signing key and per user, as its documentation says.
- The app isn't on Google Play yet. Publishing there needs a Data Safety form that declares crash reports and the phone's id (#151).
- The facts in FR-010 and FR-018 come from Sentry's library at the version in use. An upgrade can change them.

## Open questions

The other questions were answered on 2027-01-02 (see [Clarifications](#clarifications)). Two remain:

1. **Will phones still on 1.0.1 and 1.1.0 get an update that stops recording taps?** The owner decides this separately. Spec 017 says that only the newest version gets quick updates, except for a serious data-loss bug, so this would be another exception. Until then those phones are only offered the newest APK.
2. **Do reports from 1.1.0 and 1.2.0 arrive, with readable file names?** Not confirmed, because neither version has a report yet. A 1.0.1 report is readable, and the upload succeeded in the quick-update logs checked (1.1.0.3, 1.2.0.1 and one for 1.0.1). The repository doesn't show the upload of an APK's source maps, which happens on Expo's service. The first report from either version will answer it.

## Findings

Finding 1 was confirmed by opening the published page on 2027-01-02. Findings 3 and 4 were confirmed by running Sentry's real app-side library with Nuqta's settings and a simulated Android side, and by reading the Android library's source at the version in use (8.67.0). Finding 2 was confirmed from the released code, the tags and the update history. The others were found by reading. None was tried on a phone. Sentry's list of releases, seen by the owner on 2027-01-02, supports Finding 3. They are ordered by harm. Findings 3, 4, 8 and 9 are fixed in #217; their text and line numbers describe the code before it. What the owner decided about them is in [Clarifications](#clarifications).

1. **The published privacy page says there is no crash reporting.** <https://bahaa.qzz.io/nuqta/privacy/> is still the version of 17 December 2026: "Nuqta has no ads, no analytics, no crash reporting and no tracking". This has been untrue since 1.0.1 (2026-12-21). The same policy promises that the page is updated before a release. #102 and #151 both left this step to the owner. The page needs the text that is already in the app. Changing it is the owner's decision.
2. **Installs without update 1.2.0.1 still record the text of taps.** In 1.0.1, 1.1.0 and the 1.2.0 APK, every tap kept the label or text of what was touched, which in Nuqta is often a name, a note or an amount, and a report then carries the recent ones. The cleaning hid long numbers but not names. #204 fixed it, and only 1.2.0.1 carries the fix. No update for 1.0.1 or 1.1.0 was published after it. The policy's sentence about names was untrue for these installs. The search of Sentry on 2027-01-02 found names and amounts in three issues, all from test or debug builds. Only a few reports were opened in full.
3. **Nuqta Dev and debug builds still send from the Android side. Fixed in #217.** The switch (`src/services/diagnostics/sentry.ts:115`) stops only reports from the app code. Sentry's library starts its Android side anyway, and that side never reads the switch (`RNSentryStart.java` in `@sentry/react-native` 8.39.0). So a test build sends "app opened" signals and Android crashes. The user numbers add up all builds (`scripts/stats-report.js`), so test phones count as users, and a Nuqta Dev release build is even marked "production". ADR-030, #162 and #204 say these builds send nothing. The owner saw `com.nuqta.app.dev` 1.1.0 and 1.2.0 listed as releases in Sentry, which supports this. The likely fix is to not start Sentry at all in them.
4. **The policy names less than a report holds. Fixed in #217, by removing what isn't needed and naming the rest.** It lists the error, the version, the phone model and the Android version. A report also holds the language, time zone, battery, storage, memory, connection type, whether the phone is rooted, and a trail (FR-010, FR-011). The phone's code is also in every report: the cleaning removes the user field, but the same code stays among the phone's facts (`sentry.ts:61`). The comment at `sentry.ts:11` and #151 say that reports from the app code carry no identity. Either remove these facts or name them in the policy. Removing them is simpler for app-code reports, but doesn't cover Android ones.
5. **Android crash reports are not cleaned. Partly fixed in #217: their trail no longer holds the battery, the network state or taps.** Their error text is sent as it is, and the trail Android records keeps its data, such as battery and network state. No case where such a text holds record contents was found, but nothing would stop one. The code comment and ADR-030 already accept this, and the owner keeps it so.
6. **Android crash reports probably show scrambled names.** The release build also compresses the Android code (`plugins/withAndroidBuildSettings.js:13`), and nothing uploads the file that undoes it. Only the app code's source maps are uploaded.
7. **Import and export failures are not reported.** An unexpected fault while reading or writing a sheet never reaches Sentry. Spec 016 (Finding 8) already lists the export half.
8. **"Delete account" leaves unsent reports on the phone. Fixed in #217.** Reports waiting for a connection are in the app's cache, which `src/services/backup/eraseDevice.ts` doesn't clear. They are sent later. On versions before 1.2.0.1 they can hold the text of taps.
9. **Some comments describe old behaviour. Fixed in #217.** `sentry.ts:31` says the Android side isn't in the current APK; it has been since 1.0.1. `scripts/stats-report.js:4` says the id is a random number and that debug builds send nothing. `.github/workflows/release.yml:15` says an APK with no hash still installs and is reported; it is refused and reported (also in spec 017, Finding 9).
