import type { PersonDetails } from '@/features/sheetImport/workbookTables';
import { parsePhone, toE164 } from '@/lib/phone';
import { PERSON_NOTES_MAX_LENGTH, PERSON_RELATIONSHIP_MAX_LENGTH } from '@/types/persons';

/** A detail from the file, left out when it's longer than the app keeps (the form's own limit). */
const fit = (value: string | null | undefined, max: number): string | null =>
  value && value.length <= max ? value : null;

/**
 * A phone from the file in the one form the app stores, or none when it isn't a valid number. One
 * without its country's code came from an export on a phone set to that country: Egypt when it's
 * written just as the export writes an Egyptian number (the same digits can be a number in Korea
 * too), else this phone's country, else Egypt.
 */
const storedPhone = (value: string | null | undefined): string | null => {
  if (!value) return null;
  try {
    const egyptian = parsePhone(value, 'EG');
    if (egyptian?.isValid() && egyptian.formatNational() === value.trim()) return egyptian.number;
    return toE164(value) ?? toE164(value, 'EG');
  } catch {
    return null;
  }
};

/** What a new person keeps of the file's details. */
export const keptDetails = (d: PersonDetails | undefined) => ({
  phone: storedPhone(d?.phone),
  relationship: fit(d?.relationship, PERSON_RELATIONSHIP_MAX_LENGTH),
  notes: fit(d?.notes, PERSON_NOTES_MAX_LENGTH),
});

export const PERSON_DETAILS = ['phone', 'relationship', 'notes'] as const;
export type PersonDetail = (typeof PERSON_DETAILS)[number];

/** The review asks again at every tick, and reading hundreds of phones each time would be felt. */
const known = new WeakMap<PersonDetails, readonly PersonDetail[]>();

/** The details the file has that `keptDetails` leaves out. */
export function droppedDetails(details: PersonDetails): readonly PersonDetail[] {
  let dropped = known.get(details);
  if (!dropped) {
    const kept = keptDetails(details);
    dropped = PERSON_DETAILS.filter((key) => details[key] && kept[key] === null);
    known.set(details, dropped);
  }
  return dropped;
}
