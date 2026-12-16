<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { ChevronRight, HeartPulse, Plus, Trash2 } from '@lucide/svelte';
	import { Offline, call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import { cardioLine, history } from '$lib/cardio';
	import { DIFFICULTY, dayLabel, duration } from '$lib/format';
	import type { Cardio, Session } from '$lib/types';

	let sessions = $state<Session[] | null>(null);
	let cardio = $state<Cardio[]>([]);
	let erro = $state('');
	const rows = $derived(sessions ? history(sessions, cardio) : null);
	const askingCardio = $derived(cardio.find((c) => c.id === asking));

	let asking = $state<string | null>(null);
	let removing = $state(false);
	let removeError = $state('');

	onMount(() => {
		call<Session[]>('listSessions', { limit: 100 }).then((r) => (sessions = r), (e) => (erro = errorText(e)));
		// An older server has no cardio yet: the workouts still show.
		call<Cardio[]>('listCardio', { limit: 100 }).then((r) => (cardio = r), () => {});
	});

	async function remove(id: string) {
		removing = true;
		removeError = '';
		try {
			await call('deleteCardio', { id });
			asking = null;
			cardio = cardio.filter((c) => c.id !== id);
			void app.refresh();
		} catch (err) {
			removeError = err instanceof Offline ? 'Sem conexão. Tente de novo quando a internet voltar.' : errorText(err);
		} finally {
			removing = false;
		}
	}
</script>

<main class="px-4 pt-6">
	<div class="mb-4 flex items-center justify-between">
		<h1 class="text-2xl font-bold">Histórico</h1>
		<a href={resolve('/cardio')} class="flex h-9 items-center gap-1 rounded-full bg-cardio-tint px-3 text-sm font-medium text-cardio">
			<Plus size={16} /> Cardio
		</a>
	</div>
	{#if erro}
		<p class="text-sm text-warn" role="alert">{erro}</p>
	{:else if !rows}
		<p class="text-muted">Carregando…</p>
	{:else if !rows.length}
		<p class="text-muted">Nenhum treino ou cardio ainda.</p>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each rows as r (r.kind === 'session' ? r.session.id : r.cardio.id)}
				{#if r.kind === 'session'}
					{@const s = r.session}
					<li>
						<a href={resolve('/historico/[id]', { id: s.id })} class="flex items-center gap-3 rounded-2xl bg-surface p-4">
							<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-done font-bold text-white">{s.workout_code}</span>
							<span class="min-w-0 flex-1">
								<span class="block font-semibold">{s.date ? dayLabel(s.date) : ''}</span>
								<span class="block truncate text-sm text-muted">
									{s.workout_title}{s.duration_sec ? ` · ${duration(s.duration_sec)}` : ''}{s.difficulty ? ` · ${DIFFICULTY[s.difficulty - 1]}` : ''}
								</span>
							</span>
							<ChevronRight size={18} class="text-muted" />
						</a>
					</li>
				{:else}
					{@const c = r.cardio}
					<li class="flex items-center gap-3 rounded-2xl bg-surface py-2 pr-1 pl-4">
						<span class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-cardio text-white"><HeartPulse size={20} /></span>
						<span class="min-w-0 flex-1">
							<span class="block font-semibold">{dayLabel(c.date)}</span>
							<span class="block truncate text-sm text-muted">{cardioLine(c)}{c.note ? ` · ${c.note}` : ''}</span>
						</span>
						<button
							class="flex h-11 w-11 items-center justify-center rounded-full text-muted"
							aria-label="Remover o cardio de {dayLabel(c.date)}"
							onclick={() => { asking = c.id; removeError = ''; }}
						>
							<Trash2 size={18} />
						</button>
					</li>
				{/if}
			{/each}
		</ul>
	{/if}
</main>

<ConfirmDialog
	open={!!askingCardio}
	title={askingCardio ? `Remover o cardio de ${dayLabel(askingCardio.date)}?` : ''}
	text={askingCardio ? `${cardioLine(askingCardio)}. Não dá para desfazer.` : ''}
	busy={removing}
	error={removeError}
	onconfirm={() => askingCardio && remove(askingCardio.id)}
	oncancel={() => ((asking = null), (removeError = ''))}
/>
