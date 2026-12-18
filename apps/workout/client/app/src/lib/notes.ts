// The person's notes on exercises, one per exercise whatever workout holds it. Filed under the Free
// Exercise DB id, or under the name for an exercise without one: the same rule as the server's lib/notes.ts.
import type { ExerciseNote } from './types.ts';

export const NOTE_MAX = 1000;

export function noteKey(exerciseId: string | null | undefined, name: string | null | undefined): string {
	const id = (exerciseId ?? '').trim();
	if (id) return id;
	const n = (name ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
	return n ? `name:${n}` : '';
}

type Ex = { exercise_id: string | null; name: string };

/** The note on `item`, or null. */
export function noteFor(notes: ExerciseNote[] | undefined, item: Ex): ExerciseNote | null {
	const key = noteKey(item.exercise_id, item.name);
	return (key && notes?.find((n) => n.exercise_key === key)) || null;
}

/** The list with `item`'s note set to `text` (blank removes it), newest first. */
export function withNote(notes: ExerciseNote[] | undefined, item: Ex, text: string, now: string): ExerciseNote[] {
	const key = noteKey(item.exercise_id, item.name);
	const rest = (notes ?? []).filter((n) => n.exercise_key !== key);
	const note = text.trim().slice(0, NOTE_MAX);
	if (!key || !note) return rest;
	return [{ exercise_key: key, exercise_id: item.exercise_id || null, exercise_name: item.name, note, updated: now }, ...rest];
}
