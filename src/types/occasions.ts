/** research R10 — mirrored by the `occasions.title` / `occasions.notes` check constraints. */
export const OCCASION_TITLE_MAX_LENGTH = 100;
export const OCCASION_NOTES_MAX_LENGTH = 500;

/** Mirrors the `occasions` table per specs/003-occasions/data-model.md. Ownership stays in the database. */
export interface Occasion {
  id: string;
  title: string;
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
  date: string | null;
  notes: string | null;
}
