<script lang="ts">
	import { onMount } from 'svelte';
	import { Minus, Plus, Trash2 } from '@lucide/svelte';
	import { Offline, call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import { ACTIVITIES, EFFORT, cardioLine } from '$lib/cardio';
	import { dayLabel, localToday } from '$lib/format';
	import { queue } from '$lib/queue';
	import { uuid } from '$lib/session';
	import type { Activity, Cardio } from '$lib/types';

	let list = $state<Cardio[] | null>(null);
	let activity = $state<Activity | null>(null);
	let date = $state(localToday());
	let minutes = $state(30);
	let effort = $state<number | null>(null);
	let note = $state('');
	// One id per entry, so a retry from a weak connection never saves it twice.
	let clientId = uuid();
	let erro = $state('');
	let aviso = $state('');
	let saving = $state(false);

	let asking = $state<string | null>(null);
	let removing = $state(false);
	let removeError = $state('');

	async function load() {
		try {
			const from = localToday(new Date(Date.now() - 90 * 86_400_000));
			list = await call<Cardio[]>('listCardio', { from, limit: 100 });
		} catch (e) {
			list = [...(app.overview?.cardio_week ?? [])].reverse();
			if (!(e instanceof Offline)) erro = errorText(e);
		}
	}
	onMount(load);

	const step = (d: number) => (minutes = Math.min(600, Math.max(5, Math.round((minutes + d) / 5) * 5)));

	function reset() {
		activity = null;
		effort = null;
		note = '';
		minutes = 30;
		clientId = uuid();
	}

	async function save(e: SubmitEvent) {
		e.preventDefault();
		erro = '';
		aviso = '';
		if (!activity) {
			erro = 'Escolha a atividade.';
			return;
		}
		if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) {
			erro = 'Os minutos precisam ficar entre 1 e 600.';
			return;
		}
		const args = { date, activity, minutes, effort, note: note.trim() || null, client_id: clientId };
		saving = true;
		try {
			await call('saveCardio', args);
			aviso = `${cardioLine(args)} salvo.`;
			reset();
			await Promise.all([load(), app.refresh()]);
		} catch (err) {
			if (err instanceof Offline) {
				queue.enqueue({ method: 'saveCardio', args, key: `cardio:${args.client_id}` });
				aviso = 'Sem conexão: o cardio vai ser enviado quando a internet voltar.';
				reset();
			} else erro = errorText(err);
		} finally {
			saving = false;
		}
	}

	async function remove(id: string) {
		removing = true;
		removeError = '';
		try {
			await call('deleteCardio', { id });
			asking = null;
			await Promise.all([load(), app.refresh()]);
		} catch (err) {
			removeError = err instanceof Offline ? 'Sem conexão. Tente de novo quando a internet voltar.' : errorText(err);
		} finally {
			removing = false;
		}
	}
</script>

<main class="flex flex-col gap-5 px-4 pt-6">
	<h1 class="text-2xl font-bold">Cardio</h1>

	<form class="flex flex-col gap-4 rounded-2xl bg-surface p-4" onsubmit={save}>
		<fieldset>
			<legend class="mb-2 text-sm">Atividade</legend>
			<div class="flex flex-wrap gap-2">
				{#each ACTIVITIES as a (a.code)}
					<button
						type="button"
						class="h-11 rounded-full border px-4 text-sm font-medium {activity === a.code ? 'border-cardio bg-cardio text-white' : 'border-line'}"
						aria-pressed={activity === a.code}
						onclick={() => (activity = a.code)}>{a.label}</button
					>
				{/each}
			</div>
		</fieldset>

		<div class="grid grid-cols-2 gap-3">
			<label class="flex flex-col gap-1 text-sm">
				Data
				<input type="date" class="h-11 rounded-lg border border-line px-3" max={localToday()} bind:value={date} required />
			</label>
			<div class="flex flex-col gap-1 text-sm">
				<label for="minutos">Minutos</label>
				<div class="flex h-11 items-center rounded-lg border border-line">
					<button type="button" class="flex h-full w-10 items-center justify-center text-muted" aria-label="Menos 5 minutos" onclick={() => step(-5)}><Minus size={18} /></button>
					<input id="minutos" class="num h-full w-full min-w-0 text-center font-semibold" inputmode="numeric" type="number" min="1" max="600" bind:value={minutes} />
					<button type="button" class="flex h-full w-10 items-center justify-center text-muted" aria-label="Mais 5 minutos" onclick={() => step(5)}><Plus size={18} /></button>
				</div>
			</div>
		</div>

		<fieldset>
			<legend class="mb-2 text-sm">Esforço (opcional)</legend>
			<div class="grid grid-cols-5 gap-2">
				{#each EFFORT as label, i (i)}
					<button
						type="button"
						class="h-11 rounded-xl border font-bold {effort === i + 1 ? 'border-cardio bg-cardio text-white' : 'border-line'}"
						aria-pressed={effort === i + 1}
						aria-label="{i + 1}: {label}"
						onclick={() => (effort = effort === i + 1 ? null : i + 1)}>{i + 1}</button
					>
				{/each}
			</div>
			<p class="mt-1 h-5 text-center text-xs text-muted">{effort ? EFFORT[effort - 1] : '1 é muito leve, 5 é muito forte'}</p>
		</fieldset>

		<label class="flex flex-col gap-1 text-sm">
			Observação (opcional)
			<input class="h-11 rounded-lg border border-line px-3" maxlength="500" bind:value={note} />
		</label>
		<button class="h-12 rounded-xl bg-accent font-semibold text-white disabled:opacity-60" disabled={saving}>Salvar</button>
		{#if erro}<p class="text-sm text-warn" role="alert">{erro}</p>{/if}
		{#if aviso}<p class="text-sm text-done" role="status">{aviso}</p>{/if}
	</form>

	<section>
		<h2 class="label-caps mb-2 text-muted">Últimos 90 dias</h2>
		{#if !list}
			<p class="text-muted">Carregando…</p>
		{:else if !list.length}
			<p class="text-muted">Nenhum cardio ainda.</p>
		{:else}
			<ul class="flex flex-col divide-y divide-line-2 rounded-2xl bg-surface">
				{#each list as c (c.id)}
					{#if asking === c.id}
						<li class="px-4 py-3"><div class="flex flex-col gap-3" role="alertdialog" aria-labelledby="remover-{c.id}">
							<p id="remover-{c.id}" class="text-sm font-semibold">Remover o cardio de {dayLabel(c.date)}?</p>
							<p class="text-sm text-muted">{cardioLine(c)}. Não dá para desfazer.</p>
							<div class="grid grid-cols-2 gap-2">
								<button class="h-11 rounded-xl border border-line font-semibold" onclick={() => { asking = null; removeError = ''; }} disabled={removing}>Cancelar</button>
								<button class="h-11 rounded-xl bg-warn font-semibold text-white disabled:opacity-60" onclick={() => remove(c.id)} disabled={removing}>{removing ? 'Removendo…' : 'Remover'}</button>
							</div>
							{#if removeError}<p class="text-sm text-warn" role="alert">{removeError}</p>{/if}
						</div></li>
					{:else}
						<li class="flex items-center gap-3 py-1 pr-1 pl-4">
							<span class="min-w-0 flex-1 py-2">
								<span class="block text-sm font-medium">{cardioLine(c)}</span>
								<span class="block truncate text-xs text-muted">{dayLabel(c.date)}{c.note ? ` · ${c.note}` : ''}</span>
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
	</section>
</main>
