import { useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Keyboard, Pressable, Text, View } from 'react-native';

import {
  countryFlag,
  countryList,
  defaultCountry,
  dialCode,
  formatAsYouType,
  searchCountries,
  withoutCountryCode,
  type Country,
  type CountryCode,
} from '@/lib/phone';

import { BottomSheet } from '@/components/BottomSheet';
import { Icon } from '@/components/Icon';
import { useCentredLabel } from '@/components/opticalCentring';
import { SearchInput } from '@/components/SearchInput';
import { StateView } from '@/components/StateView';
import { TextInput } from '@/components/TextInput';
import {
  createStyles,
  hairlineWidth,
  icon,
  radius,
  spacing,
  useColors,
  useLanguageTokens,
} from '@/theme/tokens';

/**
 * The one phone input (grouped row): country button (flag + dial code) opening a searchable
 * country sheet, the number formatted as it is typed. A whole number typed or pasted with its
 * country's code picks that country and leaves the field with the number alone. Validation and
 * E.164 belong to the form's schema (`@/lib/phone`); this field only edits the text and the country.
 */
export interface PhoneFieldProps {
  label: string;
  placeholder?: string;
  value: string;
  onChangeText: (text: string) => void;
  onBlur?: () => void;
  onFocus?: () => void;
  errorText?: string;
  helperText?: string;
  country: CountryCode;
  onCountryChange: (country: CountryCode) => void;
  countryTitle: string;
  searchPlaceholder: string;
  closeAccessibilityLabel: string;
  noResultsText: string;
  /** Sheet sections: the device's country, then every other country. */
  sectionTitles: { device: string; all: string };
}

// Fixed heights: `getItemLayout` lets the list open straight at the selected country.
const ROW_HEIGHT = 56;
// Section gap (space6) + the Settings section title (caption line 16 + space2 below).
const HEADER_HEIGHT = spacing.space6 + 16 + spacing.space2;
const SEARCH_HEIGHT = 44;
const FLAG_WIDTH = 24;
const MARGIN = spacing.space4;
const PADDING = spacing.space4;
const GAP = spacing.space3;
// Dial codes stay `+20` inside Arabic text (LRI … PDI).
const ltr = (text: string) => `${String.fromCharCode(0x2066)}${text}${String.fromCharCode(0x2069)}`;

type Item =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'row'; key: string; country: Country; first: boolean; last: boolean };

