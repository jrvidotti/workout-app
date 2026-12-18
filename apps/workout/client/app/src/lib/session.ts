// The session in progress, as the phone keeps it. It is born here (with or without signal) with the
// same rows the server makes in startSession — one per planned set, keyed by item_key and set_no, one
// for a timed item — so every save can be matched row by row whatever happens to the plan meanwhile.
import type { Item, Session, SessionSet, WarmupItem, Workout } from './types.ts';

export interface LocalSession {
	client_id: string;
	/** The server's id once startSession answered; until then the server knows it by client_id. */
	id: string | null;
	workout: string;
	workout_code: string;
	workout_title: string;
	started_at: string;
	/** The plan's items when the session started, for photos, rest and tips. */
	items: Item[];
	/** The workout's warm-up when the session started, done all at once; missing in a session kept before it existed. */
	warmup?: WarmupItem[];
	warmup_done_at?: string | null;
	sets: SessionSet[];
	/** The rest running now: it ends at `endsAt` (ms) whatever the screen did meanwhile. */
	rest: { endsAt: number; item_key: string } | null;
}

export type SetPatch = Partial<Pick<SessionSet, 'reps_done' | 'load_kg_done' | 'minutes_done'>>;

/** The reps of "8", of the low end of "8-10" / "8 a 10", and of the number before words such as
 *  "8 cada perna" or "12 passos"; nothing from a duration ("30 s", "30 s cada lado", "1 min") or text
 *  that does not start with a number. */
export function plannedReps(text: string | null | undefined): number | null {
	const m = /^\s*(\d+)\s*(?:(?:-|–|a)\s*\d+\s*)?(.*)$/i.exec(text ?? '');
	if (!m) return null;
	if (/^(?:s|seg|segs|segundos?|min|mins|minutos?|h|horas?)\b/i.test(m[2])) return null;
	return Number(m[1]);
}

export function uuid(): string {
	if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
		const r = (Math.random() * 16) | 0;
		return (c === 'x' ? r : (r & 3) | 8).toString(16);
	});
}

/** A plain copy. structuredClone refuses the Svelte $state proxies the screens pass in (Safari: "The object
 *  can not be cloned."); everything here is plain JSON, so a JSON round trip copies it safely. */
const copy = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

/** Loads by set number (index 0 is set 1) from the last time, keyed by `exerciseKey`. */
export type LastLoads = Record<string, (number | null)[]>;

/** The key that ties one exercise across workouts: its Free Exercise DB id, else its name (as the server makes it). */
export const exerciseKey = (r: { exercise_id?: string | null; name?: string | null }) =>
	r.exercise_id || 'name:' + String(r.name ?? '').trim().toLowerCase();

/** Set `set_no`'s load from last time: the same set, else the nearest earlier one with a load, else the first. */
function lastLoad(loads: (number | null)[] | undefined, set_no: number): number | null {
	if (!loads) return null;
	for (let i = Math.min(set_no, loads.length) - 1; i >= 0; i--) if (loads[i] != null) return loads[i];
	return loads.find((l) => l != null) ?? null;
}

function plannedRows(items: Item[], last: LastLoads): SessionSet[] {
	const rows: SessionSet[] = [];
	for (const i of items) {
		const base = {
			item_key: i.item_key, exercise_id: i.exercise_id, name: i.name, kind: i.kind,
			reps_done: null, load_kg_done: null, minutes_done: null, done: false, done_at: null
		};
		if (i.kind === 'time') rows.push({ ...base, set_no: 1, planned_reps: null, planned_load_kg: null });
		else {
			const loads = last[exerciseKey(i)];
			for (let n = 1; n <= (i.sets ?? 0); n++)
				{
				const load = lastLoad(loads, n);
				rows.push({ ...base, set_no: n, planned_reps: i.reps, planned_load_kg: i.load_kg, load_kg_done: load, load_from_last: load !== null });
			}
		}
	}
	return rows;
}

/** A new session from the plan; each set's load starts as what was used last time, when known. */
export function newLocalSession(w: Workout, now: number, last: LastLoads = {}): LocalSession {
	const items = copy(w.items);
	return {
		client_id: uuid(), id: null, workout: w.id, workout_code: w.code, workout_title: w.title,
		started_at: new Date(now).toISOString(), items, warmup: copy(w.warmup ?? []), warmup_done_at: null,
		sets: plannedRows(items, last), rest: null
	};
}

/** A session the server already has (reopened from `overview.open`), with the plan items to show it. */
export function fromServer(s: Session, items: Item[], warmup: WarmupItem[] = []): LocalSession {
	return {
		client_id: s.client_id, id: s.id, workout: s.workout ?? '', workout_code: s.workout_code ?? '',
		workout_title: s.workout_title ?? '', started_at: s.started_at ?? new Date().toISOString(),
		items: copy(items), warmup: copy(warmup), warmup_done_at: s.warmup_done_at ?? null, sets: copy(s.sets), rest: null
	};
}

const itemOf = (s: LocalSession, key: string) => s.items.find((i) => i.item_key === key);

