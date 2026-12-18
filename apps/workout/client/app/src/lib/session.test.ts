import { describe, expect, it } from 'vitest';
import { completeAll, completeItem, doWarmup, undoWarmup, editSet, fromServer, hasProgress, itemProgress, markSet, uncheckSet, newLocalSession, plannedReps, toSaveArgs, uncompleteItem, unmarkSet } from './session.ts';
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

describe('newLocalSession with the last loads', () => {
	it('fills each set with the load of the same set last time, by exercise id or by name', () => {
		const s = newLocalSession(B, NOW, { Barbell_Bench_Press: [40, 42.5, null, 45], 'name:remada': [30] });
		const loads = (k: string) => s.sets.filter((r) => r.item_key === k).map((r) => r.load_kg_done);
		// A set without a load last time takes the nearest earlier one; a set past the end, the last.
		expect(loads('sup')).toEqual([40, 42.5, 42.5, 45]);
		expect(loads('rem')).toEqual([30, 30, 30]);
		expect(loads('est')).toEqual([null]);
		expect(s.sets.every((r) => !r.done)).toBe(true);
		expect(s.sets[0].planned_load_kg).toBe(40);
	});

	it('takes the first known load when the first sets had none', () => {
		const s = newLocalSession(B, NOW, { Barbell_Bench_Press: [null, 50] });
		expect(s.sets.filter((r) => r.item_key === 'sup').map((r) => r.load_kg_done)).toEqual([50, 50, 50, 50]);
	});

	it('leaves the loads empty with no history, and marking uses the plan', () => {
		const s = newLocalSession(B, NOW);
		expect(s.sets.every((r) => r.load_kg_done === null)).toBe(true);
		expect(markSet(s, 'sup', 1, undefined, NOW).sets[0].load_kg_done).toBe(40);
	});

	it('marking a filled set keeps the load from last time', () => {
		const s = markSet(newLocalSession(B, NOW, { 'name:remada': [30] }), 'rem', 2, undefined, NOW);
		expect(s.sets.find((r) => r.item_key === 'rem' && r.set_no === 2)).toMatchObject({ done: true, load_kg_done: 30 });
	});
});

