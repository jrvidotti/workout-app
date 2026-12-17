/** The end of a rest: a vibration and a short beep, where the browser allows. */
export function restEndAlarm(): void {
	navigator.vibrate?.([200, 100, 200]);
	try {
		const Ctx = window.AudioContext ?? (window as any).webkitAudioContext;
		const ctx = new Ctx();
		const o = ctx.createOscillator();
		const g = ctx.createGain();
		o.frequency.value = 880;
		g.gain.setValueAtTime(0.2, ctx.currentTime);
		g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);
		o.connect(g).connect(ctx.destination);
		o.start();
		o.stop(ctx.currentTime + 0.4);
		o.onended = () => ctx.close();
	} catch {
		// no sound here
	}
}
