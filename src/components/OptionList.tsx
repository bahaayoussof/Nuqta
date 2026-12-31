import { Pressable, Text, View } from 'react-native';

import { AppFlatList } from './AppFlatList';
import { Icon, type IconName } from './Icon';
import { useCentredLabel, useCentredWords } from './opticalCentring';
import {
  createStyles,
  hairlineWidth,
  icon,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * Shared OptionList (DESIGN.md §22, research R6): single-choice rows for a `CardSheet`, padded and
 * divided like the Home add sheet's rows — optional
 * leading icon, label, `Check` on the selected one. Each row is a radio with its selected state;
 * a tap calls `onSelect` (the caller applies and closes).
 */
export interface OptionListItem<T extends string> {
  value: T;
  label: string;
  icon?: IconName;
  /** Optional muted second line (005 person picker: relationship or phone). */
  caption?: string | null;
  /** Shown greyed and can't be picked (import: a meaning another column already has). */
  disabled?: boolean;
  /** Short muted tag at the end of the row, such as "مستخدم". */
  tag?: string | null;
  /** How many rows the choice holds, at the row's end (the filter sheet). */
  count?: number;
}

export interface OptionListProps<T extends string> {
  options: readonly OptionListItem<T>[];
  selected: T | null;
  onSelect: (value: T) => void;
  /**
   * For lists that can be long (people, occasions): only the rows on screen are drawn, and the list
   * scrolls by itself, so its sheet must not (`CardSheet scrolls={false}`; audit Dec 24, #35).
   */
  virtualized?: boolean;
}

export function OptionList<T extends string>({
  options,
  selected,
  onSelect,
  virtualized = false,
}: OptionListProps<T>) {
  const styles = useStyles();
  const colors = useColors();
  const { typography } = useLanguageTokens();
  const centredTag = useCentredLabel(typography.caption.fontSize);
  // Beside the icon and the tick. With a caption under it, the two lines are centred as they are.
  const centredLabel = useCentredWords(typography.body.fontSize);
  const centredCount = useCentredLabel(typography.secondary.fontSize);
  const row = (
    { value, label, icon: iconName, caption, disabled, tag, count }: OptionListItem<T>,
    index: number,
  ) => {
    const isSelected = value === selected;
    return (
      <Pressable
        key={value}
        onPress={() => onSelect(value)}
        disabled={disabled}
        accessibilityRole="radio"
        accessibilityLabel={[label, caption, tag, count]
          .filter((part) => part !== undefined && part !== null && part !== '')
          .join(', ')}
        accessibilityState={{ selected: isSelected, checked: isSelected, disabled: !!disabled }}
        style={({ pressed }) => [
          styles.row,
          index > 0 && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
          pressed && !disabled && { backgroundColor: colors.surfaceSubtle },
          disabled && styles.disabled,
        ]}
      >
        {iconName ? (
          <Icon name={iconName} size={icon.size - spacing.space1} color={colors.textSecondary} />
        ) : null}
        <View style={styles.text}>
          <Text
            style={[
              styles.label,
              isSelected && styles.selectedLabel,
              !caption && centredLabel(label),
              { color: colors.textPrimary },
            ]}
          >
            {label}
          </Text>
          {caption ? (
            <Text style={[styles.caption, { color: colors.textMuted }]} numberOfLines={1}>
              {caption}
            </Text>
          ) : null}
        </View>
        {tag ? (
          <View style={[styles.tag, { borderColor: colors.divider }]}>
            <Text style={[styles.tagText, centredTag, { color: colors.textMuted }]}>{tag}</Text>
          </View>
        ) : null}
        {count !== undefined ? (
          <Text style={[styles.count, centredCount, { color: colors.textMuted }]}>{count}</Text>
        ) : null}
        {isSelected ? (
          <Icon name="check" size={icon.size - spacing.space1} color={colors.textPrimary} />
        ) : count !== undefined ? (
          // The tick's room, so that the counts stay in one column.
          <View style={styles.tickRoom} />
        ) : null}
      </Pressable>
    );
  };
  if (!virtualized) return <View accessibilityRole="radiogroup">{options.map(row)}</View>;
  return (
    <AppFlatList
      accessibilityRole="radiogroup"
      data={options}
      extraData={selected}
      keyExtractor={(option) => option.value}
      renderItem={({ item, index }) => row(item, index)}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={14}
    />
  );
}

const useStyles = createStyles((t) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    minHeight: spacing.space10 + spacing.space1,
    padding: spacing.space4,
  },
  // `flex-start`: Text children keep the language start edge in RTL (bug-035).
  text: {
    flex: 1,
    alignItems: 'flex-start',
  },
  label: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
  },
  caption: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  tag: {
    borderWidth: hairlineWidth,
    borderRadius: spacing.space2,
    paddingHorizontal: spacing.space2,
  },
  tagText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
  },
  count: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.secondary.fontSize,
    lineHeight: t.typography.secondary.lineHeight,
  },
  tickRoom: { width: icon.size - spacing.space1 },
  disabled: {
    opacity: 0.45,
  },
  selectedLabel: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
}));