describe('session', () => {
	it('editSet changes reps of a pending set without marking it done', () => {
		const s = editSet(newLocalSession(B, NOW), 'sup', 2, { reps_done: 10 });
		expect(s.sets[1]).toMatchObject({ reps_done: 10, done: false, done_at: null });
	});

	it('editSet: a load typed on one set goes to every later set not done yet, and to blank earlier ones', () => {
		let s = editSet(newLocalSession(B, NOW), 'rem', 1, { load_kg_done: 20 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([20, 20, 20]);
		s = editSet(s, 'rem', 2, { load_kg_done: 22.5 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([20, 22.5, 22.5]);
		s = editSet(s, 'rem', 1, { load_kg_done: 25 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([25, 25, 25]);
		expect(s.sets.filter((r) => r.item_key === 'sup').every((r) => r.load_kg_done === null)).toBe(true);
	});

	it('editSet: a set already done keeps its load when an earlier one changes', () => {
		let s = editSet(newLocalSession(B, NOW), 'rem', 1, { load_kg_done: 20 });
		s = markSet(s, 'rem', 2, undefined, NOW);
		s = editSet(s, 'rem', 1, { load_kg_done: 25 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([25, 20, 25]);
	});

	it('editSet: a later change leaves earlier sets that have a load alone', () => {
		let s = editSet(newLocalSession(B, NOW), 'rem', 1, { load_kg_done: 20 });
		s = editSet(s, 'rem', 3, { load_kg_done: 30 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([20, 20, 30]);
	});

	it('editSet: a load that came from last time stays when an earlier set changes', () => {
		const last = { 'name:remada': [30, 32.5, 35] };
		let s = editSet(newLocalSession(B, NOW, last), 'rem', 1, { load_kg_done: 25 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([25, 32.5, 35]);
		// Once typed on, a set is this session's own and later changes reach it again.
		s = editSet(s, 'rem', 2, { load_kg_done: 27.5 });
		s = editSet(s, 'rem', 1, { load_kg_done: 20 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([20, 20, 35]);
	});

	it('editSet: only the sets that came without a load take a new one', () => {
		// Last time had 2 sets of supino; with nothing for set 3+ they take set 2's load, as inherited.
		const s = editSet(newLocalSession(B, NOW, { Barbell_Bench_Press: [40] }), 'sup', 1, { load_kg_done: 45 });
		expect(s.sets.filter((r) => r.item_key === 'sup').map((r) => r.load_kg_done)).toEqual([45, 40, 40, 40]);
		const blank = editSet(newLocalSession(B, NOW), 'sup', 2, { load_kg_done: 45 });
		expect(blank.sets.filter((r) => r.item_key === 'sup').map((r) => r.load_kg_done)).toEqual([45, 45, 45, 45]);
	});

	it('editSet: a set cleared after unmarking takes the new load again', () => {
		let s = newLocalSession(B, NOW, { 'name:remada': [30] });
		s = unmarkSet(markSet(s, 'rem', 3, undefined, NOW), 'rem', 3);
		s = editSet(s, 'rem', 1, { load_kg_done: 25 });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([25, 30, 25]);
	});

	it('the mark of a load from last time stays on the phone', () => {
		const s = newLocalSession(B, NOW, { 'name:remada': [30] });
		expect(JSON.stringify(toSaveArgs(s))).not.toContain('load_from_last');
	});

	it('editSet: clearing a load clears only that set', () => {
		let s = editSet(newLocalSession(B, NOW), 'rem', 1, { load_kg_done: 20 });
		s = editSet(s, 'rem', 3, { load_kg_done: null });
		expect(s.sets.filter((r) => r.item_key === 'rem').map((r) => r.load_kg_done)).toEqual([20, 20, null]);
	});

	it('markSet keeps the reps and load typed on the row before checking it', () => {
		let s = editSet(newLocalSession(B, NOW), 'sup', 1, { reps_done: 6, load_kg_done: 37.5 });
		s = markSet(s, 'sup', 1, undefined, NOW);
		expect(s.sets[0]).toMatchObject({ reps_done: 6, load_kg_done: 37.5, done: true });
		expect(markSet(newLocalSession(B, NOW), 'sup', 1, undefined, NOW).sets[0]).toMatchObject({ reps_done: 8, load_kg_done: 40 });
	});

	it('uncheckSet takes the check off and keeps what was typed', () => {
		const s = uncheckSet(markSet(editSet(newLocalSession(B, NOW), 'sup', 1, { reps_done: 6 }), 'sup', 1, undefined, NOW), 'sup', 1);
		expect(s.sets[0]).toMatchObject({ reps_done: 6, load_kg_done: 40, done: false, done_at: null });
	});

	it('completeItem marks every pending set of one exercise as planned and keeps what was already recorded', () => {
		let s = markSet(newLocalSession(B, NOW), 'sup', 2, { reps_done: 6, load_kg_done: 42.5 }, NOW);
		s = completeItem(s, 'sup', NOW + 1000);
		const sup = s.sets.filter((r) => r.item_key === 'sup');
		expect(sup.every((r) => r.done)).toBe(true);
		expect(sup[0]).toMatchObject({ reps_done: 8, load_kg_done: 40, done_at: '2026-12-16T10:00:01.000Z' });
		expect(sup[1]).toMatchObject({ reps_done: 6, load_kg_done: 42.5, done_at: '2026-12-16T10:00:00.000Z' });
		expect(s.sets.filter((r) => r.item_key !== 'sup').some((r) => r.done)).toBe(false);
		expect(completeItem(s, 'est', NOW).sets.find((r) => r.item_key === 'est')).toMatchObject({ done: true, minutes_done: 15 });
	});

	it('uncompleteItem clears every set of one exercise only', () => {
		let s = completeItem(completeItem(newLocalSession(B, NOW), 'sup', NOW), 'rem', NOW);
		s = uncompleteItem(s, 'sup');
		expect(s.sets.filter((r) => r.item_key === 'sup').some((r) => r.done || r.reps_done !== null)).toBe(false);
		expect(s.sets.filter((r) => r.item_key === 'rem').every((r) => r.done)).toBe(true);
	});

	it('itemProgress counts done and total sets of one exercise', () => {
		const s = markSet(newLocalSession(B, NOW), 'rem', 1, undefined, NOW);
		expect(itemProgress(s, 'rem')).toEqual({ done: 1, total: 3 });
		expect(itemProgress(s, 'sup')).toEqual({ done: 0, total: 4 });
	});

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

	it('plannedReps reads the number before words like "cada perna", and still nothing from a duration', () => {
		expect(plannedReps('8 cada perna')).toBe(8);
		expect(plannedReps('10 cada lado')).toBe(10);
		expect(plannedReps('12 cada braço')).toBe(12);
		expect(plannedReps('12 passos')).toBe(12);
		expect(plannedReps('8-10 cada perna')).toBe(8);
		expect(plannedReps(' 15 ')).toBe(15);
		expect(plannedReps('40 s')).toBeNull();
		expect(plannedReps('30 s cada lado')).toBeNull();
		expect(plannedReps('45s')).toBeNull();
		expect(plannedReps('30 seg')).toBeNull();
		expect(plannedReps('1 min')).toBeNull();
		expect(plannedReps('2 minutos')).toBeNull();
		expect(plannedReps('até a falha')).toBeNull();
		expect(plannedReps('')).toBeNull();
	});
});

describe('warm-up', () => {
	const warmup = [{ name: 'Bicicleta leve', amount: '5 min', tips: null, exercise_id: null, images: [] }];
	const W: Workout = { ...B, warmup };

	it('a new session carries the workout warm-up, not done yet', () => {
		const s = newLocalSession(W, NOW);
		expect(s.warmup).toEqual(warmup);
		expect(s.warmup_done_at).toBe(null);
		expect(newLocalSession(B, NOW).warmup).toEqual([]);
	});

	it('doWarmup marks the whole warm-up at once, and undoWarmup takes it back; both go to the server', () => {
		let s = doWarmup(newLocalSession(W, NOW), NOW);
		expect(s.warmup_done_at).toBe(new Date(NOW).toISOString());
		expect(toSaveArgs(s)).toMatchObject({ warmup_done_at: new Date(NOW).toISOString() });
		expect(hasProgress(s)).toBe(true);
		s = undoWarmup(s);
		expect(s.warmup_done_at).toBe(null);
		expect(toSaveArgs(s)).toMatchObject({ warmup_done_at: null });
	});

	it('completeAll also marks the warm-up when there is one', () => {
		expect(completeAll(newLocalSession(W, NOW), NOW).warmup_done_at).toBe(new Date(NOW).toISOString());
		expect(completeAll(newLocalSession(B, NOW), NOW).warmup_done_at).toBe(null);
	});

	it('fromServer keeps the warm-up done mark, and a session kept before the warm-up existed sends none', () => {
		const srv = { id: 'S1', client_id: 'c', workout: 'W-B', workout_code: 'B', workout_title: 'x', started_at: null, sets: [], warmup_done_at: '2026-12-16T10:00:00.000Z' } as any;
		const s = fromServer(srv, [], warmup);
		expect(s.warmup).toEqual(warmup);
		expect(s.warmup_done_at).toBe('2026-12-16T10:00:00.000Z');
		const old = { ...newLocalSession(B, NOW) } as any;
		delete old.warmup; delete old.warmup_done_at;
		expect('warmup_done_at' in JSON.parse(JSON.stringify(toSaveArgs(old)))).toBe(false);
	});
});
