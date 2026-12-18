import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Overview, Workout } from './types.ts';

class MemoryStorage {
	m = new Map<string, string>();
	getItem(k: string) {
		return this.m.get(k) ?? null;
	}
	setItem(k: string, v: string) {
		this.m.set(k, String(v));
	}
	removeItem(k: string) {
		this.m.delete(k);
	}
	clear() {
		this.m.clear();
	}
}

const A: Workout = {
	id: 'W-A', code: 'A', title: 'Inferiores', sequence: 1, active: true, notes: null,
	items: [
		{ item_key: 'agach', exercise_id: 'Barbell_Squat', name: 'Agachamento', tips: null, images: [], kind: 'strength',
			sets: 2, reps: '10', load_kg: 40, rest_sec: 90, minutes: null, notes: null }
	]
};

type Call = { method: string; body: any };

function server(calls: Call[], online: () => boolean) {
	return vi.fn(async (url: string, init: any) => {
		if (!online()) throw new TypeError('Failed to fetch');
		const method = url.replace('/api/method/workout.services.', '');
		const body = JSON.parse(init.body);
		calls.push({ method, body });
		const data = method === 'app.startSession' ? { id: 'S-1', client_id: body.client_id } : { ok: true };
		return new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
	});
}

async function freshApp() {
	vi.resetModules();
	return (await import('./app.svelte.ts')).app;
}

