<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { ArrowLeft } from '@lucide/svelte';
	import { call, errorText } from '$lib/api';
	import { DIFFICULTY, dayLabel, duration, num } from '$lib/format';
	import type { Session, SessionSet } from '$lib/types';

	let s = $state<Session | null>(null);
	let erro = $state('');
	$effect(() => {
		const id = page.params.id;
		call<Session>('getSession', { session: id }).then((r) => (s = r), (e) => (erro = errorText(e)));
	});

	const groups = $derived.by(() => {
		const out: { name: string; rows: SessionSet[] }[] = [];
		for (const r of s?.sets ?? []) {
			const g = out.find((x) => x.name === (r.name ?? r.item_key));
			if (g) g.rows.push(r);
			else out.push({ name: r.name ?? r.item_key, rows: [r] });
		}
		return out;
	});

	function setText(r: SessionSet): string {
		if (!r.done) return '—';
		if (r.kind === 'time') return `${r.minutes_done ?? '?'} min`;
		const load = r.load_kg_done === null ? '' : ` × ${num(r.load_kg_done)} kg`;
		return `${r.reps_done ?? '?'}${load}`;
	}
</script>

<header class="flex items-center gap-2 px-4 pt-4">
	<a href={resolve('/historico')} class="-ml-2 p-2" aria-label="Voltar"><ArrowLeft size={22} /></a>
	<h1 class="text-lg font-bold">{s ? `Treino ${s.workout_code} · ${s.workout_title}` : 'Treino'}</h1>
</header>

<main class="flex flex-col gap-3 px-4 pt-3">
	{#if erro}
		<p class="text-sm text-warn" role="alert">{erro}</p>
	{:else if s}
		<p class="text-sm text-muted">
			{s.date ? dayLabel(s.date) : ''}{s.duration_sec ? ` · ${duration(s.duration_sec)}` : ''}{s.difficulty ? ` · ${s.difficulty}: ${DIFFICULTY[s.difficulty - 1]}` : ''}
		</p>
		{#if s.note}<p class="rounded-xl bg-surface p-3 text-sm">{s.note}</p>{/if}
		<ul class="flex flex-col gap-2">
			{#each groups as g (g.name)}
				<li class="rounded-2xl bg-surface p-4">
					<p class="font-semibold">{g.name}</p>
					<p class="num mt-1 text-sm text-muted">{g.rows.map(setText).join(' · ')}</p>
				</li>
			{/each}
		</ul>
	{:else}
		<p class="text-muted">Carregando…</p>
	{/if}
</main>
