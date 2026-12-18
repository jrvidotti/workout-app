<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { ArrowLeft, ChevronLeft, ChevronRight, Dumbbell, List, NotepadText, Timer } from '@lucide/svelte';
	import { app } from '$lib/app.svelte';
	import NoteDialog from '$lib/components/NoteDialog.svelte';
	import SessionRest from '$lib/components/SessionRest.svelte';
	import SetLines from '$lib/components/SetLines.svelte';
	import { exerciseNav, planLine } from '$lib/format';
	import { noteFor } from '$lib/notes';
	import { editSet, uncheckSet } from '$lib/session';
	import { elapsed, formatClock } from '$lib/timer';
	import { keepAwake } from '$lib/wake';

	const pos = $derived(Number(page.params.pos));
	const items = $derived(app.session?.items ?? app.next?.items ?? []);
	const item = $derived(items[pos]);
	const nav = $derived(exerciseNav(pos, items.length));
	const s = $derived(app.session);
	const rows = $derived(s && item ? s.sets.filter((r) => r.item_key === item.item_key) : []);
	const back = $derived(resolve(s ? '/sessao' : '/'));
	const note = $derived(item ? noteFor(app.overview?.exercise_notes, item) : null);
	let editing = $state(false);

	let now = $state(Date.now());
	// The Free Exercise DB has two photos per exercise (start and end of the move): alternate them.
	let frame = $state(0);
	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 250);
		const photo = setInterval(() => (frame += 1), 1000);
		const release = app.session ? keepAwake() : () => {};
		return () => {
			clearInterval(tick);
			clearInterval(photo);
			release();
		};
	});
	const image = $derived(item?.images.length ? item.images[frame % item.images.length] : null);
	const at = (p: number) => resolve('/exercicio/[pos]', { pos: String(p) });
</script>

<header class="sticky top-0 z-10 border-b border-line bg-ground/95 px-4 pt-4 pb-3 backdrop-blur">
	<div class="flex items-center gap-2">
		<a href={back} class="-ml-2 p-2" aria-label="Voltar à lista"><ArrowLeft size={22} /></a>
		<div class="min-w-0 flex-1">
			{#if items.length}<p class="label-caps text-muted">Exercício {pos + 1} de {items.length}</p>{/if}
			<h1 class="truncate text-lg font-bold">{item?.name ?? 'Exercício'}</h1>
		</div>
		{#if item}
			<button
				class="relative -mr-1 p-2 {note ? 'text-accent' : 'text-muted'}"
				aria-label={note ? 'Ver ou mudar a anotação' : 'Anotar sobre este exercício'}
				onclick={() => (editing = true)}
			>
				<NotepadText size={22} />
				{#if note}<span class="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-accent"></span>{/if}
			</button>
		{/if}
		{#if s}
			<p class="num flex items-center gap-1 text-xl font-bold" aria-label="Tempo total">
				<Timer size={18} />{formatClock(elapsed(Date.parse(s.started_at), now))}
			</p>
		{/if}
	</div>
</header>

{#if item}
	<main class="flex flex-col gap-4 px-4 pt-3 {s?.rest ? 'pb-32' : 'pb-10'}">
		<div class="aspect-[4/3] overflow-hidden rounded-2xl bg-surface">
			{#if image}
				<img src={image} alt="Execução de {item.name}" class="h-full w-full object-contain" />
			{:else}
				<div class="flex h-full items-center justify-center text-muted"><Dumbbell size={48} /></div>
			{/if}
		</div>
		<p class="font-medium">{planLine(item)}</p>
		{#if note}
			<button class="flex items-start gap-2 rounded-xl border border-accent/40 bg-accent-tint p-3 text-left text-sm" onclick={() => (editing = true)}>
				<NotepadText size={18} class="mt-0.5 shrink-0 text-accent" />
				<span class="min-w-0"><span class="block text-xs font-semibold text-accent-dark">Sua anotação</span><span class="block whitespace-pre-line">{note.note}</span></span>
			</button>
		{/if}
		{#if s && rows.length}
			<section>
				<SetLines
					sets={rows}
					minutes={item.minutes}
					onEdit={(n, p) => app.session && app.update(editSet(app.session, item.item_key, n, p))}
					onCheck={(n) => app.mark(item.item_key, n)}
					onUncheck={(n) => app.session && app.update(uncheckSet(app.session, item.item_key, n))}
				/>
			</section>
		{/if}

		<nav class="flex gap-2" aria-label="Outros exercícios">
			{#if nav.prev !== null}
				<a href={at(nav.prev)} class="flex h-14 min-w-0 flex-1 items-center gap-1 rounded-xl border border-line px-3 text-sm">
					<ChevronLeft size={18} class="shrink-0" />
					<span class="min-w-0"><span class="block text-xs text-muted">Anterior</span><span class="block truncate">{items[nav.prev].name}</span></span>
				</a>
			{/if}
			{#if nav.next !== null}
				<a href={at(nav.next)} class="flex h-14 min-w-0 flex-1 items-center justify-end gap-1 rounded-xl bg-ink px-3 text-right text-sm text-white">
					<span class="min-w-0"><span class="block text-xs opacity-70">Próximo</span><span class="block truncate font-semibold">{items[nav.next].name}</span></span>
					<ChevronRight size={18} class="shrink-0" />
				</a>
			{:else}
				<a href={back} class="flex h-14 flex-1 items-center justify-center gap-2 rounded-xl bg-ink px-3 text-sm font-semibold text-white">
					<List size={18} />{s ? 'Voltar à lista e finalizar' : 'Voltar'}
				</a>
			{/if}
		</nav>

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

<SessionRest {now} />

{#if item}
	<NoteDialog
		open={editing}
		exercise={item.name}
		note={note?.note ?? ''}
		onsave={(text) => {
			editing = false;
			void app.saveNote(item, text);
		}}
		onclose={() => (editing = false)}
	/>
{/if}
