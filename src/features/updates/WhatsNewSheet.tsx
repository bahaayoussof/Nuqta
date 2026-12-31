import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { useCentredWords } from '@/components/opticalCentring';
import type { ChangelogItem } from '@/content/changelog';
import { useBackupState, useConflictSheet } from '@/features/backup/useBackup';
import { createStyles, radius, spacing, useColors } from '@/theme/tokens';

import { useCloseWhatsNew, useWhatsNew } from './whatsNew';

/**
 * What the update brought, on the first open after it (see whatsNew.ts). It comes after the backup
 * conflict, which asks for a decision. One version is named beside the title; when several are
 * shown, each group also carries its own label.
 */
export function WhatsNewSheet() {
  const { t } = useTranslation();
  const styles = useStyles();
  const { data } = useWhatsNew();
  const close = useCloseWhatsNew();
  const { data: backup, isPending: backupPending } = useBackupState();
  const conflictDismissed = useConflictSheet((s) => s.dismissed);

  if (!data) return null;
  const conflictOpen = Boolean(backup?.conflict) && !conflictDismissed;
  const { version, releases, open } = data;

  return (
    <BottomSheet
      visible={open && !backupPending && !conflictOpen}
      title={t('changelog:title')}
      titleNote={version}
      closeAccessibilityLabel={t('changelog:close')}
      onClose={close}
      primaryAction={{ label: t('changelog:done'), onPress: close }}
    >
      <View style={styles.list}>
        {releases.map((release) => (
          <View key={release.version} style={styles.group}>
            {releases.length > 1 ? <VersionLabel version={release.version} /> : null}
            {release.items.map((item) => (
              <Item key={item.titleKey} item={item} />
            ))}
          </View>
        ))}
      </View>
    </BottomSheet>
  );
}

function VersionLabel({ version }: { version: string }) {
  const { t } = useTranslation();
  const styles = useStyles();
  const colors = useColors();
  return (
    <Text accessibilityRole="header" style={[styles.version, { color: colors.textMuted }]}>
      {t('changelog:version', { version })}
    </Text>
  );
}

function Item({ item }: { item: ChangelogItem }) {
  const { t } = useTranslation();
  const styles = useStyles();
  // Beside the dot; the size is `styles.title`'s.
  const centred = useCentredWords(15);
  const colors = useColors();
  return (
    <View accessible style={styles.item}>
      <View testID="whats-new-dot" style={[styles.dot, { backgroundColor: colors.textMuted }]} />
      <View style={styles.itemText}>
        <Text style={[styles.title, centred(t(item.titleKey)), { color: colors.textPrimary }]}>
          {t(item.titleKey)}
        </Text>
        <Text style={[styles.desc, { color: colors.textMuted }]}>{t(item.descKey)}</Text>
      </View>
    </View>
  );
}

const DOT = 6;
const TITLE_LINE = 22;

const useStyles = createStyles((t) => ({
  list: {
    padding: spacing.space4,
    gap: spacing.space6,
  },
  group: {
    gap: spacing.space4,
  },
  // Start-aligned through the layout direction (bug-035), not `textAlign`: right in Arabic.
  version: {
    fontFamily: t.fontFamily,
    ...t.typography.caption,
    alignSelf: 'flex-start',
  },
  // The dot comes first in the row, so it sits on the start edge in both directions.
  item: {
    flexDirection: 'row',
    gap: spacing.space3,
  },
  // Centred on the title's first line.
  dot: {
    width: DOT,
    height: DOT,
    borderRadius: radius.full,
    marginTop: (TITLE_LINE - DOT) / 2,
  },
  itemText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: spacing.space1 / 2,
  },
  title: {
    fontFamily: t.fontFamily,
    fontSize: 15,
    lineHeight: TITLE_LINE,
    fontWeight: '500',
  },
  desc: {
    fontFamily: t.fontFamily,
    fontSize: 12.5,
    lineHeight: 19,
  },
}));
