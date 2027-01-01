import { useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { CardSheet } from '@/components/CardSheet';
import { OptionList, type OptionListItem } from '@/components/OptionList';
import { useCentredLabel } from '@/components/opticalCentring';
import { SearchInput } from '@/components/SearchInput';
import { OCCASION_ICON } from '@/features/occasions/occasionIcon';
import { useSaveOccasion } from '@/features/occasions/useOccasions';
import { normalizeForSearch } from '@/lib/search';
import { choiceRow, createStyles, spacing, useColors, useLanguageTokens } from '@/theme/tokens';
import { OCCASION_TITLE_MAX_LENGTH, type Occasion } from '@/types/occasions';

/** The value of the row that adds the typed name; no occasion's id looks like it. */
const ADD = 'add-occasion';

export interface OccasionPickerSheetProps {
  visible: boolean;
  /** "No occasion" (value `''`) and the active occasions, as rows. */
  options: readonly OptionListItem<string>[];
  selected: string;
  query: string;
  onQueryChange: (query: string) => void;
  onSelect: (id: string) => void;
  /** A new occasion was saved from the typed name; the caller selects it and closes. */
  onAdded: (occasion: Occasion) => void;
  onClose: () => void;
}

/**
 * The transaction's occasion picker: one field that searches and adds, as the person's does. A
 * typed name that no occasion has gets a last row that saves it by name alone (Zaki, Jan 1); the
 * date and the note are added later from its page.
 */
export function OccasionPickerSheet({
  visible,
  options,
  selected,
  query,
  onQueryChange,
  onSelect,
  onAdded,
  onClose,
}: OccasionPickerSheetProps) {
  const styles = useStyles();
  const colors = useColors();
  const { t } = useTranslation('transactions');
  const { t: tOccasions } = useTranslation('occasions');
  const { typography } = useLanguageTokens();
  const centred = useCentredLabel(typography.secondary.fontSize);
  const { save, unlock, errorKey } = useSaveOccasion(undefined, onAdded);

  // The sheet stays mounted after a save, so each opening starts unlocked.
  useEffect(() => {
    if (visible) unlock();
  }, [visible, unlock]);

  // Folded once per list, not on every keystroke.
  const foldedNames = useMemo(() => options.map((o) => normalizeForSearch(o.label)), [options]);

  const name = query.trim();
  const folded = normalizeForSearch(name);
  // While searching, "no occasion" is not a result.
  const found =
    folded === ''
      ? options
      : options.filter((o, i) => o.value !== '' && foldedNames[i].includes(folded));
  const tooLong = name.length > OCCASION_TITLE_MAX_LENGTH;
  const taken = options.some((o, i) => o.value !== '' && foldedNames[i] === folded);
  const canAdd = folded !== '' && !tooLong && !taken;
  const rows: readonly OptionListItem<string>[] = canAdd
    ? [
        ...found,
        {
          value: ADD,
          label: t('form.addOccasionNamed', { name }),
          icon: OCCASION_ICON,
          action: true,
        },
      ]
    : found;

  return (
    <CardSheet
      compact
      visible={visible}
      title={t('form.occasion')}
      closeAccessibilityLabel={t('form.close')}
      onClose={onClose}
      scrolls={false}
      above={
        <View style={styles.above}>
          <SearchInput
            value={query}
            onChangeText={onQueryChange}
            placeholder={t('form.occasionSearch')}
            clearAccessibilityLabel={t('form.close')}
          />
          {errorKey && name !== '' ? (
            <Text accessibilityRole="alert" style={[styles.text, { color: colors.error }]}>
              {tOccasions(errorKey)}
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
            {tooLong ? tOccasions('form.titleTooLong') : tOccasions('noResults.title')}
          </Text>
        </View>
      ) : (
        <OptionList
          virtualized
          options={rows}
          selected={selected}
          onSelect={(value) => {
            if (value !== ADD) return onSelect(value);
            // What the add form would save with the name alone; one tap run saves once.
            save({ title: name, type: 'other', date: null, notes: null });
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
