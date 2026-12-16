<script lang="ts">
	// Workouts and cardio per week as stacked bars (cardio on top), with the weekly target from the profile as a dashed line.
	import { shortDay, type Week } from '$lib/body';

	let { weeks, target }: { weeks: Week[]; target: number | null } = $props();

	const W = 320;
	const H = 120;
	const PAD = { l: 4, r: 4, t: 10, b: 18 };

	const all = (w: Week) => w.sessions + (w.cardio ?? 0);
	const top = $derived(Math.max(1, target ?? 0, ...weeks.map(all)));
	const slot = $derived((W - PAD.l - PAD.r) / Math.max(1, weeks.length));
	const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
	// Label about five weeks along the bottom, always the last one.
	const every = $derived(Math.max(1, Math.ceil(weeks.length / 5)));
	const labelled = (i: number) => (weeks.length - 1 - i) % every === 0;
	const hasCardio = $derived(weeks.some((w) => (w.cardio ?? 0) > 0));
</script>

<svg viewBox="0 0 {W} {H}" class="w-full" role="img" aria-label="Treinos e cardio por semana nas últimas {weeks.length} semanas">
	{#each weeks as w, i (w.week)}
		{@const x = PAD.l + i * slot}
		{@const ok = target ? all(w) >= target : all(w) > 0}
		{@const fade = i === weeks.length - 1 ? 0.6 : 1}
		{#if all(w) > 0}
			{#if w.sessions > 0}
				<rect x={x + slot * 0.15} y={y(w.sessions)} width={slot * 0.7} height={H - PAD.b - y(w.sessions)} rx="2" fill={ok ? 'var(--color-done)' : 'var(--color-accent)'} opacity={fade} />
			{/if}
			{#if (w.cardio ?? 0) > 0}
				<rect x={x + slot * 0.15} y={y(all(w))} width={slot * 0.7} height={y(w.sessions) - y(all(w)) - (w.sessions > 0 ? 1 : 0)} rx="2" fill="var(--color-cardio)" opacity={fade} />
			{/if}
		{:else}
			<rect x={x + slot * 0.15} y={H - PAD.b - 2} width={slot * 0.7} height="2" fill="var(--color-line)" />
		{/if}
		{#if labelled(i)}
			<text x={x + slot / 2} y={H - 4} text-anchor="middle" font-size="9" fill="var(--color-muted)">{shortDay(w.week)}</text>
		{/if}
	{/each}
	{#if target}
		<line x1={PAD.l} x2={W - PAD.r} y1={y(target)} y2={y(target)} stroke="var(--color-ink)" stroke-width="1" stroke-dasharray="4 3" opacity="0.5" />
	{/if}
</svg>
{#if hasCardio}
	<p class="flex items-center gap-4 text-xs text-muted">
		<span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-sm bg-done"></span>Musculação</span>
		<span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-sm bg-cardio"></span>Cardio</span>
	</p>
{/if}
