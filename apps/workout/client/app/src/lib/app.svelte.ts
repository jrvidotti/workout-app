// The app's shared state: the overview (cached for opening without signal), the session in progress
// and the number of changes still to send. Every change to the session is saved on the phone first and
// sent through the queue, so a gym without signal loses nothing.
import { Offline, ServerError, call, logout } from './api.ts';
import { queue } from './queue.ts';
import { completeItem, doWarmup, fromServer, undoWarmup, markSet, newLocalSession, ref, toSaveArgs, uncompleteItem, type LocalSession } from './session.ts';
import { store } from './store.ts';
import { SYNC_GRACE_MS, showPendingNotice } from './sync.ts';
import { noteKey, withNote } from './notes.ts';
import type { Item, Overview, Workout } from './types.ts';

class AppState {
	overview = $state<Overview | null>(store.overview.load());
	session = $state<LocalSession | null>(store.session.load());
	pending = $state(0);
	/** Changes the server refused, kept until the person has seen them. */
	dropped = $state(0);
	loading = $state(false);
	offline = $state(false);
	/** When the queue last went from empty to not empty, and a clock that ticks once the grace period ends. */
	private pendingSince = $state<number | null>(null);
	private clock = $state(Date.now());
	private graceTimer: ReturnType<typeof setTimeout> | null = null;
	/** Changes still unsent after a few seconds: only then is there something worth telling the person. */
	showPending = $derived(showPendingNotice(this.pending, this.pendingSince, this.clock));
	private started = false;
	private reopened = false;