describe('a workout without signal', () => {
	const storage = new MemoryStorage();
	beforeEach(() => {
		storage.clear();
		vi.unstubAllGlobals();
		vi.stubGlobal('localStorage', storage);
	});

	it('starts on the phone, survives a reload and reaches the server in order once the signal is back', async () => {
		let online = false;
		const calls: Call[] = [];
		vi.stubGlobal('fetch', server(calls, () => online));

		let app = await freshApp();
		await app.start(A);
		expect(app.session?.id).toBeNull();
		app.mark('agach', 1);
		expect(app.session?.rest?.item_key).toBe('agach');

		app = await freshApp(); // the tab was closed
		expect(app.session?.sets[0].done).toBe(true);
		app.mark('agach', 2);
		expect(app.session?.rest).toBeNull(); // the last set starts no rest

		online = true;
		await app.finish(4, 'pesado');
		expect(calls.map((c) => c.method)).toEqual([
			'app.startSession', 'app.saveSession', 'app.finishSession', 'app.overview'
		]);
		const cid = calls[0].body.client_id;
		expect(calls[1].body.client_id).toBe(cid);
		expect(calls[1].body.sets.filter((r: any) => r.done)).toHaveLength(2);
		expect(calls[2].body).toMatchObject({ client_id: cid, difficulty: 4, note: 'pesado' });
		expect(app.session).toBeNull();
		expect(app.pending).toBe(0);
	});

	it('keeps a note on an exercise on the phone without signal and sends the newest one later', async () => {
		let online = false;
		const calls: Call[] = [];
		vi.stubGlobal('fetch', server(calls, () => online));
		storage.setItem('workout.overview', JSON.stringify({ me: { name: 'S', email: 's' }, plan: { workouts: [A] }, next: 'W-A', open: null, week: [], measurements: [], changes: [] }));
		let app = await freshApp();
		await app.saveNote(A.items[0], 'Banco na altura 3');
		await app.saveNote(A.items[0], ' Banco na altura 4 ');
		app = await freshApp(); // the tab was closed
		expect(app.overview?.exercise_notes?.[0]).toMatchObject({ exercise_key: 'Barbell_Squat', note: 'Banco na altura 4' });
		online = true;
		await app.sync();
		const sent = calls.filter((c) => c.method === 'app.saveExerciseNote');
		expect(sent.map((c) => c.body)).toEqual([{ exercise_id: 'Barbell_Squat', name: 'Agachamento', note: 'Banco na altura 4' }]);
	});

	it('with signal, saves name the session by the id the server gave', async () => {
		const calls: Call[] = [];
		vi.stubGlobal('fetch', server(calls, () => true));
		const app = await freshApp();
		await app.start(A);
		expect(app.session?.id).toBe('S-1');
		app.mark('agach', 1);
		await vi.waitFor(() => expect(calls.some((c) => c.method === 'app.saveSession')).toBe(true));
		expect(calls.find((c) => c.method === 'app.saveSession')!.body.session).toBe('S-1');
	});

	it('reopens a session the server has open when the phone has none', async () => {
		const ov: Overview = {
			me: { name: 'J', email: 'j@x' }, plan: { workouts: [A] }, next: 'W-A', week: [], measurements: [], changes: [],
			open: {
				id: 'S-9', workout: 'W-A', workout_code: 'A', workout_title: 'Inferiores', date: '2026-12-16',
				started_at: '2026-12-16T10:00:00Z', finished_at: null, duration_sec: null, status: 'In Progress',
				difficulty: null, note: null, client_id: 'other-phone', sets: []
			}
		};
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ data: ov }), { status: 200 })));
		const app = await freshApp();
		await app.refresh();
		expect(app.session).toMatchObject({ id: 'S-9', client_id: 'other-phone', workout_code: 'A' });
		expect(app.session?.items).toHaveLength(1);
	});

	it('opens the session screen by itself only once per visit', async () => {
		vi.stubGlobal('fetch', server([], () => false));
		let app = await freshApp();
		expect(app.takeReopen()).toBe(false);
		await app.start(A);
		expect(app.takeReopen()).toBe(false); // starting already opened the session screen
		app = await freshApp(); // the app is opened again later
		expect(app.takeReopen()).toBe(true);
		expect(app.takeReopen()).toBe(false); // "Início" during the workout stays on the home screen
	});

	it("follows a change another tab made to the session and the queue", async () => {
		vi.stubGlobal('fetch', server([], () => false));
		const win = new EventTarget();
		vi.stubGlobal('window', win);
		vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'hidden' }));
		const app = await freshApp();
		app.init();
		await app.start(A);
		const other = await freshApp(); // the second tab, same localStorage
		other.mark('agach', 1);
		win.dispatchEvent(Object.assign(new Event('storage'), { key: 'workout.session' }));
		win.dispatchEvent(Object.assign(new Event('storage'), { key: 'workout.queue' }));
		expect(app.session?.sets[0].done).toBe(true);
		app.mark('agach', 2); // this tab's save carries both sets
		const stored = JSON.parse(localStorage.getItem('workout.queue')!) as { key: string; args: any }[];
		const save = stored.find((o) => o.key.startsWith('save:'))!;
		expect(save.args.sets.filter((r: any) => r.done)).toHaveLength(2);
		expect(stored.some((o) => o.key.startsWith('start:'))).toBe(true);
	});

	it('counts the changes the server refused', async () => {
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: { type: 'ValidationError', message: 'não' } }), { status: 417 })));
		vi.stubGlobal('window', new EventTarget());
		vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'hidden' }));
		const app = await freshApp();
		app.init();
		const { queue } = await import('./queue.ts');
		queue.enqueue({ method: 'saveSession', args: {}, key: 'save:x' });
		await queue.flush();
		expect(app.dropped).toBe(1);
		app.dismissDropped();
		expect(app.dropped).toBe(0);
	});

	it('starts the app when the sign-in page hands over, which reloads nothing', async () => {
		vi.stubGlobal('fetch', server([], () => false));
		vi.stubGlobal('window', new EventTarget());
		vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'hidden' }));
		vi.resetModules();
		const { app, enterApp } = await import('./app.svelte.ts');
		const init = vi.spyOn(app, 'init');
		const order: string[] = [];
		init.mockImplementation(() => void order.push('init'));
		await enterApp(async () => void order.push('go'));
		expect(order).toEqual(['init', 'go']);
	});
});
