// `max` metadata: `isValid()` checks each country's number patterns, not only its lengths.
import {
  AsYouType,
  getCountries,
  getCountryCallingCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
  type CountryCode,
} from 'libphonenumber-js/max';

import countryNames from './countryNames.json';

export type { CountryCode };

/** Arabic-Indic (٠–٩) and Extended Arabic-Indic (۰–۹) digits → ASCII; Arabic keyboards emit them. */
function toAsciiDigits(text: string): string {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/**
 * The device region (expo-localization), or Egypt when it is missing or unknown. Required lazily:
 * on a binary built before the native module, its import throws, and that must not take down
 * every screen that shows a phone.
 */
export function defaultCountry(): CountryCode {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { getLocales } = require('expo-localization') as typeof import('expo-localization');
    const region = getLocales()[0]?.regionCode;
    return region && isSupportedCountry(region) ? region : 'EG';
  } catch {
    return 'EG';
  }
}

/** Spaces, dashes, brackets and Arabic digits are fine; a `+` number ignores `country`. */
export function parsePhone(value: string, country: CountryCode = defaultCountry()) {
  return parsePhoneNumberFromString(toAsciiDigits(value), country);
}

export function isValidPhone(value: string, country?: CountryCode): boolean {
  return parsePhone(value, country)?.isValid() ?? false;
}

/** `+201012345678`, or `null` when the number is not valid. The only form we store. */
export function toE164(value: string, country?: CountryCode): string | null {
  const phone = parsePhone(value, country);
  return phone?.isValid() ? phone.number : null;
}

/**
 * Read-only views: `+20 10 12345678`. Never throws: a stored number that does not parse, or any
 * failure while parsing or formatting, shows the stored string exactly as it is.
 */
export function formatPhoneDisplay(value: string, country?: CountryCode): string {
  try {
    const phone = parsePhone(value, country);
    return phone?.isValid() ? phone.formatInternational() : value;
  } catch {
    return value;
  }
}

/**
 * A stored number as the phone field shows it: the number alone, since its country's code stands
 * beside it (`+201012345678` → `010 12345678`). As it is stored when it is not a whole `+` number, or
 * when the short form would not read back as the very same number.
 */
export function phoneForField(stored: string): { text: string; country: CountryCode } {
  const phone = parsePhone(stored);
  const country = phone?.country;
  if (!country) return { text: stored, country: defaultCountry() };
  const text = stored.startsWith('+') && phone.isValid() ? phone.formatNational() : stored;
  return { text: toE164(text, country) === stored ? text : stored, country };
}

/** Digits typed with no `+` or `00` count as holding a code from here on: a local number is shorter. */
const WITH_CODE_DIGITS = 11;

/**
 * A whole number written with its country's code (`+966…`, `00966…` or `966…`), as the phone field
 * shows it: the number alone and its country, since the code stands beside the field. `null` when it
 * is not whole yet, or holds no code: a number that is right in `country` as it stands stays there.
 *
 * With no `+` or `00` a short number may still be a local one being typed, so it waits until it is
 * long enough, or until the field is left (`finished`).
 */
export function withoutCountryCode(
  typed: string,
  country: CountryCode,
  finished = false,
): { text: string; country: CountryCode } | null {
  const ascii = toAsciiDigits(typed);
  const digits = ascii.replace(/\D/g, '');
  const marked = /^\D*\+/.test(ascii) || digits.startsWith('00');
  if (!marked && !finished && digits.length < WITH_CODE_DIGITS) return null;
  const own = parsePhone(ascii, country);
  const phone = own?.isValid() ? own : parsePhone(`+${digits.replace(/^00/, '')}`, country);
  if (!phone?.isValid()) return null;
  const code = phone.countryCallingCode;
  const holdsCode =
    marked ||
    (digits.startsWith(code) && digits.length >= code.length + phone.nationalNumber.length);
  if (!holdsCode) return null;
  // Some numbers belong to a code and to no one country of it (+1 800).
  const found = phone.country ?? (dialCode(country) === `+${code}` ? country : undefined);
  if (!found) return null;
  const text = phone.formatNational();
  return toE164(text, found) === phone.number ? { text, country: found } : null;
}

/** While typing: the formatted text and the country the digits point to (a typed `+966…`). */
export function formatAsYouType(value: string, country: CountryCode) {
  const typer = new AsYouType(country);
  const text = typer.input(toAsciiDigits(value));
  return { text, country: typer.getCountry() };
}

/** `🇪🇬` from `EG` (regional indicator letters). */
export function countryFlag(country: CountryCode): string {
  return String.fromCodePoint(...[...country].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

export const dialCode = (country: CountryCode) => `+${getCountryCallingCode(country)}`;

/**
 * Search text: lower case, no Latin accents, no Arabic diacritics, every alef variant (أ إ آ ٱ) as
 * ا. NFD splits أ/إ/آ into ا + a mark, which the mark strip removes; the explicit map covers ٱ and
 * an engine without `normalize`.
 */
export function searchKey(text: string): string {
  return (text.normalize?.('NFD') ?? text)
    .replace(/\p{M}/gu, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

export interface Country {
  code: CountryCode;
  /** In the app language: the row label. */
  name: string;
  dial: string;
  /** Arabic name, English name, ISO code and dial code through `searchKey`. */
  key: string;
}

/**
 * Every country with its name in `language` (Arabic for `ar*`, else English). Names come from
 * `countryNames.json` (generated once with Node's `Intl.DisplayNames`): Hermes has no
 * `DisplayNames`, so the device showed ISO codes.
 *
 * Arabic order (owner, 2026-12-17): compared after `searchKey` (أ إ آ → ا, ة → ه, ى → ي, no
 * diacritics), so آيسلندا files under ا and not first as CLDR's آ = ا+ا puts it; ties by the
 * English name.
 */
export function countryList(language: string): Country[] {
  const arabic = language.startsWith('ar');
  const ar = new Intl.Collator('ar');
  const en = new Intl.Collator('en');
  return getCountries()
    .map((code) => {
      const [enName = code, arName = enName] =
        (countryNames as Record<string, string[]>)[code] ?? [];
      const dial = dialCode(code);
      return {
        code,
        name: arabic ? arName : enName,
        dial,
        key: searchKey(`${arName} ${enName} ${code} ${dial}`),
        sort: arabic ? searchKey(arName) : enName,
        enName,
      };
    })
    .sort((a, b) =>
      arabic
        ? ar.compare(a.sort, b.sort) || en.compare(a.enName, b.enName)
        : en.compare(a.sort, b.sort),
    )
    .map(({ code, name, dial, key }) => ({ code, name, dial, key }));
}

/** Countries whose names, code or dial code contain `query` (see `searchKey`). */
export function searchCountries(countries: readonly Country[], query: string): Country[] {
  const needle = searchKey(query.trim());
  return needle ? countries.filter((c) => c.key.includes(needle)) : [...countries];
}

/**
 * Stored numbers that fail validation (owner's one-time report). Read only: stored numbers are
 * never rewritten; each one becomes E.164 when its person is next saved.
 */
export function invalidStoredPhones<T extends { name: string; phone: string | null }>(
  persons: readonly T[],
  country?: CountryCode,
): T[] {
  return persons.filter((p) => p.phone !== null && !isValidPhone(p.phone, country));
}
