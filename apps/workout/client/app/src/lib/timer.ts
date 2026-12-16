// Clocks computed from timestamps, never from counted ticks: a locked phone or a throttled tab stops
// timers, but the clock keeps going, so the rest ends at the right moment when the screen comes back.

/** Milliseconds left until `endsAt` (0 once it has passed). */
export function restRemaining(endsAt: number, now: number): number {
	return Math.max(0, endsAt - now);
}

/** The rest's new end after "+N s". */
export function addRest(endsAt: number, seconds: number): number {
	return endsAt + seconds * 1000;
}

/** Milliseconds since `startedAt` (0 if the phone's clock is behind). */
export function elapsed(startedAt: number, now: number): number {
	return Math.max(0, now - startedAt);
}

const pad = (n: number) => String(n).padStart(2, '0');

/** "mm:ss", or "h:mm:ss" from one hour up. */
export function formatClock(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60);
	const s = total % 60;
	return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
