<script lang="ts">
	import { ChevronRight, Hourglass, Timer } from '@lucide/svelte';
	import { elapsed, formatClock, restRemaining } from '$lib/timer';

	// The session in progress on Início: tapping it goes back to the workout, and it shows the same
	// clocks as the workout's screen, read from timestamps, so they stay right after the phone slept.
	let {
		href,
		code,
		title,
		startedAt,
		restEndsAt,
		now
	}: { href: string; code: string; title: string; startedAt: number; restEndsAt: number | null; now: number } = $props();

	const rest = $derived(restEndsAt === null ? 0 : restRemaining(restEndsAt, now));
</script>

<a {href} class="flex items-center gap-3 rounded-2xl bg-ink p-4 text-white">
	<span class="min-w-0 flex-1">
		<span class="label-caps text-white/70">Em andamento</span>
		<span class="block text-lg font-semibold">Treino {code} · {title}</span>
		<span class="mt-3 grid grid-cols-2 gap-2">
			<span class="rounded-xl bg-white/10 px-3 py-2" aria-label="Tempo total">
				<span class="label-caps flex items-center gap-1 text-white/70"><Timer size={14} /> Total</span>
				<span class="num block text-2xl font-bold">{formatClock(elapsed(startedAt, now))}</span>
			</span>
			{#if rest > 0}
				<span class="rounded-xl bg-accent px-3 py-2" aria-label="Descanso">
					<span class="label-caps flex items-center gap-1 text-white/80"><Hourglass size={14} /> Descanso</span>
					<span class="num block text-2xl font-bold" aria-live="polite">{formatClock(rest)}</span>
				</span>
			{/if}
		</span>
	</span>
	<ChevronRight />
</a>
