// When to tell the person that changes are waiting to be sent. Every tap on a set queues a save that
// normally reaches the server in well under a second; showing a notice for that only flashes on screen.
// So the notice waits a few seconds and appears only if the change is still there (no signal, server down).

export const SYNC_GRACE_MS = 5000;

/** `since` is when the queue last went from empty to not empty. */
export function showPendingNotice(pending: number, since: number | null, now: number): boolean {
	return pending > 0 && since !== null && now - since >= SYNC_GRACE_MS;
}
