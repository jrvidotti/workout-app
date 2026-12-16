import { describe, expect, it } from 'vitest';
import { SYNC_GRACE_MS, showPendingNotice } from './sync.ts';

describe('showPendingNotice', () => {
	const T = 1_000_000;
	it('hides a change that is being sent normally', () => {
		expect(showPendingNotice(1, T, T)).toBe(false);
		expect(showPendingNotice(1, T, T + SYNC_GRACE_MS - 1)).toBe(false);
	});
	it('shows it once the change has waited longer than the grace period (no signal, server down)', () => {
		expect(showPendingNotice(1, T, T + SYNC_GRACE_MS)).toBe(true);
		expect(showPendingNotice(3, T, T + 60_000)).toBe(true);
	});
	it('hides it when nothing is pending', () => {
		expect(showPendingNotice(0, T, T + 60_000)).toBe(false);
		expect(showPendingNotice(0, null, T)).toBe(false);
	});
	it('the grace period is a few seconds', () => {
		expect(SYNC_GRACE_MS).toBe(5000);
	});
});
