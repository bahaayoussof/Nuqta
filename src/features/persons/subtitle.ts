import { joinIsolated } from '@/lib/bidi';
import { type CountryCode, formatPhoneDisplay } from '@/lib/phone';

/** Keeps a phone number's digits and `+` left-to-right inside RTL text (Unicode LRI … PDI). */
const ltr = (text: string) => `${String.fromCharCode(0x2066)}${text}${String.fromCharCode(0x2069)}`;

/** Only a country code, or the start of one: no number yet. */
const CODE_ALONE = /^\+\d{0,3}$/;

/**
 * `relationship • phone` under a person's name, on their page and in the form's hero; empty with
 * neither. Each part is isolated: a relationship typed in Latin letters must not reorder the phone's
 * digits. `country` reads a number that is still being typed.
 */
export function personSubtitle(
  person: { relationship?: string | null; phone?: string | null },
  direction: 'rtl' | 'ltr',
  country?: CountryCode,
): string {
  const phone = person.phone?.trim();
  return joinIsolated(
    [
      person.relationship?.trim(),
      phone && !CODE_ALONE.test(phone.replace(/\s/g, ''))
        ? ltr(formatPhoneDisplay(phone, country))
        : null,
    ],
    direction,
  );
}
