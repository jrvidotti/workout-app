import { describe, expect, it } from 'vitest';
import { addRest, elapsed, formatClock, restRemaining } from './timer.ts';

describe('timer', () => {
	it('rest is over once now passes its end, by the clock and not by ticks', () => {
		expect(restRemaining(1000 + 90_000, 1000 + 95_000)).toBe(0);
		expect(restRemaining(1000 + 90_000, 1000 + 30_000)).toBe(60_000);
	});

	it('+15 s moves the end 15000 ms later', () => {
		expect(addRest(91_000, 15)).toBe(106_000);
	});

	it('elapsed formats as mm:ss', () => {
		const start = Date.UTC(2026, 11, 16, 10, 0, 0);
		const now = start + (32 * 60 + 10) * 1000;
		expect(elapsed(start, now)).toBe(1930_000);
		expect(formatClock(elapsed(start, now))).toBe('32:10');
	});

	it('formats an hour or more as h:mm:ss and never goes negative', () => {
		expect(formatClock(3_725_000)).toBe('1:02:05');
		expect(formatClock(-5000)).toBe('00:00');
		expect(elapsed(10_000, 5_000)).toBe(0);
	});
});
