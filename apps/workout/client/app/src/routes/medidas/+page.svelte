<script lang="ts">
	import { onMount } from 'svelte';
	import { Camera, Images, Trash2, X } from '@lucide/svelte';
	import { Offline, call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import MeasurePhotos from '$lib/components/MeasurePhotos.svelte';
	import { base64Of, photoKinds, shrinkPhoto, type PhotoKind } from '$lib/photo';
	import { dayLabel, localToday, num } from '$lib/format';
	import { queue } from '$lib/queue';
	import type { Measurement } from '$lib/types';

	let list = $state<Measurement[] | null>(null);
	const askingM = $derived(list?.find((m) => m.date === asking));
	let date = $state(localToday());
	let weight = $state('');
	let waist = $state('');
	let note = $state('');
	let erro = $state('');
	let aviso = $state('');
	let saving = $state(false);
	// Photos picked for the day being saved, already shrunk: they go only online, after the numbers.
	let picked = $state<Partial<Record<PhotoKind, string>>>({});
	let preparing = $state(false);
	let viewing = $state<string | null>(null);
	const photoDays = $derived((list ?? []).filter((m) => m.front_photo || m.side_photo));
	const dayExists = $derived(!!list?.some((m) => m.date === date));

	async function pick(kind: PhotoKind, e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const file = input.files?.[0];
		input.value = '';
		if (!file) return;
		erro = '';
		preparing = true;
		try {
			picked[kind] = await shrinkPhoto(file);
		} catch {
			erro = 'Não consegui abrir essa foto. Tente outra.';
		} finally {
			preparing = false;
		}
	}

	async function sendPhotos(day: string) {
		for (const { kind } of photoKinds) {
			const url = picked[kind];
			if (!url) continue;
			await call('saveMeasurementPhoto', { date: day, kind, content_type: 'image/jpeg', content_base64: base64Of(url) });
			delete picked[kind];
		}
	}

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
		const hasPhotos = !!(picked.front || picked.side);
		// Photos alone can join a day that already has its weight or waist.
		const photosOnly = args.weight_kg === null && args.waist_cm === null && hasPhotos && dayExists;
		if (args.weight_kg === null && args.waist_cm === null && !photosOnly) {
			erro = hasPhotos ? 'Informe o peso ou a cintura deste dia para salvar as fotos.' : 'Informe o peso, a cintura ou os dois.';
			return;
		}
		if ([args.weight_kg, args.waist_cm].some((v) => v !== null && !Number.isFinite(v))) {
			erro = 'Use só números, como 82,5.';
			return;
		}
		saving = true;
		let numbersSaved = photosOnly;
		try {
			if (!photosOnly) {
				await call('saveMeasurement', args);
				numbersSaved = true;
				weight = waist = note = '';
			}
			await sendPhotos(date);
			aviso = photosOnly ? 'Fotos salvas.' : hasPhotos ? 'Medidas e fotos salvas.' : 'Medidas salvas.';
			await Promise.all([load(), app.refresh()]);
		} catch (err) {
			if (err instanceof Offline && !numbersSaved) {
				queue.enqueue({ method: 'saveMeasurement', args, key: `measure:${date}` });
				aviso = hasPhotos
					? 'Sem conexão: as medidas vão quando a internet voltar. As fotos ficam aqui; toque em Salvar de novo com internet.'
					: 'Sem conexão: as medidas vão ser enviadas quando a internet voltar.';
				weight = waist = note = '';
			} else if (err instanceof Offline) {
				aviso = 'Medidas salvas. As fotos ficam aqui; toque em Salvar de novo quando a internet voltar.';
			} else {
				erro = numbersSaved && !photosOnly ? `Medidas salvas, mas as fotos não: ${errorText(err)}` : errorText(err);
			}
			if (numbersSaved) await Promise.all([load(), app.refresh()]).catch(() => {});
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
		<div class="flex flex-col gap-1 text-sm">
			Fotos (opcional)
			<div class="grid grid-cols-2 gap-3">
				{#each photoKinds as { kind, label } (kind)}
					<div class="relative">
						<label
							class="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1 overflow-hidden rounded-xl border border-dashed border-line text-muted"
						>
							{#if picked[kind]}
								<img src={picked[kind]} alt="Foto de {label.toLowerCase()} escolhida" class="h-full w-full object-cover" />
							{:else}
								<Camera size={24} />
								<span>{label}</span>
							{/if}
							<input type="file" accept="image/*" class="sr-only" onchange={(e) => pick(kind, e)} aria-label="Foto de {label.toLowerCase()}" />
						</label>
						{#if picked[kind]}
							<button
								type="button"
								class="absolute top-1 right-1 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white"
								aria-label="Tirar a foto de {label.toLowerCase()}"
								onclick={() => delete picked[kind]}
							>
								<X size={18} />
							</button>
						{/if}
					</div>
				{/each}
			</div>
			<p class="text-xs text-muted">Só você vê as fotos. Elas saem junto se você remover as medidas do dia.</p>
		</div>
		<button class="h-12 rounded-xl bg-accent font-semibold text-white disabled:opacity-60" disabled={saving || preparing}
			>{saving ? 'Salvando…' : preparing ? 'Preparando a foto…' : 'Salvar'}</button
		>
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
					<li class="flex items-center gap-3 py-1 pr-1 pl-4">
						<span class="flex-1 text-sm">{dayLabel(m.date)}</span>
						<span class="num text-sm">{values}</span>
						{#if m.front_photo || m.side_photo}
							<button
								class="flex h-11 w-11 items-center justify-center rounded-full text-accent"
								aria-label="Ver as fotos de {dayLabel(m.date)}"
								onclick={() => (viewing = m.date)}
							>
								<Images size={18} />
							</button>
						{/if}
						<button
							class="flex h-11 w-11 items-center justify-center rounded-full text-muted"
							aria-label="Remover as medidas de {dayLabel(m.date)}"
							onclick={() => { asking = m.date; removeError = ''; }}
						>
							<Trash2 size={18} />
						</button>
					</li>
				{/each}
			</ul>
		{/if}
	</section>
</main>

<ConfirmDialog
	open={!!askingM}
	title={askingM ? `Remover as medidas de ${dayLabel(askingM.date)}?` : ''}
	text={askingM ? `${[askingM.weight_kg !== null ? `${num(askingM.weight_kg)} kg` : '', askingM.waist_cm !== null ? `${num(askingM.waist_cm)} cm` : ''].filter(Boolean).join(' · ')}.${askingM.front_photo || askingM.side_photo ? ' As fotos deste dia também saem.' : ''} Não dá para desfazer.` : ''}
	busy={removing}
	error={removeError}
	onconfirm={() => askingM && remove(askingM.date)}
	oncancel={() => ((asking = null), (removeError = ''))}
/>

<MeasurePhotos days={photoDays} date={viewing} onclose={() => (viewing = null)} onchange={() => Promise.all([load(), app.refresh()]).then(() => {})} />
