import { useRouter, type Href } from 'expo-router';
import { UserPlus, Users } from 'lucide-react-native';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppHeader } from '@/design-system/AppHeader';
import { Button } from '@/design-system/Button';
import { EmptyState } from '@/design-system/EmptyState';
import { FormGroup } from '@/design-system/FormGroup';
import { PersonRow } from '@/design-system/PersonRow';
import { SearchInput } from '@/design-system/SearchInput';
import { Toast } from '@/design-system/Toast';
import { fontFamily, spacing, typography, useColors } from '@/design-system/tokens';
import { matchesSearch } from '@/features/persons/search';
import { useMutationToast } from '@/features/persons/useMutationToast';
import { personsMutationKeys, usePersons } from '@/features/persons/usePersons';

/**
 * Persons List (spec US1/US2, DESIGN.md §27, Stitch `persons_list_canonical`): root header with
 * the add action, name search, section header, persons on one grouped surface, balance footnote.
 * Loading / error / empty / no-results follow the shared states (§43). Not built: filter
 * chips/filter action (DA1), row caption line (DA4).
 */
export default function PersonsScreen() {
  const { t } = useTranslation('persons');
  const colors = useColors();
  const router = useRouter();
  const { persons, loading, error, retry } = usePersons();
  const [query, setQuery] = useState('');
  const visible = persons.filter((person) => matchesSearch(person.name, query));

  // "تم حفظ الشخص" / "تم حذف الشخص" after returning from a save or a delete.
  const saved = useMutationToast(personsMutationKeys.save);
  const deleted = useMutationToast(personsMutationKeys.archive);

  const addPerson = () => router.push('/person/new' as Href);

  let body;
  if (loading) {
    body = <ActivityIndicator color={colors.primary} style={styles.loading} />;
  } else if (error) {
    body = (
      <View style={styles.error}>
        <Text style={[styles.errorText, { color: colors.textSecondary }]}>
          {t(error === 'errors.network' ? error : 'loadFailed')}
        </Text>
        <Button label={t('retry')} variant="secondary" fullWidth={false} onPress={retry} />
      </View>
    );
  } else if (persons.length === 0) {
    body = (
      <EmptyState
        title={t('empty.title')}
        body={t('empty.body')}
        actionLabel={t('empty.action')}
        onAction={addPerson}
      />
    );
  } else if (visible.length === 0) {
    body = (
      <EmptyState
        title={t('noResults.title')}
        actionLabel={t('noResults.action')}
        onAction={() => setQuery('')}
      />
    );
  } else {
    body = (
      <>
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
            {t('sectionTitle')}
          </Text>
          <Text style={[styles.caption, { color: colors.textMuted }]}>
            {t('sortedAlphabetically')}
          </Text>
        </View>

        <FormGroup>
          {visible.map((person) => (
            <PersonRow
              key={person.id}
              name={person.name}
              balanceMinor={person.balanceMinor}
              status={person.status}
              onPress={() => router.push(`/person/${person.id}` as Href)}
            />
          ))}
        </FormGroup>

        <Text style={[styles.caption, styles.footnote, { color: colors.textMuted }]}>
          {t('balanceFootnote')}
        </Text>
      </>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <AppHeader
        variant="root"
        title={t('title')}
        subtitle={t('subtitle')}
        leadingIcon={Users}
        trailing={
          <Button
            label={t('add')}
            icon={UserPlus}
            size="compact"
            fullWidth={false}
            onPress={addPerson}
          />
        }
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Toast visible={saved} message={t('toast.saved')} />
        <Toast visible={deleted} message={t('toast.deleted')} />
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder={t('searchPlaceholder')}
          clearAccessibilityLabel={t('searchClear')}
        />
        {body}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    gap: spacing.space4,
    padding: spacing.space4,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
    fontWeight: typography.bodyStrong.fontWeight,
  },
  caption: {
    fontFamily,
    fontSize: typography.caption.fontSize,
    lineHeight: typography.caption.lineHeight,
  },
  footnote: {
    textAlign: 'center',
  },
  loading: {
    paddingVertical: spacing.space8,
  },
  error: {
    alignItems: 'center',
    gap: spacing.space3,
    paddingVertical: spacing.space8,
  },
  errorText: {
    fontFamily,
    fontSize: typography.body.fontSize,
    lineHeight: typography.body.lineHeight,
    textAlign: 'center',
  },
});
