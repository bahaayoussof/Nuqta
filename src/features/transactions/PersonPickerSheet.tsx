import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { CardSheet } from '@/components/CardSheet';
import { OptionList, type OptionListItem } from '@/components/OptionList';
import { useCentredLabel } from '@/components/opticalCentring';
import { SearchInput } from '@/components/SearchInput';
import { knownPeople, personWithName } from '@/features/persons/duplicates';
import { PERSON_NAME_MAX_LENGTH } from '@/features/persons/schemas';
import { normalizeForSearch } from '@/features/persons/search';
import { useSavePerson } from '@/features/persons/usePersons';
import { cleanName, nameProblem } from '@/lib/names';
import { choiceRow, createStyles, spacing, useColors, useLanguageTokens } from '@/theme/tokens';
import type { Person } from '@/types/persons';

/** The value of the row that adds the typed name; no person's id looks like it. */
const ADD = 'add-person';

/** Why a typed name can't be added as it is, as a `persons` text key; null when it can. */
export function typedNameProblem(name: string) {
  if (name.length > PERSON_NAME_MAX_LENGTH) return 'form.nameTooLong' as const;
  const problem = nameProblem(name, 'person');
  if (problem === 'symbols') return 'form.nameSymbols' as const;
  return problem === null ? null : ('form.nameTooShort' as const);
}

export interface PersonPickerSheetProps {
  visible: boolean;
  /** The active people, as rows. */
  options: readonly OptionListItem<string>[];
  persons: readonly Person[];
  selected: string | null;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (id: string) => void;
  /** Someone new was saved from the typed name; the caller selects them and closes. */
  onAdded: (person: Person) => void;
  onClose: () => void;
}

/**
 * The transaction's person picker: one field that searches and adds. A typed name that nobody has
 * gets a last row that saves them by name alone (Zaki, Jan 1); the phone and the rest are added
 * later from their page.
 */
export function PersonPickerSheet({
  visible,
  options,
  persons,
  selected,
  query,
  onQueryChange,
  onSelect,
  onAdded,
  onClose,
}: PersonPickerSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('transactions');
  const { t: tPersons } = useTranslation('persons');
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(typography.secondary.fontSize);
  const { save, unlock, errorKey } = useSavePerson(undefined, onAdded);

  // The sheet stays mounted after a save, so each opening starts unlocked.
  useEffect(() => {
    if (visible) unlock();
  }, [visible, unlock]);

  // Folded once per list, not on every keystroke (review Dec 23, item 3).
  const foldedNames = useMemo(() => options.map((o) => normalizeForSearch(o.label)), [options]);
  const known = useMemo(() => knownPeople(persons), [persons]);

  const name = cleanName(query);
  const folded = normalizeForSearch(name);
  const found = folded === '' ? options : options.filter((_, i) => foldedNames[i].includes(folded));
  const problem = name === '' ? null : typedNameProblem(name);
  const canAdd = name !== '' && problem === null && !personWithName(known, name);
  const rows: readonly OptionListItem<string>[] = canAdd
    ? [
        ...found,
        { value: ADD, label: t('form.addPersonNamed', { name }), icon: 'userPlus', action: true },
      ]
    : found;

  return (
    <CardSheet
      compact
      visible={visible}
      title={t('form.person')}
      closeAccessibilityLabel={t('form.close')}
      onClose={onClose}
      scrolls={false}
      above={
        <View style={styles.above}>
          <SearchInput
            value={query}
            onChangeText={onQueryChange}
            placeholder={t('form.personSearch')}
            clearAccessibilityLabel={t('form.close')}
          />
          {errorKey && name !== '' ? (
            <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
              {tPersons(errorKey)}
            </Text>
          ) : null}
        </View>
      }
    >
      {rows.length === 0 ? (
        <View style={styles.hint}>
          <Text
            accessibilityLiveRegion="polite"
            style={[styles.text, centred, { color: colors.textMuted }]}
          >
            {problem ? tPersons(problem) : t('form.personNew')}
          </Text>
        </View>
      ) : (
        <OptionList
          virtualized
          options={rows}
          selected={selected}
          onSelect={(value) => {
            if (value !== ADD) return onSelect(value);
            // The same save as the person form, with the name alone; one tap run saves once.
            save({ name, phone: null, relationship: null, notes: null });
          }}
        />
      )}
    </CardSheet>
  );
}

const useStyles = createStyles((t) => ({
  above: { gap: spacing.space2 },
  hint: {
    minHeight: choiceRow.height,
    justifyContent: 'center',
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space3,
  },
  text: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
    textAlign: 'center',
  },
}));