function done(s: LocalSession, r: SessionSet, now: number, patch?: SetPatch): SessionSet {
	const base: SessionSet = r.done
		? r
		: {
				...r,
				// What was typed on the row first, else the plan.
				reps_done: r.kind === 'time' ? null : (r.reps_done ?? plannedReps(r.planned_reps)),
				load_kg_done: r.kind === 'time' ? null : (r.load_kg_done ?? r.planned_load_kg),
				minutes_done: r.kind === 'time' ? (r.minutes_done ?? itemOf(s, r.item_key)?.minutes ?? null) : null,
				done: true,
				done_at: new Date(now).toISOString()
			};
	return { ...base, ...(patch ?? {}) };
}

/** Marks one set done with the plan, or with what was really done (`patch`). */
export function markSet(s: LocalSession, item_key: string, set_no: number, patch?: SetPatch, now = Date.now()): LocalSession {
	return {
		...s,
		sets: s.sets.map((r) => (r.item_key === item_key && r.set_no === set_no ? done(s, r, now, patch) : r))
	};
}

export function unmarkSet(s: LocalSession, item_key: string, set_no: number): LocalSession {
	return {
		...s,
		sets: s.sets.map((r) =>
			r.item_key === item_key && r.set_no === set_no
				? { ...r, reps_done: null, load_kg_done: null, minutes_done: null, done: false, done_at: null }
				: r
		)
	};
}

/** "Concluir tudo": every pending set as planned; sets already marked keep what was recorded. */
export function completeAll(s: LocalSession, now = Date.now()): LocalSession {
	const warm = s.warmup?.length && !s.warmup_done_at ? { warmup_done_at: new Date(now).toISOString() } : {};
	return { ...s, ...warm, rest: null, sets: s.sets.map((r) => (r.done ? r : done(s, r, now))) };
}

/** "Concluir aquecimento": the whole warm-up at once. */
export const doWarmup = (s: LocalSession, now = Date.now()): LocalSession => ({ ...s, warmup_done_at: new Date(now).toISOString() });

/** Takes the warm-up's check back. */
export const undoWarmup = (s: LocalSession): LocalSession => ({ ...s, warmup_done_at: null });

/** A value typed on a set's row, done or not. A load typed on one set also goes to every later set of that
 *  exercise not done yet, and to earlier sets whose load is still blank; sets already done keep theirs, and so
 *  do sets whose load came filled in from last time and nobody has typed on. */
export function editSet(s: LocalSession, item_key: string, set_no: number, patch: SetPatch): LocalSession {
	const fill = patch.load_kg_done ?? null;
	const typed = 'load_kg_done' in patch ? { load_from_last: false } : {};
	return {
		...s,
		sets: s.sets.map((r) => {
			if (r.item_key !== item_key) return r;
			if (r.set_no === set_no) return { ...r, ...patch, ...typed };
			if (fill === null || r.kind === 'time' || r.done) return r;
			if (r.load_from_last && r.load_kg_done !== null) return r;
			return r.set_no > set_no || r.load_kg_done === null ? { ...r, load_kg_done: fill, load_from_last: false } : r;
		})
	};
}

/** Takes the check off one set and keeps what was typed on its row. */
export function uncheckSet(s: LocalSession, item_key: string, set_no: number): LocalSession {
	return {
		...s,
		sets: s.sets.map((r) => (r.item_key === item_key && r.set_no === set_no ? { ...r, done: false, done_at: null } : r))
	};
}

/** "Concluir" on one exercise of the list: its pending sets as planned; sets already marked keep what was recorded. */
export function completeItem(s: LocalSession, item_key: string, now = Date.now()): LocalSession {
	return { ...s, sets: s.sets.map((r) => (r.item_key === item_key && !r.done ? done(s, r, now) : r)) };
}

/** Undoes "Concluir" on one exercise: every set of it back to pending. */
export function uncompleteItem(s: LocalSession, item_key: string): LocalSession {
	return {
		...s,
		sets: s.sets.map((r) =>
			r.item_key === item_key ? { ...r, reps_done: null, load_kg_done: null, minutes_done: null, done: false, done_at: null } : r
		)
	};
}

/** How many sets of one exercise are done, of how many. */
export function itemProgress(s: LocalSession, item_key: string): { done: number; total: number } {
	const rows = s.sets.filter((r) => r.item_key === item_key);
	return { done: rows.filter((r) => r.done).length, total: rows.length };
}

export const hasProgress = (s: LocalSession) => !!s.warmup_done_at || s.sets.some((r) => r.done);

/** The session's reference for the server: its id once known, else its client_id. */
export const ref = (s: LocalSession): { session: string } | { client_id: string } =>
	s.id ? { session: s.id } : { client_id: s.client_id };

export function toSaveArgs(s: LocalSession): object {
	return {
		...ref(s),
		// Left out for a session kept before the warm-up existed, so the server keeps what it has.
		warmup_done_at: s.warmup_done_at,
		sets: s.sets.map((r) => ({
			item_key: r.item_key, set_no: r.set_no, reps_done: r.reps_done, load_kg_done: r.load_kg_done,
			minutes_done: r.minutes_done, done: r.done, done_at: r.done_at
		}))
	};
}
