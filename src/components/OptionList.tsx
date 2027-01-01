import { Pressable, Text, View } from 'react-native';

import { AppFlatList } from './AppFlatList';
import { Icon, type IconName } from './Icon';
import { IconWords } from './IconWords';
import { useCentredLabel } from './opticalCentring';
import {
  choiceRow,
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
  /** A row that does something (add a person) rather than one of the choices: heavier words. */
  action?: boolean;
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
  const row = (
    { value, label, icon: iconName, caption, disabled, tag, count, action }: OptionListItem<T>,
    index: number,
  ) => {
    const isSelected = value === selected;
    return (
      <Pressable
        key={value}
        onPress={() => onSelect(value)}
        disabled={disabled}
        accessibilityRole={action ? 'button' : 'radio'}
        accessibilityLabel={[label, caption, tag, count]
          .filter((part) => part !== undefined && part !== null && part !== '')
          .join(', ')}
        accessibilityState={
          action ? undefined : { selected: isSelected, checked: isSelected, disabled: !!disabled }
        }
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
          {/* Beside the icon and the tick. */}
          <IconWords
            middle="body"
            stacked={Boolean(caption)}
            style={[
              styles.label,
              (isSelected || action) && styles.selectedLabel,
              { color: colors.textPrimary },
            ]}
          >
            {label}
          </IconWords>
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
          <IconWords middle="digits" style={[styles.count, { color: colors.textMuted }]}>
            {count}
          </IconWords>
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
    // One line stands `choiceRow.height`; a name with a caption under it takes what its two lines need.
    minHeight: choiceRow.height,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space1,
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
