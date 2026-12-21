/**
 * The six fixed occasion types in display order (research R3). Mirrored by the `occasions.type`
 * check constraint; drives the schema, the picker, the icon map and the i18n parity test.
 */
export const OCCASION_TYPES = [
  'wedding',
  'engagement',
  'marriage_contract',
  'newborn',
  'birthday',
  'other',
] as const;

export type OccasionType = (typeof OCCASION_TYPES)[number];

/** research R10 — mirrored by the `occasions.title` / `occasions.notes` check constraints. */
export const OCCASION_TITLE_MAX_LENGTH = 100;
export const OCCASION_NOTES_MAX_LENGTH = 500;

/** Mirrors the `occasions` table per specs/003-occasions/data-model.md. Ownership stays in the database. */
export interface Occasion {
  id: string;
  title: string;
  type: OccasionType;
  /** Calendar day `YYYY-MM-DD` (research R4), never a JS `Date`. */
  date: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Create/update payload after schema parsing — never `user_id` or `archived_at`. */
export interface OccasionInput {
  title: string;
  type: OccasionType;
  date: string | null;
  notes: string | null;
}
