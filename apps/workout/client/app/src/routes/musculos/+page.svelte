<script lang="ts">
	import { resolve } from '$app/paths';
	import { ChevronLeft } from '@lucide/svelte';
	import { app } from '$lib/app.svelte';
	import { muscleName } from '$lib/body';
	import { num } from '$lib/format';
	import type { MuscleRow } from '$lib/types';

	const m = $derived(app.overview?.muscles ?? null);
	let open = $state<string>('total');
	const rows = $derived<MuscleRow[]>(open === 'total' ? (m?.total ?? []) : (m?.workouts.find((w) => w.code === open)?.muscles ?? []));
	const top = $derived(Math.max(1, ...rows.map((r) => r.share)));
	const title = $derived(open === 'total' ? 'Todos os treinos somados' : `Treino ${open} · ${m?.workouts.find((w) => w.code === open)?.title ?? ''}`);
</script>

<main class="flex flex-col gap-4 px-4 pt-6">
	<a href={resolve('/evolucao')} class="-ml-1 flex items-center gap-1 text-sm text-muted"><ChevronLeft size={18} /> Evolução</a>
	<h1 class="text-2xl font-bold">Grupos musculares</h1>

	{#if !m}
		<p class="text-muted">Abra o app com internet para ver os grupos musculares do plano.</p>
	{:else}
		<div class="flex flex-wrap gap-2" role="group" aria-label="Treino">
			<button
				class="h-9 rounded-full px-4 text-sm {open === 'total' ? 'bg-ink font-semibold text-white' : 'bg-surface text-muted'}"
				aria-pressed={open === 'total'}
				onclick={() => (open = 'total')}>Total</button
			>
			{#each m.workouts as w (w.code)}
				<button
					class="h-9 min-w-11 rounded-full px-4 text-sm {open === w.code ? 'bg-ink font-semibold text-white' : 'bg-surface text-muted'}"
					aria-pressed={open === w.code}
					onclick={() => (open = w.code)}>{w.code}</button
				>
			{/each}
		</div>

		<section class="rounded-2xl bg-surface p-4" aria-label={title}>
			<p class="label-caps text-muted">{title}</p>
			{#if rows.length}
				<ul class="mt-3 flex flex-col gap-2.5">
					{#each rows as r (r.muscle)}
						<li>
							<div class="flex items-baseline justify-between text-sm">
								<span>{muscleName(r.muscle)}</span>
								<span class="num font-semibold">{num(r.share)}%</span>
							</div>
							<div class="mt-1 h-2 rounded-full bg-ground">
								<div class="h-2 rounded-full bg-accent" style="width: {(r.share / top) * 100}%"></div>
							</div>
						</li>
					{/each}
				</ul>
			{:else}
				<p class="mt-2 text-sm text-muted">Nenhum exercício deste treino tem os músculos registrados ainda.</p>
			{/if}
		</section>

		<p class="px-1 text-xs text-muted">
			Cada série conta 1 para o músculo principal do exercício e meia para os músculos que ajudam. O cardio fica de fora.
		</p>

		{#if m.missing.length}
			<section class="rounded-2xl bg-warn-tint p-4 text-sm">
				<p class="font-semibold text-warn">
					{m.missing.length === 1 ? '1 exercício ainda sem músculos' : `${m.missing.length} exercícios ainda sem músculos`}
				</p>
				<p class="mt-1 text-muted">Peça ao Claude para completar os músculos do plano. Eles entram na conta assim que forem gravados.</p>
				<ul class="mt-2 list-inside list-disc text-xs text-muted">
					{#each m.missing as x (x)}<li>{x}</li>{/each}
				</ul>
			</section>
		{/if}
	{/if}
</main>
