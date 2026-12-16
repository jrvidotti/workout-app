import { describe, expect, it } from 'vitest';
import { completeAll, fromServer, hasProgress, markSet, newLocalSession, plannedReps, toSaveArgs, unmarkSet } from './session.ts';
import type { Workout } from './types.ts';

const item = (over: object) => ({
	item_key: 'k', exercise_id: null, name: 'x', tips: null, images: [], kind: 'strength' as const,
	sets: null, reps: null, load_kg: null, rest_sec: 90, minutes: null, notes: null, ...over
});

const B: Workout = {
	id: 'W-B', code: 'B', title: 'Superiores', sequence: 2, active: true, notes: null,
	items: [
		item({ item_key: 'sup', exercise_id: 'Barbell_Bench_Press', name: 'Supino reto', sets: 4, reps: '8', load_kg: 40 }),
		item({ item_key: 'rem', name: 'Remada', sets: 3, reps: '8-10', load_kg: null }),
		item({ item_key: 'est', name: 'Esteira', kind: 'time', minutes: 15, rest_sec: null })
	]
};
const NOW = Date.UTC(2026, 11, 16, 10, 0, 0);

describe('session', () => {
	// The screens hand over Svelte 5 $state proxies, which structuredClone refuses
	// (Safari: "The object can not be cloned."). Starting a workout must still work.
	const proxied = <T extends object>(o: T): T =>
		new Proxy(o, { get: (t, k, r) => { const v = Reflect.get(t, k, r); return v && typeof v === 'object' ? proxied(v) : v; } });

	it('newLocalSession accepts a workout whose items are reactive proxies, and copies them', () => {
		const w = proxied(structuredClone(B));
		const s = newLocalSession(w, NOW);
		expect(s.items).toEqual(B.items);
		expect(s.sets).toHaveLength(8);
		expect(() => structuredClone(s)).not.toThrow();
		w.items[0].name = 'mudou';
		expect(s.items[0].name).toBe('Supino reto');
	});

	it('fromServer accepts reactive proxies too', () => {
		const sess = { client_id: 'c', id: 'S1', workout: 'W-B', workout_code: 'B', workout_title: 'Superiores', started_at: '2026-12-16T10:00:00.000Z', sets: newLocalSession(B, NOW).sets };
		const s = fromServer(proxied(sess) as never, proxied(structuredClone(B)).items);
		expect(s.items).toEqual(B.items);
		expect(() => structuredClone(s)).not.toThrow();
	});

	it('newLocalSession makes the same rows as the server: item_key and set_no per planned set, one for time', () => {
		const s = newLocalSession(B, NOW);
		expect(s.client_id).toMatch(/^[0-9a-f-]{36}$/);
		expect(s.id).toBeNull();
		expect(s.started_at).toBe('2026-12-16T10:00:00.000Z');
		expect(s.sets.map((r) => `${r.item_key}#${r.set_no}`)).toEqual([
			'sup#1', 'sup#2', 'sup#3', 'sup#4', 'rem#1', 'rem#2', 'rem#3', 'est#1'
		]);
		expect(s.sets[0]).toMatchObject({ planned_reps: '8', planned_load_kg: 40, done: false, kind: 'strength' });
		expect(s.sets[7]).toMatchObject({ kind: 'time', planned_reps: null, planned_load_kg: null });
	});

	it('markSet without a patch copies the plan into *_done and marks it done', () => {
		const s = markSet(newLocalSession(B, NOW), 'sup', 2, undefined, NOW + 60_000);
		expect(s.sets[1]).toMatchObject({ reps_done: 8, load_kg_done: 40, done: true, done_at: '2026-12-16T10:01:00.000Z' });
		expect(s.sets[0].done).toBe(false);
		const t = markSet(s, 'est', 1, undefined, NOW);
		expect(t.sets[7]).toMatchObject({ minutes_done: 15, done: true });
	});

	it('markSet with a patch keeps what was really done', () => {
		const s = markSet(newLocalSession(B, NOW), 'sup', 1, { load_kg_done: 42.5 }, NOW);
		expect(s.sets[0]).toMatchObject({ load_kg_done: 42.5, reps_done: 8, done: true });
		const u = markSet(s, 'sup', 1, { reps_done: 6 }, NOW);
		expect(u.sets[0]).toMatchObject({ load_kg_done: 42.5, reps_done: 6 });
	});

	it('completeAll marks only the pending sets and leaves edited ones alone', () => {
		let s = newLocalSession(B, NOW);
		s = markSet(s, 'sup', 1, { load_kg_done: 42.5, reps_done: 6 }, NOW);
		const all = completeAll(s, NOW + 1000);
		expect(all.sets.every((r) => r.done)).toBe(true);
		expect(all.sets[0]).toMatchObject({ load_kg_done: 42.5, reps_done: 6, done_at: s.sets[0].done_at });
		expect(all.sets[4]).toMatchObject({ reps_done: 8, load_kg_done: null });
	});

	it('unmarkSet clears what was done', () => {
		const s = unmarkSet(markSet(newLocalSession(B, NOW), 'sup', 1, undefined, NOW), 'sup', 1);
		expect(s.sets[0]).toMatchObject({ done: false, reps_done: null, load_kg_done: null, done_at: null });
		expect(hasProgress(s)).toBe(false);
	});

	it('toSaveArgs names the session by id once known, else by client_id', () => {
		const s = markSet(newLocalSession(B, NOW), 'sup', 1, undefined, NOW);
		const a = toSaveArgs(s) as any;
		expect(a.client_id).toBe(s.client_id);
		expect(a.session).toBeUndefined();
		expect(a.sets[0]).toEqual({
			item_key: 'sup', set_no: 1, reps_done: 8, load_kg_done: 40, minutes_done: null, done: true,
			done_at: '2026-12-16T10:00:00.000Z'
		});
		expect((toSaveArgs({ ...s, id: 'S-1' }) as any).session).toBe('S-1');
	});

	it('plannedReps reads a number or the low end of a range, and nothing from a duration', () => {
		expect(plannedReps('8')).toBe(8);
		expect(plannedReps('8-10')).toBe(8);
		expect(plannedReps('8 a 10')).toBe(8);
		expect(plannedReps('30 s')).toBeNull();
		expect(plannedReps(null)).toBeNull();
	});
});
