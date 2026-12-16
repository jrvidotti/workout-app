// The send queue: every change the trainee makes in a session is saved locally at once and sent in the
// background. It lives in localStorage["workout.queue"], so a closed tab or a dead phone loses nothing.
//
// - An op with the same `key` as a pending one replaces it (the newest state of a session wins).
// - No network or a server that is down: the op stays and the next flush tries again.
// - Signed out (401/403): the op stays and flushing stops; the app goes to the sign-in page.
// - The server refused (any other 4xx/5xx with a ddcore error): the op is dropped, because sending it
//   again would be refused again, and kept in `dropped()` (also in localStorage) until the person has
//   seen it, so a refused change never disappears without a word.
import { Offline, ServerError, SessionExpired, goToLogin, request } from './api.ts';
import { readJSON, writeJSON } from './local.ts';

export interface Op {
	method: string;
	args: object;
	key: string;
}

const STORAGE_KEY = 'workout.queue';
const DROPPED_KEY = 'workout.dropped';

export interface Dropped {
	op: Op;
	error: string;
}

function create() {
	let ops: Op[] = readJSON<Op[]>(STORAGE_KEY, []).filter(
		(o) => o && typeof o.method === 'string' && typeof o.key === 'string'
	);
	let droppedOps: Dropped[] = readJSON<Dropped[]>(DROPPED_KEY, []).filter((d) => d && d.op && typeof d.error === 'string');
	const listeners = new Set<(pending: number, dropped: number) => void>();
	let running: Promise<void> | null = null;
	let again = false;

	function persist() {
		writeJSON(STORAGE_KEY, ops.length ? ops : null);
		writeJSON(DROPPED_KEY, droppedOps.length ? droppedOps : null);
		for (const fn of listeners) fn(ops.length, droppedOps.length);
	}

	async function run(): Promise<void> {
		while (ops.length) {
			const op = ops[0];
			try {
				await request(op.method, op.args);
			} catch (e) {
				if (e instanceof Offline) return;
				if (e instanceof SessionExpired) {
					goToLogin();
					return;
				}
				const message = e instanceof ServerError ? e.message : String(e);
				console.warn(`workout: dropped ${op.method} (${op.key}): ${message}`);
				droppedOps.push({ op, error: message });
			}
			// The op that was sent is no longer necessarily first: an enqueue with its key during the
			// request replaced it in place, and that newer state still has to go.
			const i = ops.indexOf(op);
			if (i >= 0) ops.splice(i, 1);
			persist();
		}
	}

	return {
		enqueue(op: Op): void {
			const i = ops.findIndex((o) => o.key === op.key);
			if (i >= 0) ops[i] = op;
			else ops.push(op);
			persist();
		},
		/** Sends what is pending, in order. A call during a run shares it and makes it go round once more,
		 *  so an op enqueued meanwhile (or a network that just came back) is not left waiting. */
		flush(): Promise<void> {
			if (running) {
				again = true;
				return running;
			}
			running = (async () => {
				try {
					do {
						again = false;
						await run();
					} while (again);
				} finally {
					running = null;
				}
			})();
			return running;
		},
		pending(): Op[] {
			return ops.slice();
		},
		dropped(): Dropped[] {
			return droppedOps.slice();
		},
		/** The person has seen the refused changes. */
		dismissDropped(): void {
			droppedOps = [];
			persist();
		},
		/** Called with the pending and refused counts after every change. */
		subscribe(fn: (pending: number, dropped: number) => void): () => void {
			listeners.add(fn);
			fn(ops.length, droppedOps.length);
			return () => listeners.delete(fn);
		},
		/** Another tab changed the queue: take its copy, so neither tab overwrites the other's ops. */
		reload(): void {
			ops = readJSON<Op[]>(STORAGE_KEY, []).filter((o) => o && typeof o.method === 'string' && typeof o.key === 'string');
			droppedOps = readJSON<Dropped[]>(DROPPED_KEY, []).filter((d) => d && d.op && typeof d.error === 'string');
			for (const fn of listeners) fn(ops.length, droppedOps.length);
		},
		clear(): void {
			ops = [];
			droppedOps = [];
			persist();
		}
	};
}

export const queue = create();