export function PhoneField({
  value,
  onChangeText,
  country,
  onCountryChange,
  onBlur,
  countryTitle,
  searchPlaceholder,
  closeAccessibilityLabel,
  noResultsText,
  sectionTitles,
  ...input
}: PhoneFieldProps) {
  const styles = useStyles();
  // Level with the number beside it, which `TextInput` lowers.
  const centredCode = useCentredLabel(useLanguageTokens().typography.body.fontSize);
  const colors = useColors();
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const list = useRef<FlatList<Item>>(null);
  // A stored number that is only looked at stays as it is.
  const edited = useRef(false);

  const countries = useMemo(() => countryList(i18n.language), [i18n.language]);
  const current = countries.find((c) => c.code === country);

  // Each country once: the device's country only in its own section.
  const items = useMemo(() => {
    const out: Item[] = [];
    const card = (rows: Country[]) =>
      rows.forEach((c, i) =>
        out.push({
          kind: 'row',
          key: c.code,
          country: c,
          first: i === 0,
          last: i === rows.length - 1,
        }),
      );
    if (query.trim()) {
      card(searchCountries(countries, query));
      return out;
    }
    const device = defaultCountry();
    out.push({ kind: 'header', key: 'h-d', title: sectionTitles.device });
    card(countries.filter((c) => c.code === device));
    out.push({ kind: 'header', key: 'h-a', title: sectionTitles.all });
    card(countries.filter((c) => c.code !== device));
    return out;
  }, [countries, query, sectionTitles]);

  const offsets = useMemo(() => {
    let y = 0;
    return items.map((item) => {
      const at = y;
      y += item.kind === 'row' ? ROW_HEIGHT : HEADER_HEIGHT;
      return at;
    });
  }, [items]);

  // Open at the selected country when it is in the full list (the device's row shows anyway).
  const selectedIndex = items.findIndex((it) => it.kind === 'row' && it.country.code === country);
  const allHeader = items.findIndex((it) => it.key === 'h-a');
  const initialIndex =
    !query && allHeader >= 0 && selectedIndex > allHeader ? selectedIndex : undefined;

  const show = (number: { text: string; country: CountryCode }) => {
    if (number.country !== country) onCountryChange(number.country);
    onChangeText(number.text);
  };

  const change = (text: string) => {
    edited.current = true;
    const short = withoutCountryCode(text, country);
    if (short) return show(short);
    // Deleting keeps the raw text: reformatting would put a removed space or bracket straight back.
    if (text.length < value.length) return onChangeText(text);
    const typed = formatAsYouType(text, country);
    // Countries that share a code (+1): the one chosen by hand stays while no code is typed.
    const coded = text.trimStart().startsWith('+');
    const next = typed.country ?? country;
    if (next !== country && (coded || dialCode(next) !== dialCode(country))) onCountryChange(next);
    onChangeText(typed.text);
  };

  const leave = () => {
    const short = edited.current ? withoutCountryCode(value, country, true) : null;
    edited.current = false;
    if (short) show(short);
    onBlur?.();
  };

  /** Chosen by hand: it always wins; its own code goes if the number was typed with it. */
  const pick = (code: CountryCode) => {
    onCountryChange(code);
    const short = withoutCountryCode(value, code, true);
    if (short?.country === code) onChangeText(short.text);
    setOpen(false);
  };

  const renderItem = ({ item }: { item: Item }) => {
    if (item.kind === 'header') {
      return (
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.headerText, { color: colors.textMuted }]}>
            {item.title}
          </Text>
        </View>
      );
    }
    const { code, name, dial } = item.country;
    const selected = code === country;
    return (
      <Pressable
        onPress={() => pick(code)}
        accessibilityRole="radio"
        accessibilityLabel={`${name}, ${dial}`}
        accessibilityState={{ selected, checked: selected }}
        style={({ pressed }) => [
          styles.row,
          item.first && styles.cardTop,
          item.last && styles.cardBottom,
          { backgroundColor: pressed ? colors.surfaceSubtle : colors.surface },
        ]}
      >
        {/* Between rows of one card only: nothing above a card's first row or below its last. */}
        {item.first ? null : <View style={[styles.divider, { backgroundColor: colors.divider }]} />}
        <Text style={styles.flag}>{countryFlag(code)}</Text>
        <Text
          numberOfLines={1}
          ellipsizeMode="tail"
          style={[styles.name, selected && styles.selectedName, { color: colors.textPrimary }]}
        >
          {name}
        </Text>
        <Text style={[styles.dial, { color: colors.textSecondary }]}>{ltr(dial)}</Text>
        {selected ? (
          <Icon name="check" size={icon.size - spacing.space1} color={colors.textPrimary} />
        ) : null}
      </Pressable>
    );
  };

  return (
    <>
      <TextInput
        {...input}
        presentation="grouped"
        ltrDigits
        keyboardType="phone-pad"
        autoComplete="tel"
        textContentType="telephoneNumber"
        value={value}
        onChangeText={change}
        onBlur={leave}
        leading={
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setQuery('');
              setOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={`${countryTitle}: ${current?.name ?? country} ${dialCode(country)}`}
            hitSlop={spacing.space2}
          >
            <Text style={[styles.country, centredCode, { color: colors.textPrimary }]}>
              {`${countryFlag(country)} ${ltr(dialCode(country))}`}
            </Text>
          </Pressable>
        }
      />
      <BottomSheet
        fill
        visible={open}
        title={countryTitle}
        closeAccessibilityLabel={closeAccessibilityLabel}
        onClose={() => setOpen(false)}
        // Outside the card: stays put while the rows scroll.
        above={
          <SearchInput
            value={query}
            onChangeText={(text) => {
              setQuery(text);
              list.current?.scrollToOffset({ offset: 0, animated: false });
            }}
            placeholder={searchPlaceholder}
            clearAccessibilityLabel={closeAccessibilityLabel}
            style={styles.searchField}
          />
        }
      >
        <FlatList
          ref={list}
          data={items}
          keyExtractor={(item) => item.key}
          renderItem={renderItem}
          getItemLayout={(_, index) => ({
            length: items[index]?.kind === 'row' ? ROW_HEIGHT : HEADER_HEIGHT,
            offset: offsets[index] ?? 0,
            index,
          })}
          initialScrollIndex={initialIndex}
          keyboardShouldPersistTaps="handled"
          accessibilityRole="radiogroup"
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={<StateView compact icon="search" title={noResultsText} />}
        />
      </BottomSheet>
    </>
  );
}

const useStyles = createStyles((t) => ({
  country: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.body.fontSize,
    lineHeight: t.typography.body.lineHeight,
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  searchField: {
    height: SEARCH_HEIGHT,
    paddingVertical: 0,
  },
  listContent: {
    paddingTop: spacing.space2,
    paddingBottom: spacing.space6,
  },
  // Settings' section title (caption, 500, muted, space2 in from the card edge), above the card.
  header: {
    height: HEADER_HEIGHT,
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    paddingHorizontal: MARGIN + spacing.space2,
  },
  headerText: {
    fontFamily: t.fontFamily,
    fontSize: t.typography.caption.fontSize,
    lineHeight: t.typography.caption.lineHeight,
    fontWeight: '500',
    marginBottom: spacing.space2,
  },
  row: {
    height: ROW_HEIGHT,
    marginHorizontal: MARGIN,
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    paddingHorizontal: PADDING,
  },
  cardTop: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  cardBottom: {
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  // Inset to the name's start, past the flag; `start` follows the sheet's direction.
  divider: {
    position: 'absolute',
    top: 0,
    start: PADDING + FLAG_WIDTH + GAP,
    end: 0,
    height: hairlineWidth,
  },
  flag: {
    width: FLAG_WIDTH,
    fontSize: 20,
    textAlign: 'center',
  },
  name: {
    flex: 1,
    fontFamily: t.fontFamily,
    fontSize: 15,
    lineHeight: t.typography.body.lineHeight,
  },
  selectedName: {
    fontWeight: '500',
  },
  dial: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
