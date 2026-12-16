<script lang="ts">
	// Finished sessions per week as bars, with the weekly target (from the profile) as a dashed line.
	import { shortDay } from '$lib/body';

	let { weeks, target }: { weeks: { week: string; sessions: number }[]; target: number | null } = $props();

	const W = 320;
	const H = 120;
	const PAD = { l: 4, r: 4, t: 10, b: 18 };

	const top = $derived(Math.max(1, target ?? 0, ...weeks.map((w) => w.sessions)));
	const slot = $derived((W - PAD.l - PAD.r) / Math.max(1, weeks.length));
	const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
	// Label about five weeks along the bottom, always the last one.
	const every = $derived(Math.max(1, Math.ceil(weeks.length / 5)));
	const labelled = (i: number) => (weeks.length - 1 - i) % every === 0;
</script>

<svg viewBox="0 0 {W} {H}" class="w-full" role="img" aria-label="Treinos por semana nas últimas {weeks.length} semanas">
	{#each weeks as w, i (w.week)}
		{@const x = PAD.l + i * slot}
		{@const ok = target ? w.sessions >= target : w.sessions > 0}
		{#if w.sessions > 0}
			<rect
				x={x + slot * 0.15}
				y={y(w.sessions)}
				width={slot * 0.7}
				height={H - PAD.b - y(w.sessions)}
				rx="2"
				fill={ok ? 'var(--color-done)' : 'var(--color-accent)'}
				opacity={i === weeks.length - 1 ? 0.6 : 1}
			/>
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
