<script lang="ts">
	// A plain SVG line of one measure over time; no chart library.
	let {
		points,
		label,
		unit
	}: { points: { date: string; value: number }[]; label: string; unit: string } = $props();

	const W = 320;
	const H = 110;
	const PAD = { l: 8, r: 8, t: 14, b: 14 };

	const sorted = $derived([...points].sort((a, b) => a.date.localeCompare(b.date)));
	const last = $derived(sorted.at(-1));
	const first = $derived(sorted[0]);
	const fmt = (v: number) => `${String(Math.round(v * 10) / 10).replace('.', ',')} ${unit}`;

	const path = $derived.by(() => {
		if (sorted.length < 2) return '';
		const t = sorted.map((p) => Date.parse(p.date));
		const v = sorted.map((p) => p.value);
		const t0 = Math.min(...t);
		const t1 = Math.max(...t);
		let v0 = Math.min(...v);
		let v1 = Math.max(...v);
		if (v1 - v0 < 1) {
			v0 -= 0.5;
			v1 += 0.5;
		}
		const x = (ti: number) => PAD.l + ((ti - t0) / (t1 - t0 || 1)) * (W - PAD.l - PAD.r);
		const y = (vi: number) => PAD.t + (1 - (vi - v0) / (v1 - v0)) * (H - PAD.t - PAD.b);
		return sorted.map((p, i) => `${i ? 'L' : 'M'}${x(t[i]).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ');
	});
	const delta = $derived(last && first && sorted.length > 1 ? last.value - first.value : null);
</script>

<figure class="rounded-2xl bg-surface p-4">
	<figcaption class="flex items-baseline justify-between">
		<span class="label-caps text-muted">{label}</span>
		{#if last}
			<span class="num text-lg font-bold">{fmt(last.value)}</span>
		{/if}
	</figcaption>
	{#if sorted.length >= 2}
		<svg viewBox="0 0 {W} {H}" class="mt-2 w-full" role="img" aria-label="{label}: de {fmt(first.value)} a {fmt(last!.value)}">
			<path d={path} fill="none" stroke="var(--color-accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />
		</svg>
		{#if delta !== null}
			<p class="text-xs text-muted">
				{delta === 0 ? 'Igual' : `${delta > 0 ? '+' : '−'}${fmt(Math.abs(delta))}`} desde {first.date.split('-').reverse().slice(0, 2).join('/')}
			</p>
		{/if}
	{:else}
		<p class="mt-2 text-sm text-muted">{sorted.length ? 'Lance mais medidas para ver a linha.' : 'Sem medidas ainda.'}</p>
	{/if}
</figure>
