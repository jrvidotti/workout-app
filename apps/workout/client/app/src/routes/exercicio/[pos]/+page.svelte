<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { ArrowLeft, Dumbbell } from '@lucide/svelte';
	import { app } from '$lib/app.svelte';
	import SetRow from '$lib/components/SetRow.svelte';
	import { planLine } from '$lib/format';
	import { markSet, unmarkSet } from '$lib/session';

	const pos = $derived(Number(page.params.pos));
	const items = $derived(app.session?.items ?? app.next?.items ?? []);
	const item = $derived(items[pos]);
	const rows = $derived(app.session && item ? app.session.sets.filter((r) => r.item_key === item.item_key) : []);

	// The Free Exercise DB has two photos per exercise (start and end of the move): alternate them.
	let frame = $state(0);
	onMount(() => {
		const t = setInterval(() => (frame += 1), 1000);
		return () => clearInterval(t);
	});
	const image = $derived(item?.images.length ? item.images[frame % item.images.length] : null);
</script>

<header class="flex items-center gap-2 px-4 pt-4">
	<a href={resolve(app.session ? '/sessao' : '/')} class="-ml-2 p-2" aria-label="Voltar"><ArrowLeft size={22} /></a>
	<h1 class="text-lg font-bold">{item?.name ?? 'Exercício'}</h1>
</header>

{#if item}
	<main class="flex flex-col gap-4 px-4 pt-3 pb-10">
		<div class="aspect-[4/3] overflow-hidden rounded-2xl bg-surface">
			{#if image}
				<img src={image} alt="Execução de {item.name}" class="h-full w-full object-contain" />
			{:else}
				<div class="flex h-full items-center justify-center text-muted"><Dumbbell size={48} /></div>
			{/if}
		</div>
		<p class="font-medium">{planLine(item)}</p>
		{#if rows.length}
			<SetRow
				sets={rows}
				onMark={(n) => app.mark(item.item_key, n)}
				onEdit={(n, p) => app.session && app.update(markSet(app.session, item.item_key, n, p))}
				onUnmark={(n) => app.session && app.update(unmarkSet(app.session, item.item_key, n))}
			/>
		{/if}
		{#if item.notes}<p class="rounded-xl bg-accent-tint p-3 text-sm">{item.notes}</p>{/if}
		{#if item.tips}
			<section>
				<h2 class="label-caps mb-2 text-muted">Como fazer</h2>
				<p class="text-sm leading-relaxed whitespace-pre-line">{item.tips}</p>
			</section>
		{/if}
		{#if item.images.length}
			<p class="text-xs text-muted">Imagens: Free Exercise DB.</p>
		{/if}
	</main>
{:else}
	<p class="px-4 pt-6 text-muted">Exercício não encontrado.</p>
{/if}
