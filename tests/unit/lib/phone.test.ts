import { getCountries, getExampleNumber } from 'libphonenumber-js/max';
import examples from 'libphonenumber-js/mobile/examples';

import {
  countryFlag,
  countryList,
  defaultCountry,
  formatAsYouType,
  formatPhoneDisplay,
  invalidStoredPhones,
  isValidPhone,
  phoneForField,
  searchCountries,
  toE164,
  withoutCountryCode,
  type CountryCode,
} from '@/lib/phone';

describe('isValidPhone', () => {
  it.each([
    ['EG', '01012345678'],
    ['EG', '0225551234'], // Cairo landline
    ['SA', '0501234567'],
    ['SA', '+966 50 123 4567'],
    ['US', '(201) 555-0123'],
    ['US', '+1 212 555 0198'],
  ] as const)('%s %s is valid', (country, value) => {
    expect(isValidPhone(value, country)).toBe(true);
  });

  it.each([
    ['EG', '0101234567'], // one digit short
    ['EG', '01912345678'], // no 019 mobile prefix
    ['SA', '0601234567'], // no 06 mobile prefix
    ['US', '(123) 555-0123'], // area code cannot start with 1
    ['US', '555-0123'], // no area code
    ['EG', 'abc'],
    ['EG', ''],
  ] as const)('%s %s is invalid', (country, value) => {
    expect(isValidPhone(value, country)).toBe(false);
  });
});

describe('toE164', () => {
  it('returns +<code><number> for each country', () => {
    expect(toE164('01012345678', 'EG')).toBe('+201012345678');
    expect(toE164('0501234567', 'SA')).toBe('+966501234567');
    expect(toE164('(201) 555-0123', 'US')).toBe('+12015550123');
  });

  it('returns null for an invalid number', () => {
    expect(toE164('0101234567', 'EG')).toBeNull();
  });

  it('accepts a pasted number with spaces and dashes', () => {
    expect(toE164(' +20 101-234-5678 ', 'US')).toBe('+201012345678');
    expect(toE164('010 1234-5678', 'EG')).toBe('+201012345678');
    expect(toE164('050-123-4567', 'SA')).toBe('+966501234567');
  });

  it('accepts a local number typed without the leading zero', () => {
    expect(toE164('1012345678', 'EG')).toBe('+201012345678');
    expect(toE164('501234567', 'SA')).toBe('+966501234567');
  });

  it('reads Arabic-Indic digits', () => {
    expect(toE164('٠١٠١٢٣٤٥٦٧٨', 'EG')).toBe('+201012345678');
  });
});

describe('formatPhoneDisplay', () => {
  it('shows the international format', () => {
    expect(formatPhoneDisplay('+201012345678')).toBe('+20 10 12345678');
    expect(formatPhoneDisplay('+966501234567')).toBe('+966 50 123 4567');
    expect(formatPhoneDisplay('+12015550123')).toBe('+1 201 555 0123');
  });

  it('shows a stored number that does not parse as it is', () => {
    expect(formatPhoneDisplay('1234567', 'EG')).toBe('1234567');
  });
});

describe('formatAsYouType', () => {
  it('formats national digits for the chosen country', () => {
    expect(formatAsYouType('01012345678', 'EG').text).toBe('010 12345678');
  });

  it('reports the country of a typed + number', () => {
    expect(formatAsYouType('+966501234567', 'EG').country).toBe('SA');
  });
});

describe('country list', () => {
  it('builds a flag from the ISO code', () => {
    expect(countryFlag('EG')).toBe('🇪🇬');
  });

  it('lists every country once with its dial code', () => {
    const list = countryList('en');
    expect(list.length).toBeGreaterThan(200);
    expect(list.find((c) => c.code === 'SA')?.dial).toBe('+966');
  });

  it('labels rows with the real name in the app language, never the ISO code', () => {
    expect(countryList('ar').find((c) => c.code === 'EG')?.name).toBe('مصر');
    expect(countryList('en').find((c) => c.code === 'EG')?.name).toBe('Egypt');
    expect(countryList('ar').every((c) => c.name !== c.code)).toBe(true);
  });

  it('sorts by the localized name, not the ISO code', () => {
    const names = countryList('en').map((c) => c.name);
    expect(names.indexOf('Egypt')).toBeLessThan(names.indexOf('Germany'));
    // DE (Germany) would come before EG by code; Arabic order puts ألمانيا (ا) before مصر.
    const ar = countryList('ar').map((c) => c.code);
    expect(ar.indexOf('DE')).toBeLessThan(ar.indexOf('EG'));
  });

  it('searches Arabic and English names, ISO and dial code, ignoring alef forms and accents', () => {
    const list = countryList('ar');
    const codes = (q: string) => searchCountries(list, q).map((c) => c.code);
    expect(codes('المانيا')).toContain('DE'); // stored as ألمانيا
    expect(codes('إمارات')).toContain('AE'); // stored with ا
    expect(codes('egypt')).toContain('EG');
    expect(codes('cote')).toContain('CI'); // Côte d’Ivoire
    expect(codes('eg')).toContain('EG');
    expect(codes('+966')).toEqual(['SA']);
    expect(codes('zzzz')).toEqual([]);
  });

  it('files every alef form under ا in the Arabic order, each country once', () => {
    const list = countryList('ar');
    const names = list.map((c) => c.name);
    // آيسلندا sorts as ايسلندا (after ارمينيا), not first as CLDR's آ = ا+ا would put it.
    expect(names.indexOf('أرمينيا')).toBeLessThan(names.indexOf('آيسلندا'));
    expect(names.indexOf('أذربيجان')).toBeLessThan(names.indexOf('أرمينيا'));
    expect(new Set(list.map((c) => c.code)).size).toBe(list.length);
  });
});

