# Feature Specification: App updates

**Feature Branch**: `feature/017-app-updates` (this document only; the feature is already on `master`)

**Created**: 2027-01-02

**Status**: Approved by the owner on 2027-01-02 (retroactive)

**Input**: User description: "Write a retroactive spec for app updates (the in-app update check and OTA/APK updates)."

> **Retroactive spec.** The feature was built and released before this document. It describes what `master` does at commit `2dbe290` (app version 1.2.0). Reasons are given only where a commit, a pull request or a code comment states them. The owner's answers of 2027-01-02 are in [Clarifications](#clarifications), and what is still unconfirmed or undecided is in [Open questions](#open-questions). Bugs and gaps are in [Findings](#findings). Findings 2 to 6 were fixed afterwards, in #211, and the requirements below include those fixes.

## Context

Nuqta is installed from an APK file, not from a store, so the app has to keep itself up to date. There are two kinds of update:

- **Quick update** (over the air, "OTA"): new screens, texts, images and fixes, delivered by Expo's update service. Nothing is installed; the app restarts on it. It reaches only APKs with the same native (Android) side.
- **New version** (APK): a new app file from the project's GitHub releases, which Android installs. It is needed when the native side changes.

**In scope**: finding both kinds of update, downloading and applying them, the "Update available" sheet on Home, the update row in Settings, the update number in About, the "What's new" sheet, the "Nuqta X is available" notification, and how a quick update or a new version is published.

**Out of scope**: the backup reminder and the notifications switch itself, the rest of Settings and About, crash reports, the Drive backup (spec 013), and the weekly download statistics.

### Pull requests covered

| PR           | Merged     | What it brought to this feature                                                                       |
| ------------ | ---------- | ----------------------------------------------------------------------------------------------------- |
| #28          | 2026-12-13 | APKs built on Expo's build service, on request                                                        |
| #37          | 2026-12-13 | A version tag builds the APK and drafts a GitHub release                                              |
| #48          | 2026-12-18 | A version change on `master` creates its own tag                                                      |
| #53          | 2026-12-18 | Quick updates, with a banner on Home and a tap to download                                            |
| #60, #63     | 2026-12-19 | Quick updates download by themselves; the app restarts when the user leaves it, not while they use it |
| #67          | 2026-12-19 | Version 1.0.0 can offer a new APK, opened in the browser                                              |
| #64          | 2026-12-19 | The app downloads and installs a new APK itself; the app can tell Wi-Fi from mobile data              |
| #69          | 2026-12-20 | The downloaded APK is checked against a published hash (`7d1e582`, `f23c228`)                         |
| #91, #92     | 2026-12-26 | Updates wait for the backup; an APK with no published hash is refused; a stuck install recovers       |
| #97, #105    | 2026-12-24 | Harmless edits no longer stop quick updates from arriving; publishing can wait for an approval        |
| #98, #101    | 2026-12-24 | An install confirmed late reports how it ended; an update goes in only while the user is still away   |
| #106         | 2026-12-24 | The "What's new" sheet                                                                                |
| #119, #121   | 2026-12-26 | Update numbers that count themselves, such as 1.1.0.1, shown in About                                 |
| #128, #129   | 2026-12-26 | The checks run on every screen, and GitHub is asked each time the user comes back                     |
| #135 to #139 | 2026-12-26 | One "Update available" sheet in place of two cards; up to 10 MB downloads by itself on mobile data    |
| #141         | 2026-12-26 | The sheet shows the download and applies it at once                                                   |
| #143, #144   | 2026-12-26 | No restart under a folder picker, the share sheet or Google's sign-in                                 |
| #131, #140   | 2026-12-26 | The new-version notification; Android downloads the APK, even with the app closed                     |
| #148         | 2026-12-28 | The update row in Settings, and time limits on the quick-update check and download                    |
| #159         | 2026-12-28 | A time limit on an APK download that runs inside the app                                              |
| #162         | 2026-12-29 | The Nuqta Dev test app takes no updates                                                               |

