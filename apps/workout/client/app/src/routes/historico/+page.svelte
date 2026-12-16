<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { ChevronRight } from '@lucide/svelte';
	import { call, errorText } from '$lib/api';
	import { DIFFICULTY, dayLabel, duration } from '$lib/format';
	import type { Session } from '$lib/types';

	let sessions = $state<Session[] | null>(null);
	let erro = $state('');
	onMount(() => {
		call<Session[]>('listSessions', { limit: 100 }).then((r) => (sessions = r), (e) => (erro = errorText(e)));
	});
</script>

<main class="px-4 pt-6">
	<h1 class="mb-4 text-2xl font-bold">Histórico</h1>
	{#if erro}
		<p class="text-sm text-warn" role="alert">{erro}</p>
	{:else if !sessions}
		<p class="text-muted">Carregando…</p>
	{:else if !sessions.length}
		<p class="text-muted">Nenhum treino finalizado ainda.</p>
	{:else}
		<ul class="flex flex-col gap-2">
			{#each sessions as s (s.id)}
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
			{/each}
		</ul>
	{/if}
</main>
