# Quickstart: checking the app tour

**Date**: 2027-01-02 | **Plan**: [plan.md](plan.md)

> **Retroactive.** A guide for checking that the shipped feature works. It is not a record of a test.

## Automated tests

```sh
npx jest tests/unit/onboarding tests/integration/settings/settings-screen tests/integration/home
```

Expected: every test passes.

## On a phone

Use sample people and amounts only.

1. **First open**: install, and pass the start screen. Expected: the tour starts on Home, and each step lights the part its text describes.
2. **Taps and Back**: on step 1, tap the dark area. Expected: nothing happens. On step 2, go back. Expected: the tour closes like "Skip", Home is at its top, and the tour doesn't show after closing and opening the app.
3. **Interrupted**: on step 2, close the app and open it. Expected: step 1 again.
4. **Finish**: go to the last step. Expected: only "Done" is there. Tap it, then close and open the app. Expected: no tour.
5. **Replay**: tap "App tour" in About. Expected: Home opens with the tour. "Skip" closes it.
6. **The other language**: change the language and replay. Expected: in Arabic a swipe to the right is next; in English, to the left.
7. **Largest font, smallest screen**: replay with the phone's largest font. Expected: every text can be read in full, and the buttons are in view. The card may cover a little of the lit part.
8. **A screen reader**: replay with TalkBack on. Expected: each step is read when it opens, with its number.
9. **"Delete account"**: use it with sample data, then start again. Expected: the tour shows.
10. **"Remove animations"**: turn it on and replay. Expected: the card and the dots change at once, with no slide.
