<script lang="ts">
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { ArrowLeft, Trash2 } from '@lucide/svelte';
	import { call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import { DIFFICULTY, dayLabel, duration, num } from '$lib/format';
	import type { Session, SessionSet } from '$lib/types';

	let s = $state<Session | null>(null);
	let erro = $state('');
	/** Asking "remove this workout?" on the screen before anything is removed. */
	let asking = $state(false);
	let removing = $state(false);
	let removeError = $state('');

	async function remove() {
		if (!s || removing) return;
		removing = true;
		removeError = '';
		try {
			await call('deleteSession', { session: s.id });
			void app.refresh();
			await goto(resolve('/historico'), { replaceState: true });
		} catch (e) {
			removeError = errorText(e);
			removing = false;
		}
	}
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
			{s.date ? dayLabel(s.date) : ''}{s.duration_sec ? ` · ${duration(s.duration_sec)}` : ''}{s.difficulty ? ` · ${s.difficulty}: ${DIFFICULTY[s.difficulty - 1]}` : ''}{s.warmup_done_at ? ' · com aquecimento' : ''}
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
		<section class="mt-2 pb-8">
			<button class="flex h-11 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-warn" onclick={() => (asking = true)}>
				<Trash2 size={18} /> Remover do histórico
			</button>
		</section>
	{:else}
		<p class="text-muted">Carregando…</p>
	{/if}
</main>

<ConfirmDialog
	open={asking}
	title="Remover este treino do histórico?"
	text="As séries anotadas somem e não dá para desfazer. O próximo treino e as últimas cargas passam a contar sem ele."
	busy={removing}
	error={removeError}
	onconfirm={remove}
	oncancel={() => ((asking = false), (removeError = ''))}
/>
