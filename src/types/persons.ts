/** Mirrors the `persons` table per specs/002-persons/data-model.md. Ownership stays in the database. */
export interface Person {
  id: string;
  name: string;
  phone: string | null;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Create/update payload after schema parsing: trimmed name, normalized phone or null. */
export interface PersonInput {
  name: string;
  phone: string | null;
}