Pull requests that only changed the look (#163, #185) or only gathered and released others are left out. Most of these were first merged into a release branch; the date is that merge.

Releases published on GitHub: 1.0.0 (2026-12-18), 1.0.1 (2026-12-21), 1.1.0 (2026-12-26) and 1.2.0 (2027-01-01). Version 1.1.0 had nine numbered quick updates, and 1.2.0 has had one (1.2.0.1, on 2027-01-01).

### Reasons found in the history

- **Quick updates exist so that a change doesn't need a new APK** that people download and install again (#53).
- **They download by themselves** because they carry fixes (code comment, `appUpdate.ts:12`).
- **10 MB is the limit on mobile data**, and an unknown size asks first, so that an unlimited download never starts on a paid connection (code comments, `appUpdate.ts:15`, `:163`).
- **The start screen never waits for an update.** A long wait there looks like a fault (code comment, `appUpdate.ts:25`).
- **Never from a form.** A restart or an install would lose what the user typed (#53, #64).
- **After the backup.** Leaving with an update ready could cut the automatic backup off halfway (#91).
- **Not under a picker.** The first export was lost when the app restarted under the folder picker (#143).
- **The checks left Home** because a hidden tab is paused, so the offer appeared only after waiting on Home (#128).
- **A failed GitHub check doesn't count**, because one check with no internet used to hold the offer for a day (#129).
- **Android downloads the APK**, because closing the app or losing the connection used to cut the download off (#140).
- **Quick updates are not signed**, because signing needs a paid Expo plan (`app.config.ts`, `ota-update.yml`).
- **The number goes by version**, so that one number never names two updates (#121).

## Clarifications

### Session 2027-01-02

The owner approved this spec with the suggested answers. Except for the GitHub setting, these are rules or later changes. The app's code changed only for Findings 2 to 6 (#211, see below).

- Q: Should publishing a quick update wait for the owner's approval? → A: Yes. The owner set it up on GitHub the same day. Checked with `gh`: the `ota-release` environment has the owner as required reviewer, administrators can't bypass it, and only `master`, `release/*` and `hotfix/*` may use it. No run has gone through it yet, and older branches can still avoid it (Finding 1).
- Q: How should a bad quick update be undone? → A: Publish a fixed or earlier version as a new quick update. Returning phones to the APK's own code is a second way on phones that have the fix of Finding 2 (#211). On 1.2.0 it also takes away the quick updates published since, so the first way stays the better one.
- Q: Do versions older than the newest still get quick updates? → A: No. Only the newest version gets them, and older ones are offered the new APK. A serious data-loss bug can be an exception.
- Q: Has an update from 1.2.0 to a newer version been tried on a phone? → A: Not confirmed. The phone tester tries it before the next release (Open question 1).
- Q: What happens to updates on Google Play? → A: Later change, before publishing there: leave the install permission and the APK updater out of the Play build, and decide then whether it gets quick updates.

**When the findings will be fixed**: first put off, then the same day the owner asked for Findings 2 to 6 to be fixed at once, in one pull request (#211). Findings 7 to 10 stay listed, with no fix planned.

## User Scenarios & Testing _(mandatory)_

### User Story 1 - Fixes arrive by themselves (Priority: P1)

A user opens Nuqta. A quick update downloads in the background, and the app is on it the next time they come back.

**Why this priority**: It is how fixes reach everyone, and it asks nothing of the user.

**Independent Test**: Publish a small quick update. Open the app on Wi-Fi, wait, leave from a tab and come back. About shows the new update number.

**Acceptance Scenarios**:

1. **Given** a quick update and Wi-Fi, **When** the app opens, **Then** it downloads with no tap and no sheet.
2. **Given** mobile data, **When** the update is 10 MB or less, **Then** it downloads by itself. **When** it is bigger or its size can't be read, **Then** Home offers it and waits for a tap.
3. **Given** an update that waited on mobile data, **When** the user comes back to the app on Wi-Fi, **Then** it downloads with no tap.
4. **Given** a downloaded update, **When** the user leaves the app from one of the five tabs, **Then** the app restarts on it once any running backup ends, if they are still away.
5. **Given** a downloaded update, **When** the user leaves from a form or another pushed screen, **Then** nothing restarts. It waits for the next time they leave from a tab.
6. **Given** a downloaded update, **When** the app is closed first, **Then** it opens on the update the next time.
7. **Given** no connection, **When** the app checks, **Then** it says nothing.
8. **Given** the app runs a quick update, **When** the owner returns phones to the APK's own code, **Then** the app takes that with no tap, and is on the APK's code after the user leaves from a tab and comes back (#211).

---

### User Story 2 - Install a new version from inside the app (Priority: P1)

A new version is out. Home offers it, the user taps "Update", and Nuqta downloads, checks and installs it. The notebook stays as it is.

**Why this priority**: It is the only way a change to the native side reaches people without them looking for a file.

**Independent Test**: With an older APK installed and a newer release published, open Home, tap "Update", and check the version and the notebook after the install.

**Acceptance Scenarios**:

1. **Given** a newer published version and no quick update in progress, **When** Home shows, **Then** a sheet names the version and its size, with one "Update" button.
2. **Given** the user tapped "Update", **When** the APK comes in, **Then** the sheet shows the percent. If the sheet is still open at the end, the install starts.
3. **Given** the user closed the sheet or left during the download, **When** the APK is in and Android can install without asking, **Then** it installs the next time they leave from a tab.
4. **Given** the same, **When** Android has to ask, **Then** Home's sheet offers the update again and waits for a tap.
5. **Given** Nuqta isn't allowed to install apps yet, **When** the APK is in, **Then** Android's setting opens. If the user allows it, the install goes on when they return. If not, "Try again" shows.
6. **Given** Android's download service is in use (APKs from 1.2.0), **When** the app is closed or the connection drops, **Then** the download continues and a later launch takes it up.
7. **Given** a downloaded APK that doesn't match the published hash, **When** the install would start, **Then** it is refused, the file is deleted and "Try again" downloads it again.
8. **Given** a failed download or install, **When** Home shows, **Then** the sheet says which one failed and offers "Try again".

---

### User Story 3 - Check for an update from Settings (Priority: P2)

A user wants to know whether they have the latest version, and taps "Check for update".

**Why this priority**: The automatic checks already cover most people. This answers a question and gives a way to retry.

**Independent Test**: Tap "Check for update" with a connection, without one, and with a newer version published.

**Acceptance Scenarios**:

1. **Given** nothing newer, **When** the user taps, **Then** the row says "You're on the latest version".
2. **Given** no answer from Expo or GitHub, **When** the user taps, **Then** it says it couldn't check, with "Try again". It doesn't claim the app is up to date.
3. **Given** an update, **When** it is found, downloading or ready, **Then** the row shows that, with "Update", a ring, then "Restart" (quick update) or "Install" (new version).
4. **Given** the user moves to another screen before the restart or install begins, **When** it would begin, **Then** it doesn't.

---

### User Story 4 - See what changed (Priority: P2)

After a new version, the first open shows a short "What's new" list once.

**Why this priority**: Without it, people had no way to learn what changed (#106).

**Independent Test**: Update from 1.0.1 to 1.2.0. The sheet shows 1.2.0 then 1.1.0. Close it and open the app again: it doesn't return.

**Acceptance Scenarios**:

1. **Given** the version changed and has something to tell, **When** the app opens, **Then** the sheet shows it, newest first when several versions were skipped.
2. **Given** a new install, **When** the user passes the start screen, **Then** there is no sheet.
3. **Given** the app is killed while the sheet is open, **When** it opens again, **Then** the sheet shows again. Closing it in any way ends it.
4. **Given** a backup conflict, **When** both are due, **Then** the conflict goes first.

---

### User Story 5 - Hear about a new version while the app is closed (Priority: P3)

A user who turned notifications on gets one notification per new version. Tapping it opens Home with the offer.

**Why this priority**: It helps people who rarely open the app, and only if they ask for it.

**Independent Test**: With notifications on and a newer version published, leave the app closed for a day or more. Tap the notification.

**Acceptance Scenarios**:

1. **Given** notifications are on, **When** Android runs the daily check and finds a newer version, **Then** one notification names it and its size.
2. **Given** a version was already announced, or already offered while the app was open, **When** the check runs again, **Then** nothing is sent.
3. **Given** notifications are off or blocked, **When** a version comes out, **Then** there is no background check and no notification.

---

### User Story 6 - Publish an update safely (Priority: P2)

The owner publishes a quick update or a new version, and the process stops mistakes before they reach phones.

**Why this priority**: A published update reaches every matching phone with no further step.

**Independent Test**: Run the quick-update workflow with a native change that no APK has. It stops before publishing and says why.

**Acceptance Scenarios**:

1. **Given** the quick-update workflow is run from `master`, **When** the type check, lint or tests fail, or no finished APK has the same native side, **Then** nothing is published.
2. **Given** the checks pass, **When** it publishes, **Then** the update gets the next number for its version, without a change in the repository.
3. **Given** the earlier numbers can't be read, **When** it works out the next one, **Then** it stops.
4. **Given** a new version number lands on `master`, **When** its release notes exist, **Then** the APK is built, hashed and attached to a draft release. Nobody is offered it until the owner publishes the draft.
5. **Given** the release notes are missing, **When** the version lands, **Then** it stops before tagging or building.
6. **Given** the quick-update workflow is run from `master`, **When** it starts, **Then** it waits for the owner's approval before doing anything.

### Edge Cases

- **Both kinds at once**: the quick update always goes first. The new version isn't offered while a quick update is waiting, downloading, ready or failed.
- **The user comes back before the restart or install begins**: it is called off and waits for the next time they leave from a tab.
- **The offer is closed**: it returns each time the user comes back to the app. Coming back from a picker or Google's sign-in doesn't count.
- **Something else needs Home**: the offer waits for the backup conflict, "What's new", the notifications question, the first tour and the add sheet.
- **The published hash can't be read**: the APK isn't installed. It is kept, and "Try again" or the next leave reads the hash again.
- **Android never says how an install ended**: 10 seconds after the user returns, "Try again" shows.
- **Android clears the downloaded file**: "Try again" downloads it again.
- **Installed from Google Play**: no APK check and no offer.
- **Version 1.0.0**: it can't install an APK. "Update" opens the file's link in the browser.
- **Debug builds and Nuqta Dev**: no updates. Settings says "This build can't check for updates".
- **Older versions**: a quick update for 1.2.0 doesn't reach 1.1.0 or 1.0.1. Each needed its own, from its own branch. They are offered the new APK instead. From now on only the newest version gets quick updates (see Clarifications).
- **A quick update is withdrawn after its download failed**: the next check that gets an answer takes the failure away, and new versions are looked for again (#211).
- **Clear data**: removes the downloaded quick update (#60). The app opens on the code inside the APK and updates again.

## Requirements _(mandatory)_

### Functional Requirements

**Finding updates**

- **FR-001**: The app MUST check for a quick update when it opens and when the user comes back to it, at most once an hour. A check that got no answer MUST NOT count. "Check for update" in Settings MUST check at once.
- **FR-002**: When no quick update is waiting, downloading, ready or failed, the app MUST ask GitHub for a newer version at start and each time the user comes back, at least one minute after GitHub's last answer. A check with no answer MUST NOT count.
- **FR-003**: Drafts, pre-releases, releases with no APK and links outside `github.com` MUST be ignored. Versions MUST be compared as numbers.
- **FR-004**: The checks MUST run whichever screen is open, MUST NOT delay opening the app, and MUST stay silent when they fail. Only "Check for update" in Settings MUST say that it couldn't check.
- **FR-005**: A check MUST give up after 30 seconds.
- **FR-006**: Debug builds and Nuqta Dev MUST NOT take updates. An app installed by Google Play MUST NOT check GitHub for an APK.

**Quick updates**

- **FR-007**: On Wi-Fi or another unmetered network, a quick update MUST download with no tap, whatever its size.
- **FR-008**: On a metered or unknown network it MUST download by itself only when its size is known and is 10 MB or less. Only files the phone doesn't have count.
- **FR-009**: A download MUST offer "Try again" when it fails or takes more than 10 minutes. If it still arrives later, the app MUST use it.
- **FR-010**: A downloaded quick update MUST be applied when the user leaves from one of the five tabs, when they tap "Restart" in Settings, when it arrives while they watch the sheet, or at the next start.
- **FR-032**: An instruction to return to the APK's own code MUST be taken like a quick update: it has nothing to download, needs no tap on any network, and is applied as in FR-010. When the APK's own code is already running, it MUST change nothing (#211).

**New versions**

- **FR-011**: An APK MUST be downloaded only after the user asks for it.
- **FR-012**: The app MUST check the downloaded APK against the hash published in the same release before every install. It MUST refuse a mismatch, a missing hash and a hash it can't read. A mismatch, a missing hash and a malformed hash MUST be reported as errors, with no user data.
- **FR-013**: On Android 12 and later, once the user has allowed Nuqta to install apps, the install MUST need no screen and MUST start when the user leaves from a tab. Otherwise Android asks.
- **FR-014**: Android's screens SHOULD open only after the user's tap. An APK left from an earlier launch MUST open none by itself: the "Update available" sheet and Settings offer it.
- **FR-015**: Old APK files MUST be deleted once a newer one is in or the app is up to date.

**Not losing anything**

- **FR-016**: A restart or install MUST wait for a running backup, then ask again whether the user is still away, or still on the screen where they asked for it. While the sheet is being exported, leaving the app MUST NOT start either one: the next leave does.
- **FR-017**: A screen that Nuqta opened itself (a picker, the share sheet, Google's sign-in, a permission) MUST NOT count as leaving the app.
- **FR-018**: An update MUST NOT change the notebook.

**What the user sees**

- **FR-019**: Home MUST show one "Update available" sheet with the version, when known, the size and one button. A quick update has no version number before it is downloaded.
- **FR-020**: The sheet MUST show an APK's download percent. For a quick update it MUST say "Downloading" with no percent.
- **FR-021**: Settings MUST show the version with its update number, and follow the same download as Home.
- **FR-022**: About MUST show the version and the update number. A long press MUST copy both, with the update's full id and date.
- **FR-023**: "What's new" MUST show once per version, only for versions up to the installed one.
- **FR-024**: A new version MUST be announced by at most one notification, and only while notifications are on.
- **FR-025**: Every text MUST exist in Arabic and English.
- **FR-031**: A screen reader MUST read the version and size as one item and the download as a progress bar on Home's sheet, and MUST announce a change in the Settings row.

**Publishing**

- **FR-026**: A quick update MUST be published by hand, from `master`, `release/*` or `hotfix/*`, after the owner approves the run and the type check, lint and tests pass. (Finding 1: older branches can avoid the approval and the branch rule.)
- **FR-027**: Publishing MUST stop when no finished APK build can take the update. (Finding 7.)
- **FR-028**: Each quick update MUST get the next number for its version: 1.2.0.1, then 1.2.0.2.
- **FR-029**: A new version number on `master` MUST create the tag, build the APK once, attach the APK and its hash to a draft release, and wait for the owner to publish it.

**Privacy**

- **FR-030**: The checks MUST NOT send anything from the notebook. Expo receives a random number for the install, and GitHub receives an ordinary request. The privacy policy in the app says this.

### Key Entities

- **Quick update**: the code and images that replace those in the APK. It has an id, a date, a size and the native side it fits. Its number (1.2.0.1) is known only once it runs.
- **New version**: a published GitHub release, with a version number, an APK, its size and its hash.
- **Update state**: what the app is doing now: nothing, waiting for a tap, downloading, ready, installing or failed. It is kept in memory and starts again with the app.
- **Seen version**: the last version whose "What's new" was closed. It is kept on the phone.
- **Announced version**: the last version the user was told about. It is kept on the phone.

## Success Criteria _(mandatory)_

These outcomes were written from the finished feature. No targets were recorded when it was built.

### Measurable Outcomes

- **SC-001**: On Wi-Fi, a quick update takes no taps: once it has downloaded, the user is on it after they leave from a tab and come back.
- **SC-002**: On mobile data, no update bigger than 10 MB, or of unknown size, starts downloading without a tap.
- **SC-003**: No update loses typed text, a saved record or a running backup. The same holds for a running export.
- **SC-004**: From the offer to the start of the install takes one tap in Nuqta, once the user has allowed it to install apps.
- **SC-005**: No APK that differs from its published hash is ever installed.
- **SC-006**: After any failed update that the user asked for, they are told and can try again. If that update was withdrawn meanwhile, the failure goes away.

## Assumptions

- All updates reach users outside Google Play. The app isn't published there yet.
- The Expo and GitHub accounts are trusted. The hash sits beside the APK in the same release, so it catches a damaged file, not a stolen GitHub account. Android separately refuses an update signed with another key.
- Android decides when the daily check runs. It can be hours late, or not run at all on phones that stop background apps.
- Android doesn't reopen Nuqta after installing an APK. The user opens it again.

## Open questions

The other questions were answered on 2027-01-02 (see [Clarifications](#clarifications)). One still needs a phone, and one a decision:

1. **Does an update from 1.2.0 to a newer version work on a phone?** Not confirmed. 1.2.0 is the first version where Android downloads the APK, and no newer release exists, so no user has gone through this path. Before the next release, the phone tester tries it on Android 12 or later and on Android 8 to 11, including closing the app during the download. The app reads only published releases, so trying it before publishing needs a test build ([quickstart.md](quickstart.md), step 9).
2. **How should the rest of Finding 1 be closed?** Suggested answer: keep the Expo token only in GitHub environments that are limited by branch, not for the whole repository. The release and test-build workflows use the same token, so they must change with it. Deleting old branches alone isn't enough, because an old version of the file can be put on a new branch.

## Findings

Findings 2, 3, 4 and 5 were confirmed by running the app's own code with simulated Expo, GitHub and Android answers. Finding 1 was confirmed from GitHub's settings, its run history and the workflow file on every remote branch. The others were found by reading. None was tried on a phone. They are ordered by harm. Findings 2 to 6 are fixed in #211, each with a test that fails without the fix; their text and line numbers describe the code before it. What the owner decided about them is in [Clarifications](#clarifications).

1. **Older branches can still publish a quick update with no approval. Partly closed on 2027-01-02.** When this spec was first written, the `ota-release` environment had no reviewer and no branch limit, so no run waited. The owner has since set both (see Clarifications). A gap remains. GitHub runs the copy of the workflow on the chosen branch, and the copy on 27 of the repository's 149 branches is older than the environment, so it doesn't use it. The Expo token is available to the whole repository, so those copies can still publish. The branch rule inside the file (`.github/workflows/ota-update.yml:78`) has the same weakness. This happened on 2026-12-27: a run from `claude/project-thread-1akz5i` published for 1.0.1. Only someone who can write to the repository can start a run. Updates aren't signed, so nothing later would catch it. How to close it is Open question 2.
2. **Returning phones to the APK's own code doesn't work. Fixed in #211.** When the owner publishes that instruction, Expo reports it as "no update available" with a separate mark (`isRollBackToEmbedded`). The app reads only the first part and ignores it (`src/features/updates/appUpdate.ts:183`), and Settings says the app is up to date. In an emergency this way out would silently do nothing. Publishing a good version as a new update should still work; that wasn't tested.
3. **Android's install screen or settings page can open by itself at every start. Fixed in #211.** It happens when an APK was downloaded but not installed, and Android has to ask: on Android 8 to 11, or when Nuqta isn't allowed to install apps. Each start finds the file and opens the screen with no tap, even after the user refused. It can cover a form they just opened (`src/features/updates/apkUpdate.ts:438`, `:445`, `:515`). The code comment at `:446` says it shouldn't.
4. **"The update didn't download" can stay until the app is restarted. Fixed in #211.** It happens when a quick update's download fails and that update is then withdrawn. "Try again" finds nothing and leaves the failure on screen (`appUpdate.ts:183`). Until the app restarts, new versions aren't looked for either, because the quick update goes first (`src/features/updates/checkNow.ts:17`, `UpdateRunner.tsx:70`).
5. **Opening the app with no connection delays quick updates by an hour. Fixed in #211.** The failed check counts as a check (`appUpdate.ts:182`), so coming back online within the hour doesn't check again. #129 fixed the same problem for new versions only. "Check for update" and restarting the app both get around it.
6. **A restart can cut off an export. Fixed in #211.** A restart or install waits for backups, but not for an export to a sheet. If the user leaves from Settings while the file is being written, and an update is ready, the file can be lost or incomplete (`UpdateRunner.tsx:107`, `:132`; `src/services/sheetExport/sheetExportService.ts:229`). The notebook isn't harmed.
7. **The "an APK can take this update" check also counts test builds.** APKs built from any branch for testing use the same channel as released ones (`.github/workflows/android-apk.yml:83`, `ota-update.yml:122`). If only a test APK matches, the update is published and reaches no user. A test APK with the same native side as a released one also receives the real updates.
8. **Cancelling the download from Android's notification blames the connection.** The app shows "The Nuqta update didn't download. Check your connection and try again" (`apkUpdate.ts:479`).
9. **Some comments describe old behaviour.** `release.yml:15` and `apkUpdate.ts:229` and `:546` say an APK with no published hash still installs; it is refused (`apkUpdate.ts:564`). `app.config.ts:18` and `ota-update.yml:10` say that mobile data always waits for a tap, on a "card" that no longer exists. `app.config.ts:21` says an update of unknown size downloads by itself on 1.0.0; it waits.
10. **No decision record covers how updates reach users.** `.claude/rules/architecture.md` requires one. `specs/decisions.md` covers only the notification (ADR-032), not Expo's update service, the APK updater or the unsigned updates.
