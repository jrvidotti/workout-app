<script lang="ts">
	import { restEndAlarm } from '$lib/alarm';
	import { formatClock, restRemaining } from '$lib/timer';

	// The rest counts down to `endsAt` (ms), read from the clock on every tick, so it stays right after
	// the screen was locked. At the end: a vibration and a short beep, where the browser allows.
	let {
		endsAt,
		now,
		onAdd,
		onSkip,
		onEnd
	}: { endsAt: number; now: number; onAdd: () => void; onSkip: () => void; onEnd: () => void } = $props();

	const left = $derived(restRemaining(endsAt, now));
	let rang = 0;

	$effect(() => {
		if (left === 0 && rang !== endsAt) {
			rang = endsAt;
			restEndAlarm();
			onEnd();
		}
	});
</script>

<div class="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-ink px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] text-white">
	<div class="mx-auto flex max-w-md items-center gap-3">
		<div class="flex-1">
			<p class="label-caps text-white/70">Descanso</p>
			<p class="num text-3xl font-bold" aria-live="polite">{formatClock(left)}</p>
		</div>
		<button class="h-12 rounded-xl bg-white/15 px-4 font-semibold" onclick={onAdd}>+15 s</button>
		<button class="h-12 rounded-xl bg-white px-4 font-semibold text-ink" onclick={onSkip}>Pular</button>
	</div>
</div>
