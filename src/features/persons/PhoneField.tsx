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
import { IconWords } from '@/components/IconWords';
import { SearchInput } from '@/components/SearchInput';
import { StateView } from '@/components/StateView';
import { TextInput } from '@/components/TextInput';
import {
  createStyles,
  hairlineWidth,
  radius,
  spacing,
  useColors,
  useElevationScheme,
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
}

// Fixed heights: `getItemLayout` lets the list open straight at the selected country.
const ROW_HEIGHT = 44;
const SEARCH_HEIGHT = 44;
const FLAG_WIDTH = 24;
const PADDING = spacing.space4;
const GAP = spacing.space3;
const HIGHLIGHT_SIDE = 6;
// Dial codes stay `+20` inside Arabic text (LRI … PDI).
const ltr = (text: string) => `${String.fromCharCode(0x2066)}${text}${String.fromCharCode(0x2069)}`;

/**
 * One row of the picker's card. A component of its own, so that its colours are the sheet's. The
 * selected one has no tick: the bottom bar's highlight behind it and bold words (Zaki, Dec 31).
 */
function CountryRow({
  country: { code, name, dial },
  selected,
  first,
  onPress,
}: {
  country: Country;
  selected: boolean;
  first: boolean;
  onPress: () => void;
}) {
  const styles = useStyles();
  const colors = useColors();
  const scheme = useElevationScheme();
  // The selected tab's colour (`BottomNavigation`).
  const highlight = scheme === 'dark' ? colors.surfaceElevated : colors.surfaceSubtle;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityLabel={`${name}, ${dial}`}
      accessibilityState={{ selected, checked: selected }}
      style={({ pressed }) => [
        styles.row,
        !first && { borderTopWidth: hairlineWidth, borderTopColor: colors.divider },
        pressed && { backgroundColor: colors.surfaceSubtle },
      ]}
    >
      {selected ? <View style={[styles.highlight, { backgroundColor: highlight }]} /> : null}
      <Text style={styles.flag}>{countryFlag(code)}</Text>
      <IconWords
        keepDeepTail
        numberOfLines={1}
        ellipsizeMode="tail"
        style={[styles.name, selected && styles.selectedText, { color: colors.textPrimary }]}
      >
        {name}
      </IconWords>
      <IconWords
        style={[styles.dial, selected && styles.selectedText, { color: colors.textSecondary }]}
      >
        {ltr(dial)}
      </IconWords>
    </Pressable>
  );
}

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
  ...input
}: PhoneFieldProps) {
  const styles = useStyles();
  const colors = useColors();
  const { i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const list = useRef<FlatList<Country>>(null);
  // A stored number that is only looked at stays as it is.
  const edited = useRef(false);

  const countries = useMemo(() => countryList(i18n.language), [i18n.language]);
  const current = countries.find((c) => c.code === country);

  // One list: the device's country first, then every other country (Zaki, Dec 31).
  const items = useMemo(() => {
    if (query.trim()) return searchCountries(countries, query);
    const device = defaultCountry();
    return [
      ...countries.filter((c) => c.code === device),
      ...countries.filter((c) => c.code !== device),
    ];
  }, [countries, query]);

  // Open at the selected country (the first row, the device's, shows anyway).
  const selectedIndex = items.findIndex((c) => c.code === country);
  const initialIndex = !query && selectedIndex > 0 ? selectedIndex : undefined;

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

  const renderItem = ({ item, index }: { item: Country; index: number }) => (
    <CountryRow
      country={item}
      selected={item.code === country}
      first={index === 0}
      onPress={() => pick(item.code)}
    />
  );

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
            <Text style={[styles.country, { color: colors.textPrimary }]}>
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
          keyExtractor={(item) => item.code}
          renderItem={renderItem}
          getItemLayout={(_, index) => ({ length: ROW_HEIGHT, offset: ROW_HEIGHT * index, index })}
          initialScrollIndex={initialIndex}
          keyboardShouldPersistTaps="handled"
          accessibilityRole="radiogroup"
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
  // A row of the sheet's one card, with full-width dividers like the app's other lists.
  row: {
    height: ROW_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: GAP,
    paddingHorizontal: PADDING,
  },
  // Behind the selected row's content, inside the card.
  highlight: {
    position: 'absolute',
    top: spacing.space1,
    bottom: spacing.space1,
    start: HIGHLIGHT_SIDE,
    end: HIGHLIGHT_SIDE,
    borderRadius: radius.DEFAULT,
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
  selectedText: {
    fontWeight: t.typography.bodyStrong.fontWeight,
  },
  dial: {
    fontFamily: t.fontFamily,
    fontSize: 13,
    lineHeight: t.typography.secondary.lineHeight,
  },
}));
