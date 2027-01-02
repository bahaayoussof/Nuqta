# Contract: what TypeScript and the native side agree on

**Date**: 2027-01-02 | **Plan**: [../plan.md](../plan.md)

| Rule | TypeScript (`src/services/notifications/`) | Kotlin (`modules/backup-reminder/`) |
| ---- | ------------------------------------------ | ----------------------------------- |
| A notification whose id starts with `backup-reminder-` is a backup reminder | books under `backup-reminder-ahead-1` … `-8` | shows it under the shared id |
| The shared id is `backup-reminder` | finds and removes the one on screen by it | the tag Android sees |
| `backup-reminder-1` … `-8` are from earlier versions | cancels and removes them | removes them from the screen when a reminder comes |
| Any other id | untouched | passed to the library as it is |

- The text, the channel, the day count and the hidden `target` go through unchanged, so a tap works as it does today.
- The native side reads nothing but the id. It stores and logs nothing.
- The receiver is not exported: no other app can call it.
