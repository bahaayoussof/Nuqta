import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, View } from 'react-native';

import { BottomSheet } from '@/components/BottomSheet';
import { TextInput } from '@/components/TextInput';
import { countForm } from '@/lib/countForm';
import { formatShortLocalDate } from '@/lib/dates';
import { formatAmount } from '@/lib/money';
import { createStyles, hairlineWidth, spacing, useColors } from '@/theme/tokens';

import {
  type AppOccasion,
  intoId,
  newName,
  type OccasionChoice,
  type OccasionEntry,
} from './occasions';

type Done = Pick<OccasionChoice, 'createNew' | 'name' | 'intoId'>;

const NTH = ['first', 'second', 'third', 'fourth'] as const;
const nth = (n: number) => NTH[n - 1] ?? 'other';

/**
 * For an occasion already in Nuqta (Zaki, Dec 27): add into it, or make another with the same name,
 * which can be changed here. With several of that name and date there, one row for each to add
 * into, told apart by what it holds and when it was added (Zaki, Dec 28).
 */
export function OccasionChoiceSheet({
  entry,
  choice,
  onClose,
  onDone,
}: {
  entry: OccasionEntry | null;
  choice: OccasionChoice;
  onClose: () => void;
  onDone: (done: Done) => void;
}) {
  // Every opening starts from the choice as it is; the last one stays while the sheet slides out.
  const [last, setLast] = useState({ entry, open: entry !== null, opening: 0 });
  if (entry !== null && !(last.open && last.entry === entry)) {
    setLast({ entry, open: true, opening: last.opening + 1 });
  } else if (entry === null && last.open) {
    setLast({ ...last, open: false });
  }
  return last.entry ? (
    <ChoiceSheet
      key={last.opening}
      entry={last.entry}
      choice={choice}
      visible={last.open}
      onClose={onClose}
      onDone={onDone}
    />
  ) : null;
}

function ChoiceSheet({
  entry,
  choice,
  visible,
  onClose,
  onDone,
}: {
  entry: OccasionEntry;
  choice: OccasionChoice;
  visible: boolean;
  onClose: () => void;
  onDone: (done: Done) => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const { t, i18n } = useTranslation(['settings', 'occasions']);
  const [createNew, setCreateNew] = useState(choice.createNew);
  const [picked, setPicked] = useState(() => intoId(entry, choice));
  const [name, setName] = useState(() => newName(entry, choice));
  const several = entry.several.length > 0;

  const holds = (o: AppOccasion) =>
    [
      ...(o.count > 0
        ? [
            t(`occasions:row.transactions.${countForm(o.count)}`, { n: o.count }),
            `\u2066${formatAmount(BigInt(o.totalMinor), i18n.language === 'en' ? 'en' : 'ar')}\u2069`,
          ]
        : [t('sheetImport.occasions.noTransactions')]),
      t('sheetImport.occasions.addedOn', {
        date: formatShortLocalDate(Date.parse(o.created_at), i18n.language),
      }),
    ].join(' • ');

  // Where each row adds into; null: another occasion is made.
  const options: { into: string | null; label: string; caption: string }[] = [
    ...(several
      ? entry.several.map((o, i) => ({
          into: o.id,
          label: t(`sheetImport.occasions.nth.${nth(i + 1)}`, {
            name: entry.occasion.title,
            n: i + 1,
          }),
          caption: holds(o),
        }))
      : [
          {
            into: entry.existingId,
            label: t('sheetImport.occasions.addInto'),
            caption: t('sheetImport.occasions.addIntoHint'),
          },
        ]),
    {
      into: null,
      label: t('sheetImport.occasions.createNew'),
      caption: several
        ? t(`sheetImport.occasions.createNewNth.${nth(Math.max(3, entry.several.length + 1))}`)
        : t(
            entry.occasion.date
              ? 'sheetImport.occasions.createNewHint'
              : 'sheetImport.occasions.createNewHintNoDate',
          ),
    },
  ];

  return (
    <BottomSheet
      visible={visible}
      title={t(
        several ? 'sheetImport.occasions.severalTitle' : 'sheetImport.occasions.choiceTitle',
      )}
      closeAccessibilityLabel={t('sheetImport.close')}
      onClose={onClose}
      primaryAction={{
        label: t('sheetImport.occasions.done'),
        onPress: () => onDone({ createNew, name: createNew ? name.trim() : null, intoId: picked }),
        disabled: createNew && name.trim() === '',
      }}
    >
      <View accessibilityRole="radiogroup">
        {options.map(({ into, label, caption }, i) => {
          const selected = into === null ? createNew : !createNew && into === picked;
          return (
            <Pressable
              key={label}
              onPress={() => {
                setCreateNew(into === null);
                if (into !== null) setPicked(into);
              }}
              accessibilityRole="radio"
              accessibilityLabel={`${label}, ${caption}`}
              accessibilityState={{ selected, checked: selected }}
              style={[
                styles.option,
                i > 0 && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
              ]}
            >
              <View
                style={[
                  styles.radio,
                  { borderColor: selected ? colors.primary : colors.borderStrong },
                ]}
              >
                {selected ? (
                  <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                ) : null}
              </View>
              <View style={styles.text}>
                <Text style={[styles.label, { color: colors.textPrimary }]}>{label}</Text>
                <Text style={[styles.caption, { color: colors.textMuted }]}>{caption}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      {createNew ? (
        <View style={styles.name}>
          <TextInput label={t('sheetImport.occasions.name')} value={name} onChangeText={setName} />
        </View>
      ) : null}
    </BottomSheet>
  );
}

const useStyles = createStyles((t) => ({
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space3,
    paddingHorizontal: spacing.space4,
    paddingVertical: spacing.space2,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dot: { width: 10, height: 10, borderRadius: 5 },
  text: { flex: 1, alignItems: 'flex-start' },
  label: { fontFamily: t.fontFamily, ...t.typography.bodyStrong },
  caption: { fontFamily: t.fontFamily, ...t.typography.caption },
  name: { paddingHorizontal: spacing.space4, paddingBottom: spacing.space4 },
}));
