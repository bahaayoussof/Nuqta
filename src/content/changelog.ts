/**
 * What each version brought, for the "What's new" sheet (features/updates/WhatsNewSheet). Content
 * only: a release adds one block here and its texts in `i18n/locales/{ar,en}/changelog.json`.
 *
 * The key is the APK's version (`version` in app.json), three numbers. Order does not matter: the
 * sheet sorts by version. A block for a version newer than the installed APK waits until that APK is
 * installed, so an update over the air can carry it early. A version with nothing to tell needs no
 * block.
 */
export interface ChangelogItem {
  /** Full i18n keys, so the completeness test finds a text missing in either language. */
  titleKey: string;
  descKey: string;
}

export type Changelog = Readonly<Record<string, readonly ChangelogItem[]>>;

export const CHANGELOG: Changelog = {
  '1.0.2': [
    { titleKey: 'changelog:v102.backup.title', descKey: 'changelog:v102.backup.desc' },
    { titleKey: 'changelog:v102.recovery.title', descKey: 'changelog:v102.recovery.desc' },
    { titleKey: 'changelog:v102.saving.title', descKey: 'changelog:v102.saving.desc' },
    { titleKey: 'changelog:v102.sheet.title', descKey: 'changelog:v102.sheet.desc' },
    { titleKey: 'changelog:v102.reading.title', descKey: 'changelog:v102.reading.desc' },
  ],
};
