import { cleanName } from '@/lib/names';
import { toE164, type CountryCode } from '@/lib/phone';
import { normalizeForSearch } from '@/lib/search';
import type { Person } from '@/types/persons';

/** The people already in the notebook, by folded name and by stored phone number. */
export interface KnownPeople {
  byName: ReadonlyMap<string, Person>;
  byPhone: ReadonlyMap<string, Person>;
}

/** Built once per list, not on every keystroke. `selfId`: the person being edited, left out. */
export function knownPeople(people: readonly Person[], selfId?: string): KnownPeople {
  const byName = new Map<string, Person>();
  const byPhone = new Map<string, Person>();
  for (const person of people) {
    if (person.id === selfId || person.archivedAt !== null) continue;
    byName.set(normalizeForSearch(person.name), person);
    if (person.phone) byPhone.set(person.phone, person);
  }
  return { byName, byPhone };
}

/** Someone who already has this name ("احمد" and "أحمد" are one name), or null. */
export function personWithName(known: KnownPeople, typed: string): Person | null {
  const name = normalizeForSearch(cleanName(typed));
  return name === '' ? null : (known.byName.get(name) ?? null);
}

/** Someone who already has this phone number, however it is typed, or null. */
export function personWithPhone(
  known: KnownPeople,
  typed: string,
  country: CountryCode,
): Person | null {
  if (typed.trim() === '') return null;
  const phone = toE164(typed, country);
  return phone === null ? null : (known.byPhone.get(phone) ?? null);
}
