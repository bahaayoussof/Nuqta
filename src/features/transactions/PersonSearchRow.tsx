import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { SearchInput } from '@/components/SearchInput';
import { createStyles, hairlineWidth, spacing, useCardShadow, useColors } from '@/theme/tokens';

/**
 * The top of the person picker (Zaki's design, Dec 24): the search, and at its end edge a round
 * button that adds someone new, in the primary button's colours. The button is as tall as the
 * field, which grows with the text size, so its size is the field's measured height. The name typed
 * in the search goes with it (improvement 7).
 */
export function PersonSearchRow({
  query,
  onQueryChange,
  onAdd,
}: {
  query: string;
  onQueryChange: (query: string) => void;
  onAdd: (name: string) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const shadow = useCardShadow();
  const { t } = useTranslation('transactions');
  const [measured, setMeasured] = useState<number | null>(null);
  const size = measured ?? styles.field.minHeight;
  const name = query.trim();

  return (
    <View style={styles.row}>
      <View style={styles.search} onLayout={(e) => setMeasured(e.nativeEvent.layout.height)}>
        <SearchInput
          value={query}
          onChangeText={onQueryChange}
          placeholder={t('form.personSearch')}
          clearAccessibilityLabel={t('form.close')}
        />
      </View>
      <Pressable
        testID="add-person"
        onPress={() => onAdd(name)}
        accessibilityRole="button"
        accessibilityLabel={name ? t('form.addPersonNamed', { name }) : t('persons:form.addTitle')}
        style={({ pressed }) => [
          styles.add,
          shadow,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: colors.primary,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Icon name="userPlus" color={colors.primaryText} />
      </Pressable>
    </View>
  );
}

const useStyles = createStyles((t) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.space3 },
  search: { flex: 1 },
  // The field at the normal text size, until it is measured.
  field: { minHeight: t.typography.body.lineHeight + 2 * (spacing.space3 + hairlineWidth) },
  add: { alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
}));
