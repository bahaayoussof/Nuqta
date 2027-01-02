# Data Model: One backup reminder on screen

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

Nothing new is stored. Only the ids change. The times, texts and choices are in [spec 020's data model](../020-notifications/data-model.md).

| What | Today | With this feature |
| ---- | ----- | ----------------- |
| Booked reminders, up to 8 | `backup-reminder-1` … `-8` | `backup-reminder-ahead-1` … `-8` |
| On screen | the id it was booked under, so up to 8 | `backup-reminder`, so at most 1 |
| New version | `update-<version>` | the same |

## The life of a reminder

| Event | Booked | On screen |
| ----- | ------ | --------- |
| The app books | 8 new ones; the old ids are cancelled | the same one stays |
| One comes | one fewer | it takes the place of the one before; any under an old id goes |
| The user swipes it away | the same | none, until the next one |
| The app is opened, changes still wait | 8 again | the same one stays; of several from before, the newest |
| A backup takes everything, the switch is turned off, or "Delete account" | none | none |
| A phone restart | put back by the library | none, as Android always does |
| The new APK is installed, and not opened | the earlier version's, under the old ids | one, from the next that comes |
