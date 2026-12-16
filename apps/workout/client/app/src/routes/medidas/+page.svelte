<script lang="ts">
	import { onMount } from 'svelte';
	import { Trash2 } from '@lucide/svelte';
	import { Offline, call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import { dayLabel, localToday, num } from '$lib/format';
	import { queue } from '$lib/queue';
	import type { Measurement } from '$lib/types';

	let list = $state<Measurement[] | null>(null);
	let date = $state(localToday());
	let weight = $state('');
	let waist = $state('');
	let note = $state('');
	let erro = $state('');
	let aviso = $state('');
	let saving = $state(false);

	let asking = $state<string | null>(null);
	let removing = $state(false);
	let removeError = $state('');

	async function remove(date: string) {
		removing = true;
		removeError = '';
		try {
			await call('deleteMeasurement', { date });
			asking = null;
			await Promise.all([load(), app.refresh()]);
		} catch (err) {
			removeError = err instanceof Offline ? 'Sem conexão. Tente de novo quando a internet voltar.' : errorText(err);
		} finally {
			removing = false;
		}
	}

	const parse = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));

	async function load() {
		try {
			const from = localToday(new Date(Date.now() - 400 * 86_400_000));
			list = (await call<Measurement[]>('listMeasurements', { from })).reverse();
		} catch (e) {
			list = [...(app.overview?.measurements ?? [])].reverse();
			if (!(e instanceof Offline)) erro = errorText(e);
		}
	}
	onMount(load);

	async function save(e: SubmitEvent) {
		e.preventDefault();
		erro = '';
		aviso = '';
		const args = { date, weight_kg: parse(weight), waist_cm: parse(waist), note: note.trim() || null };
		if (args.weight_kg === null && args.waist_cm === null) {
			erro = 'Informe o peso, a cintura ou os dois.';
			return;
		}
		if ([args.weight_kg, args.waist_cm].some((v) => v !== null && !Number.isFinite(v))) {
			erro = 'Use só números, como 82,5.';
			return;
		}
		saving = true;
		try {
			await call('saveMeasurement', args);
			aviso = 'Medidas salvas.';
			weight = waist = note = '';
			await Promise.all([load(), app.refresh()]);
		} catch (err) {
			if (err instanceof Offline) {
				queue.enqueue({ method: 'saveMeasurement', args, key: `measure:${date}` });
				aviso = 'Sem conexão: as medidas vão ser enviadas quando a internet voltar.';
				weight = waist = note = '';
			} else erro = errorText(err);
		} finally {
			saving = false;
		}
	}
</script>

<main class="flex flex-col gap-5 px-4 pt-6">
	<h1 class="text-2xl font-bold">Medidas</h1>

	<form class="flex flex-col gap-3 rounded-2xl bg-surface p-4" onsubmit={save}>
		<label class="flex flex-col gap-1 text-sm">
			Data
			<input type="date" class="h-11 rounded-lg border border-line px-3" max={localToday()} bind:value={date} required />
		</label>
		<div class="grid grid-cols-2 gap-3">
			<label class="flex flex-col gap-1 text-sm">
				Peso (kg)
				<input class="num h-11 rounded-lg border border-line px-3" inputmode="decimal" placeholder="82,5" bind:value={weight} />
			</label>
			<label class="flex flex-col gap-1 text-sm">
				Cintura (cm)
				<input class="num h-11 rounded-lg border border-line px-3" inputmode="decimal" placeholder="94" bind:value={waist} />
			</label>
		</div>
		<label class="flex flex-col gap-1 text-sm">
			Observação (opcional)
			<input class="h-11 rounded-lg border border-line px-3" bind:value={note} />
		</label>
		<button class="h-12 rounded-xl bg-accent font-semibold text-white disabled:opacity-60" disabled={saving}>Salvar</button>
		{#if erro}<p class="text-sm text-warn" role="alert">{erro}</p>{/if}
		{#if aviso}<p class="text-sm text-done" role="status">{aviso}</p>{/if}
	</form>

	<section>
		<h2 class="label-caps mb-2 text-muted">Lançadas</h2>
		{#if !list}
			<p class="text-muted">Carregando…</p>
		{:else if !list.length}
			<p class="text-muted">Nenhuma medida ainda.</p>
		{:else}
			<ul class="flex flex-col divide-y divide-line-2 rounded-2xl bg-surface">
				{#each list as m (m.date)}
					{@const values = `${m.weight_kg !== null ? `${num(m.weight_kg)} kg` : ''}${m.weight_kg !== null && m.waist_cm !== null ? ' · ' : ''}${m.waist_cm !== null ? `${num(m.waist_cm)} cm` : ''}`}
					{#if asking === m.date}
						<li class="px-4 py-3"><div class="flex flex-col gap-3" role="alertdialog" aria-labelledby="remover-{m.date}">
							<p id="remover-{m.date}" class="text-sm font-semibold">Remover as medidas de {dayLabel(m.date)}?</p>
							<p class="num text-sm text-muted">{values}. Não dá para desfazer.</p>
							<div class="grid grid-cols-2 gap-2">
								<button class="h-11 rounded-xl border border-line font-semibold" onclick={() => { asking = null; removeError = ''; }} disabled={removing}>Cancelar</button>
								<button class="h-11 rounded-xl bg-warn font-semibold text-white disabled:opacity-60" onclick={() => remove(m.date)} disabled={removing}>{removing ? 'Removendo…' : 'Remover'}</button>
							</div>
							{#if removeError}<p class="text-sm text-warn" role="alert">{removeError}</p>{/if}
						</div></li>
					{:else}
						<li class="flex items-center gap-3 py-1 pr-1 pl-4">
							<span class="flex-1 text-sm">{dayLabel(m.date)}</span>
							<span class="num text-sm">{values}</span>
							<button
								class="flex h-11 w-11 items-center justify-center rounded-full text-muted"
								aria-label="Remover as medidas de {dayLabel(m.date)}"
								onclick={() => { asking = m.date; removeError = ''; }}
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
