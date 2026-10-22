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
