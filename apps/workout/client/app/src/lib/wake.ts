// Keeps the screen on while a workout screen is open, where the browser allows it. Returns the cleanup.
export function keepAwake(): () => void {
	let lock: any = null;
	const wake = async () => {
		try {
			if (document.visibilityState === 'visible' && 'wakeLock' in navigator) lock = await (navigator as any).wakeLock.request('screen');
		} catch {
			lock = null;
		}
	};
	void wake();
	document.addEventListener('visibilitychange', wake);
	return () => {
		document.removeEventListener('visibilitychange', wake);
		void lock?.release?.();
	};
}
