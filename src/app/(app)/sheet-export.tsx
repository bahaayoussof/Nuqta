import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppHeader } from '@/design-system/AppHeader';
import { AppScrollView } from '@/design-system/AppScrollView';
import { Button } from '@/design-system/Button';
import { FormGroup } from '@/design-system/FormGroup';
import { SettingsRow } from '@/design-system/SettingsRow';
import { createStyles, spacing, useColors } from '@/design-system/tokens';
import { countForm } from '@/lib/countForm';
import { todayIso } from '@/lib/dates';
import {
  exportSheet,
  readExportData,
  SheetExportError,
  type SheetExportOutcome,
} from '@/services/export/sheetExportService';

/**
 * Settings → Export to a sheet (owner, Dec 22): one button picks a folder on the phone and saves
 * everything in Nuqta there as a CSV (`features/sheetExport/csvExport`), in the app's language.
 * The screen says how many people and transactions it holds, and, once saved, the file's name.
 */
export default function SheetExportScreen() {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const language = i18n.language === 'en' ? 'en' : 'ar';

  const contents = useQuery({
    queryKey: ['sheetExport', 'contents'],
    queryFn: async () => {
      const { persons, transactions } = await readExportData();
      return { people: persons.length, transactions: transactions.length };
    },
    networkMode: 'always',
  });
  const save = useMutation<SheetExportOutcome, unknown, void>({
    mutationKey: ['sheetExport', 'save'],
    mutationFn: () => exportSheet(language, todayIso()),
    networkMode: 'always',
  });

  const counts = (people: number, transactions: number) =>
    t('settings:sheetExport.counts', {
      people: t(`settings:sheetExport.people.${countForm(people)}`, { n: people }),
      transactions: t(`settings:sheetExport.transactions.${countForm(transactions)}`, {
        n: transactions,
      }),
    });

  const saved = save.data?.status === 'saved' ? save.data : null;
  const empty = contents.data ? contents.data.people + contents.data.transactions === 0 : false;
  const errorKey =
    save.error instanceof SheetExportError && save.error.category === 'read_failed'
      ? 'settings:sheetExport.readFailed'
      : 'settings:sheetExport.writeFailed';

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="detail"
        title={t('settings:sheetExport.title')}
        onBack={() => router.back()}
        backAccessibilityLabel={t('settings:sheetExport.back')}
      />
      <View style={styles.content}>
        <AppScrollView contentContainerStyle={styles.body}>
          <Text style={[styles.text, { color: colors.textSecondary }]}>
            {t('settings:sheetExport.intro')}
          </Text>
          <Text style={[styles.text, { color: colors.textMuted }]}>
            {t('settings:sheetExport.hint')}
          </Text>
          {contents.data ? (
            <FormGroup>
              <SettingsRow
                icon="bill"
                label={counts(contents.data.people, contents.data.transactions)}
              />
            </FormGroup>
          ) : null}
          {contents.isError ? (
            <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
              {t('settings:sheetExport.readFailed')}
            </Text>
          ) : null}
          {empty ? (
            <Text style={[styles.text, { color: colors.textSecondary }]}>
              {t('settings:sheetExport.empty')}
            </Text>
          ) : null}
          {saved ? (
            <View style={styles.summary}>
              <Text style={[styles.strong, { color: colors.success }]}>
                {t('settings:sheetExport.saved', { name: saved.fileName })}
              </Text>
              <Text style={[styles.text, { color: colors.textSecondary }]}>
                {t('settings:sheetExport.savedHint')}
              </Text>
            </View>
          ) : null}
          {save.isError ? (
            <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
              {t(errorKey)}
            </Text>
          ) : null}
        </AppScrollView>
        <View style={[styles.actions, { paddingBottom: insets.bottom + spacing.space6 }]}>
          {saved ? (
            <Button label={t('settings:sheetExport.finish')} onPress={() => router.back()} />
          ) : null}
          <Button
            label={t(saved ? 'settings:sheetExport.again' : 'settings:sheetExport.button')}
            variant={saved ? 'secondary' : 'primary'}
            disabled={!contents.isSuccess || empty || save.isPending}
            loading={save.isPending}
            onPress={() => save.mutate()}
          />
        </View>
      </View>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  screen: { flex: 1 },
  content: { flex: 1 },
  body: { padding: spacing.space4, gap: spacing.space4 },
  summary: { gap: spacing.space2, alignItems: 'flex-start' },
  actions: { paddingHorizontal: spacing.space6, paddingTop: spacing.space3, gap: spacing.space3 },
  text: { fontFamily: t.fontFamily, ...t.typography.body, textAlign: 'auto' },
  strong: { fontFamily: t.fontFamily, ...t.typography.bodyStrong, textAlign: 'auto' },
}));
