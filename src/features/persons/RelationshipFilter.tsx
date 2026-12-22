import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text } from 'react-native';

import { CardSheet } from '@/design-system/CardSheet';
import { Icon } from '@/design-system/Icon';
import { OptionList, type OptionListItem } from '@/design-system/OptionList';
import {
  createStyles,
  elevation,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
  useElevationScheme,
} from '@/design-system/tokens';
import type { RelationshipGroup } from '@/services/persons/personsRepository';

/**
 * Which persons the relationship filter keeps: `undefined` everyone, `null` those with no
 * relationship, else one group's folded key (`relationship_norm`).
 */
export type RelationshipSelection = string | null | undefined;

type OptionValue = 'all' | 'none' | `group:${string}`;

const toOption = (selection: RelationshipSelection): OptionValue =>
  selection === undefined ? 'all' : selection === null ? 'none' : `group:${selection}`;

const fromOption = (value: OptionValue): RelationshipSelection =>
  value === 'all' ? undefined : value === 'none' ? null : value.slice('group:'.length);

/**
 * True when the selection still names something to filter by: a group that still exists, or
 * "no relationship" while someone still has none. A stale one (its last person was edited or
 * deleted) goes back to everyone.
 */
export function isRelationshipSelectionValid(
  selection: RelationshipSelection,
  data: { groups: RelationshipGroup[]; none: number },
): boolean {
  if (selection === undefined) return true;
  if (selection === null) return data.none > 0;
  return data.groups.some((group) => group.key === selection);
}

/**
 * Persons tab relationship filter (owner, 2026-12-22): one chip that opens a sheet of the
 * relationships the user actually typed, folded so `أخ` and `اخ` are one group, most people
 * first, each with its count, plus "no relationship". The chip turns primary and shows the group
 * while one is picked. Relationship stays free text, so there is no fixed family/friends/work
 * list and no schema change.
 */
export function RelationshipFilter({
  data,
  total,
  selected,
  onSelect,
}: {
  data: { groups: RelationshipGroup[]; none: number };
  /** Every active person, for the "all" row. */
  total: number;
  selected: RelationshipSelection;
  onSelect: (selection: RelationshipSelection) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  const { t } = useTranslation('persons');
  const [open, setOpen] = useState(false);
  const count = (n: number) => String(n);

  const options: OptionListItem<OptionValue>[] = [
    { value: 'all', label: t('relationshipFilter.all'), tag: count(total) },
    ...data.groups.map((group) => ({
      value: `group:${group.key}` as const,
      label: group.label,
      tag: count(group.count),
    })),
    ...(data.none > 0
      ? [{ value: 'none' as const, label: t('relationshipFilter.none'), tag: count(data.none) }]
      : []),
  ];

  const isActive = selected !== undefined;
  const picked = options.find((option) => option.value === toOption(selected));
  const label = isActive && picked ? picked.label : t('relationshipFilter.chip');

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={
          isActive && picked
            ? t('relationshipFilter.chipActiveA11y', { label: picked.label })
            : t('relationshipFilter.chip')
        }
        accessibilityState={{ selected: isActive }}
        hitSlop={spacing.space1}
        style={[
          styles.chip,
          isActive
            ? { backgroundColor: colors.primary }
            : scheme === 'light'
              ? {
                  backgroundColor: colors.surfaceSubtle,
                  borderWidth: hairlineWidth,
                  borderColor: colors.borderDefault,
                }
              : { backgroundColor: colors.surface, ...elevation.elevation1[scheme] },
        ]}
      >
        <Icon
          name="userHeart"
          size={icon.size - spacing.space2}
          color={isActive ? colors.primaryText : colors.textSecondary}
        />
        <Text
          numberOfLines={1}
          style={[styles.label, { color: isActive ? colors.primaryText : colors.textSecondary }]}
        >
          {isActive && picked?.tag ? `${label} (${picked.tag})` : label}
        </Text>
      </Pressable>
      <CardSheet
        visible={open}
        title={t('relationshipFilter.sheetTitle')}
        closeAccessibilityLabel={t('form.close')}
        onClose={() => setOpen(false)}
      >
        <OptionList
          options={options}
          selected={toOption(selected)}
          onSelect={(value) => {
            onSelect(fromOption(value));
            setOpen(false);
          }}
        />
      </CardSheet>
    </>
  );
}

const useStyles = createStyles((t) => ({
  chip: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space1,
    maxWidth: '100%',
    borderRadius: radius.full,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space1,
  },
  label: {
    flexShrink: 1,
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: t.isArabic ? t.typography.headline.fontWeight : t.typography.title.fontWeight,
  },
}));
