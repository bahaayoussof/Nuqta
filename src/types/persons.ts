/** research R4 — mirrored by the `persons.name` check constraint. */
export const PERSON_NAME_MAX_LENGTH = 100;

/** research R17 — mirrored by the `persons.relationship` / `persons.notes` check constraints. */
export const PERSON_RELATIONSHIP_MAX_LENGTH = 50;
export const PERSON_NOTES_MAX_LENGTH = 500;

/** Mirrors the `persons` table per specs/002-persons/data-model.md. Ownership stays in the database. */
export interface Person {
  id: string;
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Create/update payload after schema parsing: trimmed text, normalized phone, `null` for empty. */
export interface PersonInput {
  name: string;
  phone: string | null;
  relationship: string | null;
  notes: string | null;
}
