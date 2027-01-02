# Data Model: The app tour

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

One entry in the phone's small storage: `onboarding.homeTour.v1`. It is not in the notebook or in a backup.

| Value   | Meaning                              |
| ------- | ------------------------------------ |
| missing | Not seen: the tour shows on Home     |
| `1`     | Finished or skipped                  |

| Event                                              | The mark          |
| -------------------------------------------------- | ----------------- |
| "Done" or "Skip"                                   | Set               |
| "App tour" in About                                | Removed           |
| "Delete account", a reinstall                      | Removed           |
| A restore, a merge, a sign-out, an update          | Unchanged         |
| The app is closed in the middle of the tour        | Unchanged         |

The step isn't kept, so an interrupted tour starts again from step 1.

Phones that had 1.1.0 or older can still hold the marks of the four removed tours. Nothing reads them.