	init(): void {
		if (this.started || typeof window === 'undefined') return;
		this.started = true;
		queue.subscribe((n, d) => {
			this.pending = n;
			this.dropped = d;
			this.trackPending(n);
		});
		window.addEventListener('online', () => void this.sync());
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'visible') void this.sync();
		});
		// Another tab of the app on this phone: take its session and queue, or the two overwrite each other.
		window.addEventListener('storage', (e: Event) => {
			const key = (e as StorageEvent).key;
			if (key === null || key === 'workout.session') this.session = store.session.load();
			if (key === null || key === 'workout.overview') this.overview = store.overview.load();
			if (key === null || key === 'workout.queue' || key === 'workout.dropped') queue.reload();
		});
		void this.sync().catch((e) => console.warn('workout: sync failed', e));
	}

	/** True the first time it is asked in a visit while a session is open: opening the app goes back to the
	 *  workout once, and "Início" during it then stays on the home screen. */
	takeReopen(): boolean {
		if (!this.session || this.reopened) return false;
		this.reopened = true;
		return true;
	}

	private trackPending(n: number): void {
		if (n === 0) {
			this.pendingSince = null;
			if (this.graceTimer) clearTimeout(this.graceTimer);
			this.graceTimer = null;
			return;
		}
		if (this.pendingSince !== null) return;
		this.pendingSince = Date.now();
		this.clock = this.pendingSince;
		this.graceTimer = setTimeout(() => {
			this.graceTimer = null;
			this.clock = Date.now();
		}, SYNC_GRACE_MS);
	}

	dismissDropped(): void {
		queue.dismissDropped();
	}

	/** Sends what is pending, then reads the overview again. */
	async sync(): Promise<void> {
		await queue.flush();
		await this.refresh();
	}

	async refresh(): Promise<void> {
		this.loading = true;
		try {
			const o = await call<Overview>('overview');
			this.overview = o;
			this.offline = false;
			store.overview.save(o);
			this.adoptOpen(o);
		} catch (e) {
			if (e instanceof Offline) this.offline = true;
			else throw e;
		} finally {
			this.loading = false;
		}
	}

	/** A session the server has open (started on another device, or this one lost it) comes back here. */
	private adoptOpen(o: Overview): void {
		const open = o.open;
		if (!open) {
			// The server closed it (finished elsewhere) and nothing of it is waiting to be sent.
			if (this.session?.id && !queue.pending().some((op) => op.key.endsWith(this.session!.client_id))) {
				this.setSession(null);
			}
			return;
		}
		if (this.session) {
			if (this.session.client_id === open.client_id && !this.session.id) this.setSession({ ...this.session, id: open.id });
			return;
		}
		if (queue.pending().some((op) => op.key === `finish:${open.client_id}` || op.key === `abandon:${open.client_id}`)) return;
		const w = this.workout(open.workout);
		this.setSession(fromServer(open, w?.items ?? [], w?.warmup ?? []));
	}

	get workouts(): Workout[] {
		return this.overview?.plan.workouts ?? [];
	}

	workout(id: string | null | undefined): Workout | undefined {
		return this.workouts.find((w) => w.id === id);
	}

	get next(): Workout | undefined {
		return this.workout(this.overview?.next) ?? this.workouts[0];
	}

	private setSession(s: LocalSession | null): void {
		this.session = s;
		store.session.save(s);
	}

	/** Starts a workout now; without signal it starts on the phone and reaches the server later. */
	async start(w: Workout): Promise<void> {
		const s = newLocalSession(w, Date.now(), this.overview?.last_loads ?? {});
		this.reopened = true; // the start itself opens the session screen
		const args = { workout: w.id, client_id: s.client_id, started_at: s.started_at };
		this.setSession(s);
		try {
			const res = await call<{ id: string }>('startSession', args);
			if (this.session?.client_id === s.client_id) this.setSession({ ...this.session, id: res.id });
		} catch (e) {
			if (e instanceof Offline) {
				queue.enqueue({ method: 'startSession', args, key: `start:${s.client_id}` });
				return;
			}
			this.setSession(null);
			throw e;
		}
	}

	/** Keeps a change on the phone and sends it in the background. */
	update(s: LocalSession, send = true): void {
		this.setSession(s);
		if (!send) return;
		queue.enqueue({ method: 'saveSession', args: toSaveArgs(s), key: `save:${s.client_id}` });
		void queue.flush();
	}

	/** Marks a set as planned and starts that exercise's rest, unless it was the last set left. */
	mark(item_key: string, set_no: number): void {
		const s = this.session;
		if (s) this.update(this.withRest(s, markSet(s, item_key, set_no), item_key));
	}

	/** "Concluir" on the list: the whole exercise as planned, then its rest before the next one. */
	markItem(item_key: string): void {
		const s = this.session;
		if (s) this.update(this.withRest(s, completeItem(s, item_key), item_key));
	}

	/** "Concluir aquecimento": the whole warm-up at once. */
	warmupDone(): void {
		if (this.session) this.update(doWarmup(this.session));
	}

	/** Takes the warm-up's check back. */
	warmupUndo(): void {
		if (this.session) this.update(undoWarmup(this.session));
	}

	/** Undoes "Concluir" on the list; a rest started by that exercise stops too. */
	unmarkItem(item_key: string): void {
		const s = this.session;
		if (!s) return;
		const next = uncompleteItem(s, item_key);
		this.update({ ...next, rest: next.rest?.item_key === item_key ? null : next.rest });
	}

	private withRest(s: LocalSession, next: LocalSession, item_key: string): LocalSession {
		const item = s.items.find((i) => i.item_key === item_key);
		const left = next.sets.some((r) => !r.done);
		const rest = !left
			? null
			: item && item.kind !== 'time' && item.rest_sec
				? { endsAt: Date.now() + item.rest_sec * 1000, item_key }
				: next.rest;
		return { ...next, rest };
	}

	/** The rest changes only on this phone: +15 s, Pular, or its end. */
	setRest(rest: LocalSession['rest']): void {
		if (this.session) this.update({ ...this.session, rest }, false);
	}

	async finish(difficulty: number, note: string): Promise<void> {
		const s = this.session;
		if (!s) return;
		queue.enqueue({ method: 'saveSession', args: toSaveArgs(s), key: `save:${s.client_id}` });
		queue.enqueue({
			method: 'finishSession',
			args: { ...ref(s), difficulty, note, finished_at: new Date().toISOString() },
			key: `finish:${s.client_id}`
		});
		this.setSession(null);
		await this.sync();
	}

	/** Drops the session in progress (Trocar treino, Cancelar treino). */
	async abandon(): Promise<void> {
		const s = this.session;
		if (!s) return;
		queue.enqueue({ method: 'abandonSession', args: ref(s), key: `abandon:${s.client_id}` });
		this.setSession(null);
		await queue.flush();
	}

	async switchTo(w: Workout): Promise<void> {
		await this.abandon();
		await this.start(w);
	}

	async markChangesSeen(ids: string[]): Promise<void> {
		if (this.overview) {
			this.overview = { ...this.overview, changes: this.overview.changes.filter((c) => !ids.includes(c.id)) };
			store.overview.save(this.overview);
		}
		queue.enqueue({ method: 'markChangesSeen', args: { ids }, key: `seen:${ids.join(',')}` });
		await queue.flush();
	}

	/** Saves the note on an exercise on the phone at once and sends it; a blank note removes it. */
	async saveNote(item: Pick<Item, 'exercise_id' | 'name'>, text: string): Promise<void> {
		if (this.overview) {
			const now = new Date().toISOString();
			this.overview = { ...this.overview, exercise_notes: withNote(this.overview.exercise_notes, item, text, now) };
			store.overview.save(this.overview);
		}
		queue.enqueue({
			method: 'saveExerciseNote',
			args: { exercise_id: item.exercise_id, name: item.name, note: text.trim() },
			key: `note:${noteKey(item.exercise_id, item.name)}`
		});
		await queue.flush();
	}

	async signOut(): Promise<void> {
		await logout();
		store.clear();
		queue.clear();
		this.overview = null;
		this.session = null;
	}
}

export const app = new AppState();

/** The sign-in page hands over to the app with a client-side navigation, so the root layout, mounted on
 *  /entrar where it does not start the app, never mounts again: start it here, then go in. */
export async function enterApp(go: () => Promise<void>): Promise<void> {
	app.init();
	await go();
}

/** The server's "another workout is under way" refusal. */
export const isSessionOpen = (e: unknown) => e instanceof ServerError && e.code === 'session_open';
