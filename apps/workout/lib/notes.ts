import { _ } from "@ddcore/sdk";

// The person's notes on exercises: one per exercise (by Free Exercise DB id, or by name when the exercise
// has none), shown in the exercise screen and read by Claude in get_overview.
const SYSTEM = { ignorePermissions: true } as any;
export const NOTE_MAX = 1000;

/** The key a note is filed under: the exercise id, else "name:" and the name in lower case. */
export function noteKey(exerciseId: any, name: any): string {
  const id = String(exerciseId ?? "").trim();
  if (id) return id;
  const n = String(name ?? "").trim().toLowerCase().replace(/\s+/g, " ");
  return n ? `name:${n}` : "";
}

export interface NoteDTO { exercise_key: string; exercise_id: string | null; exercise_name: string | null; note: string; updated: string }

const dto = (r: any): NoteDTO => ({
  exercise_key: r.exercise_key, exercise_id: r.exercise_id || null, exercise_name: r.exercise_name || null,
  note: r.note, updated: String(r.modified || ""),
});

/** All of `user`'s notes, newest first. */
export function exerciseNotes(user: string): NoteDTO[] {
  return (ddcore.db.getAll("Exercise Note", {
    fields: ["exercise_key", "exercise_id", "exercise_name", "note", "modified"], filters: [["user", "=", user]], orderBy: "modified desc",
  } as any) as any[]).map(dto);
}

/** Saves the note on an exercise; an empty note removes it. Returns the note, or null once removed. */
export function writeNote(user: string, exerciseId: any, name: any, note: any): NoteDTO | null {
  const key = noteKey(exerciseId, name);
  if (!key) ddcore.throw(_("{0} is required", [_("Exercise")]));
  const text = String(note ?? "").trim().slice(0, NOTE_MAX);
  const rows = ddcore.db.getAll("Exercise Note", { fields: ["id"], filters: [["user", "=", user], ["exercise_key", "=", key]], limit: 1 } as any) as any[];
  if (!text) {
    if (rows.length) ddcore.deleteDoc("Exercise Note", rows[0].id, SYSTEM);
    return null;
  }
  const doc: any = rows.length ? ddcore.getDoc("Exercise Note", rows[0].id, SYSTEM)
    : ddcore.newDoc("Exercise Note", { user, exercise_key: key } as any);
  doc.exercise_id = String(exerciseId ?? "").trim() || null;
  doc.exercise_name = String(name ?? "").trim().slice(0, 140) || doc.exercise_name || null;
  doc.note = text;
  if (doc.id) doc.save(SYSTEM); else doc.insert(SYSTEM);
  return dto(ddcore.getDoc("Exercise Note", doc.id, SYSTEM));
}
