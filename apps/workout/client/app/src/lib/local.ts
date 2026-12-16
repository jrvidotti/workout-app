// localStorage that never throws (private mode, quota, no window in tests).

export function readJSON<T>(key: string, fallback: T): T {
	try {
		const raw = globalThis.localStorage?.getItem(key);
		return raw ? (JSON.parse(raw) as T) : fallback;
	} catch {
		return fallback;
	}
}

export function writeJSON(key: string, value: unknown): void {
	try {
		if (value === null || value === undefined) globalThis.localStorage?.removeItem(key);
		else globalThis.localStorage?.setItem(key, JSON.stringify(value));
	} catch {
		// Quota or private mode: the in-memory copy still works for this visit.
	}
}
