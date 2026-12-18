<script lang="ts">
	// The photos of one day of measurements, side by side with another day's to compare. Photos are
	// private: they come one at a time from the server, only for their owner, and stay only in memory.
	import { X } from '@lucide/svelte';
	import { Offline, call, errorText } from '$lib/api';
	import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
	import { dayLabel } from '$lib/format';
	import { photoKinds, type PhotoKind } from '$lib/photo';
	import type { Measurement } from '$lib/types';

	interface Props {
		/** Days with at least one photo, newest first. */
		days: Measurement[];
		date: string | null;
		onclose: () => void;
		onchange: () => Promise<void> | void;
		/** Loads one photo as a data URL; replaced in tests and previews. */
		load?: (date: string, kind: PhotoKind) => Promise<string>;
	}
	let { days, date, onclose, onchange, load = fetchPhoto }: Props = $props();

	async function fetchPhoto(date: string, kind: PhotoKind): Promise<string> {
		const r = await call<{ content_type: string; base64: string }>('measurementPhoto', { date, kind });
		return `data:${r.content_type};base64,${r.base64}`;
	}

	let el = $state<HTMLDialogElement>();
	let other = $state<string>('');
	let urls = $state<Record<string, string>>({});
	let failed = $state<Record<string, string>>({});
	let asking = $state<PhotoKind | null>(null);
	let removing = $state(false);
	let removeError = $state('');

	const day = $derived(days.find((d) => d.date === date) ?? null);
	const others = $derived(days.filter((d) => d.date !== date));
	const compare = $derived(others.find((d) => d.date === other) ?? null);

	$effect(() => {
		if (!el) return;
		if (date && !el.open) el.showModal();
		else if (!date && el.open) el.close();
	});

	// The day lost its last photo: nothing left to show.
	$effect(() => {
		if (date && !day && !asking) onclose();
	});

	// When a day opens, compare with the closest earlier day that has photos.
	$effect(() => {
		if (!date) return;
		other = days.find((d) => d.date < date!)?.date ?? '';
	});

	const has = (m: Measurement, kind: PhotoKind) => !!m[kind === 'front' ? 'front_photo' : 'side_photo'];

	$effect(() => {
		for (const m of [day, compare]) {
			if (!m) continue;
			for (const { kind } of photoKinds) {
				const key = `${m.date}:${kind}`;
				if (!has(m, kind) || key in urls || key in failed) continue;
				failed[key] = '';
				load(m.date, kind).then(
					(u) => ((urls[key] = u), delete failed[key]),
					(e) => (failed[key] = e instanceof Offline ? 'Sem conexão.' : errorText(e))
				);
			}
		}
	});

	async function remove(kind: PhotoKind) {
		if (!date) return;
		removing = true;
		removeError = '';
		try {
			await call('removeMeasurementPhoto', { date, kind });
			delete urls[`${date}:${kind}`];
			asking = null;
			await onchange();
		} catch (e) {
			removeError = e instanceof Offline ? 'Sem conexão. Tente de novo quando a internet voltar.' : errorText(e);
		} finally {
			removing = false;
		}
	}
</script>

{#snippet photo(m: Measurement, kind: PhotoKind, label: string)}
	{@const key = `${m.date}:${kind}`}
	<figure class="flex min-w-0 flex-1 flex-col gap-1">
		<div class="flex aspect-[3/4] items-center justify-center overflow-hidden rounded-xl bg-line-2">
			{#if !has(m, kind)}
				<span class="text-sm text-muted">Sem foto</span>
			{:else if urls[key]}
				<img src={urls[key]} alt="{label} em {dayLabel(m.date)}" class="h-full w-full object-cover" />
			{:else if failed[key]}
				<span class="px-2 text-center text-sm text-warn">{failed[key]}</span>
			{:else}
				<span class="text-sm text-muted">Carregando…</span>
			{/if}
		</div>
		<figcaption class="text-center text-xs text-muted">{dayLabel(m.date)}</figcaption>
	</figure>
{/snippet}

<dialog
	bind:this={el}
	class="m-0 h-dvh max-h-none w-full max-w-none bg-ground p-0 text-ink backdrop:bg-black/40"
	aria-label="Fotos das medidas"
	oncancel={(e) => {
		e.preventDefault();
		onclose();
	}}
>
	{#if day}
		<div class="flex h-full flex-col overflow-y-auto px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-8">
			<header class="flex items-center gap-2">
				<h2 class="flex-1 text-xl font-bold">Fotos de {dayLabel(day.date)}</h2>
				<button class="flex h-11 w-11 items-center justify-center rounded-full" aria-label="Fechar" onclick={onclose}>
					<X size={22} />
				</button>
			</header>

			{#if others.length}
				<label class="mt-3 flex flex-col gap-1 text-sm">
					Comparar com
					<select class="h-11 rounded-lg border border-line bg-surface px-3" bind:value={other}>
						<option value="">Não comparar</option>
						{#each others as d (d.date)}<option value={d.date}>{dayLabel(d.date)}</option>{/each}
					</select>
				</label>
			{/if}

			{#each photoKinds as { kind, label } (kind)}
				<section class="mt-5 flex flex-col gap-2">
					<div class="flex items-center">
						<h3 class="label-caps flex-1 text-muted">{label}</h3>
						{#if has(day, kind)}
							<button class="h-9 px-2 text-sm font-semibold text-warn" onclick={() => ((asking = kind), (removeError = ''))}
								>Remover foto</button
							>
						{/if}
					</div>
					<div class="flex gap-2">
						{#if compare}{@render photo(compare, kind, label)}{/if}
						{@render photo(day, kind, label)}
					</div>
				</section>
			{/each}
		</div>
	{/if}
</dialog>

<ConfirmDialog
	open={!!asking}
	title={asking && day ? `Remover a foto de ${asking === 'front' ? 'frente' : 'perfil'} de ${dayLabel(day.date)}?` : ''}
	text="O peso e a cintura deste dia continuam. Não dá para desfazer."
	busy={removing}
	error={removeError}
	onconfirm={() => asking && remove(asking)}
	oncancel={() => ((asking = null), (removeError = ''))}
/>
