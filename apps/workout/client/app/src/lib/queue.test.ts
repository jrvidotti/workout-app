import { beforeEach, describe, expect, it, vi } from 'vitest';

class MemoryStorage {
	private m = new Map<string, string>();
	getItem(k: string) {
		return this.m.has(k) ? this.m.get(k)! : null;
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

const storage = new MemoryStorage();
vi.stubGlobal('localStorage', storage);

const ok = (data: unknown = {}) =>
	new Response(JSON.stringify({ data }), { status: 200, headers: { 'Content-Type': 'application/json' } });
const refused = (status: number) =>
	new Response(JSON.stringify({ error: { type: 'ValidationError', message: 'não' } }), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});

async function freshQueue() {
	vi.resetModules();
	return await import('./queue.ts');
}

describe('queue', () => {
	beforeEach(() => {
		storage.clear();
		vi.unstubAllGlobals();
		vi.stubGlobal('localStorage', storage);
	});

	it('two ops with the same key become one, the newest', async () => {
		const { queue } = await freshQueue();
		queue.enqueue({ method: 'saveSession', args: { n: 1 }, key: 'save:S1' });
		queue.enqueue({ method: 'saveSession', args: { n: 2 }, key: 'save:S1' });
		queue.enqueue({ method: 'finishSession', args: { session: 'S1' }, key: 'finish:S1' });
		expect(queue.pending()).toHaveLength(2);
		expect(queue.pending()[0].args).toEqual({ n: 2 });
	});

	it('flush keeps the queue when the network fails', async () => {
		const { queue } = await freshQueue();
		vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
		queue.enqueue({ method: 'saveSession', args: {}, key: 'save:S1' });
		await queue.flush();
		expect(queue.pending()).toHaveLength(1);
	});

	it('flush empties the queue on 200, in order', async () => {
		const { queue } = await freshQueue();
		const seen: string[] = [];
		vi.stubGlobal('fetch', vi.fn(async (url: string) => { seen.push(url); return ok(); }));
		queue.enqueue({ method: 'saveSession', args: {}, key: 'save:S1' });
		queue.enqueue({ method: 'finishSession', args: {}, key: 'finish:S1' });
		await queue.flush();
		expect(queue.pending()).toHaveLength(0);
		expect(seen).toEqual([
			'/api/method/workout.services.app.saveSession',
			'/api/method/workout.services.app.finishSession'
		]);
	});

	it('flush drops an op the server refuses with 400 and goes on', async () => {
		const { queue } = await freshQueue();
		const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
		let n = 0;
		vi.stubGlobal('fetch', vi.fn(async () => (n++ === 0 ? refused(400) : ok())));
		queue.enqueue({ method: 'saveSession', args: {}, key: 'save:S1' });
		queue.enqueue({ method: 'finishSession', args: {}, key: 'finish:S1' });
		await queue.flush();
		expect(queue.pending()).toHaveLength(0);
		expect(spy).toHaveBeenCalled();
		expect(queue.dropped()).toHaveLength(1);
	});

	it('a refused op is kept on the phone until the person has seen it', async () => {
		const first = await freshQueue();
		vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubGlobal('fetch', vi.fn(async () => refused(400)));
		first.queue.enqueue({ method: 'startSession', args: {}, key: 'start:C1' });
		await first.queue.flush();
		const counts: number[] = [];
		const second = await freshQueue();
		second.queue.subscribe((_n, dropped) => counts.push(dropped));
		expect(second.queue.dropped()).toHaveLength(1);
		expect(second.queue.dropped()[0].error).toBe('não');
		second.queue.dismissDropped();
		expect(second.queue.dropped()).toHaveLength(0);
		expect(counts).toEqual([1, 0]);
		expect((await freshQueue()).queue.dropped()).toHaveLength(0);
	});

	it('a reloaded module reads the queue from localStorage', async () => {
		const first = await freshQueue();
		first.queue.enqueue({ method: 'saveSession', args: { a: 1 }, key: 'save:S1' });
		expect(storage.getItem('workout.queue')).toContain('save:S1');
		const second = await freshQueue();
		expect(second.queue.pending()).toEqual([{ method: 'saveSession', args: { a: 1 }, key: 'save:S1' }]);
	});

	it('a flush asked for while another runs is not lost', async () => {
		const { queue } = await freshQueue();
		let online = false;
		const sent: string[] = [];
		vi.stubGlobal('fetch', vi.fn(async (url: string) => {
			if (!online) throw new TypeError('Failed to fetch');
			sent.push(url);
			return ok();
		}));
		queue.enqueue({ method: 'saveSession', args: {}, key: 'save:S1' });
		const first = queue.flush();
		online = true;
		queue.enqueue({ method: 'finishSession', args: {}, key: 'finish:S1' });
		await queue.flush();
		await first;
		expect(sent).toHaveLength(2);
		expect(queue.pending()).toHaveLength(0);
	});
});