describe('invalidStoredPhones', () => {
  it('lists the stored numbers that fail, leaving out empty ones', () => {
    const persons = [
      { name: 'a', phone: '+201012345678' },
      { name: 'b', phone: '01012345678' },
      { name: 'c', phone: '1234567' },
      { name: 'd', phone: null },
    ];
    expect(invalidStoredPhones(persons, 'EG').map((p) => p.name)).toEqual(['c']);
  });
});

// The country's code stands beside the field, so the number in it does not repeat it (Zaki, Dec 25).
describe('phoneForField', () => {
  it.each([
    ['+201012345678', '010 12345678', 'EG'],
    ['+20225551234', '02 25551234', 'EG'],
    ['+966501234567', '050 123 4567', 'SA'],
    ['+12125550198', '(212) 555-0198', 'US'],
    // Not whole, or not a `+` number: as it is stored.
    ['+2010123', '+2010123', 'EG'],
    ['01012345678', '01012345678', defaultCountry()],
    ['12ab', '12ab', defaultCountry()],
    ['', '', defaultCountry()],
  ])('%s shows as %s', (stored, text, country) => {
    expect(phoneForField(stored)).toEqual({ text, country });
  });

  it('reads back as the very same number, for every country', () => {
    let short = 0;
    for (const country of getCountries()) {
      const stored = getExampleNumber(country, examples)?.number;
      if (!stored || !isValidPhone(stored)) continue;
      const field = phoneForField(stored);
      expect([country, toE164(field.text, field.country)]).toEqual([country, stored]);
      if (!field.text.includes('+')) short++;
    }
    expect(short).toBeGreaterThan(230);
  });
});

// A number typed with its country's code picks the country (Zaki, Dec 25).
describe('withoutCountryCode', () => {
  it.each([
    ['+966501234567', '050 123 4567', 'SA'],
    ['00966501234567', '050 123 4567', 'SA'],
    ['966501234567', '050 123 4567', 'SA'],
    ['٩٦٦٥٠١٢٣٤٥٦٧', '050 123 4567', 'SA'],
    ['\u2066+966 50 123 4567\u2069', '050 123 4567', 'SA'],
    ['201012345678', '010 12345678', 'EG'], // the country already chosen
    ['+20 010 12345678', '010 12345678', 'EG'], // the zero left in after the code
    ['+12125550198', '(212) 555-0198', 'US'],
    ['+15062345678', '(506) 234-5678', 'CA'],
  ])('on Egypt, %s is %s in %s', (typed, text, country) => {
    expect(withoutCountryCode(typed, 'EG')).toEqual({ text, country });
  });

  it.each([
    ['01012345678', 'EG'],
    ['1012345678', 'EG'],
    ['0501234567', 'EG'], // right in Egypt too, and in 22 other countries
    ['0501234567', 'SA'],
    ['2125550198', 'US'],
    ['6785552398', 'US'], // Atlanta, not Vanuatu
    ['+96650123', 'EG'], // not whole yet
    ['96650123456', 'EG'],
    ['', 'EG'],
  ] as const)('%s on %s stays as it is, also once the field is left', (typed, country) => {
    expect(withoutCountryCode(typed, country)).toBeNull();
    expect(withoutCountryCode(typed, country, true)).toBeNull();
  });

  it('a short number with no + waits until the field is left', () => {
    expect(withoutCountryCode('9613123456', 'EG')).toBeNull();
    expect(withoutCountryCode('9613123456', 'EG', true)).toEqual({
      text: '03 123 456',
      country: 'LB',
    });
  });

  it('typed key by key, every country ends with the right number and country', () => {
    const type = (keys: string, from: CountryCode) => {
      let field = { text: '', country: from };
      for (const key of keys) {
        const text = field.text + key;
        const short = withoutCountryCode(text, field.country);
        const typed = formatAsYouType(text, field.country);
        field = short ?? { text: typed.text, country: typed.country ?? field.country };
      }
      return withoutCountryCode(field.text, field.country, true) ?? field;
    };
    for (const country of getCountries()) {
      const stored = getExampleNumber(country, examples)?.number;
      if (!stored || !isValidPhone(stored)) continue;
      const whole = phoneForField(stored);
      for (const from of ['EG', 'SA', 'US'] as const) {
        expect(type(stored, from)).toEqual(whole);
        expect(type(`00${stored.slice(1)}`, from)).toEqual(whole);
        // With neither, a number that is right where the field stands is a local one.
        if (!isValidPhone(stored.slice(1), from)) {
          expect(type(stored.slice(1), from)).toEqual(whole);
        }
      }
      // A local number never leaves its own country, and the short form is final.
      if (!whole.text.includes('+')) {
        expect(toE164(type(whole.text, whole.country).text, whole.country)).toBe(stored);
        expect(withoutCountryCode(whole.text, whole.country, true)).toBeNull();
      }
    }
  });

  it('a number that is right early goes on growing', () => {
    let field = withoutCountryCode('+4930123456', 'EG')!;
    expect(field).toEqual({ text: '030 123456', country: 'DE' });
    field = { ...field, text: formatAsYouType(`${field.text}78`, 'DE').text };
    expect(toE164(field.text, 'DE')).toBe('+493012345678');
  });
});
