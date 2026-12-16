<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { ArrowLeft, CheckCheck, Dumbbell, Repeat, Timer, X } from '@lucide/svelte';
	import { app } from '$lib/app.svelte';
	import { errorText } from '$lib/api';
	import DifficultyPicker from '$lib/components/DifficultyPicker.svelte';
	import RestBar from '$lib/components/RestBar.svelte';
	import SetRow from '$lib/components/SetRow.svelte';
	import { planLine } from '$lib/format';
	import { completeAll, hasProgress, markSet, unmarkSet, type SetPatch } from '$lib/session';
	import { addRest, elapsed, formatClock } from '$lib/timer';
	import type { Workout } from '$lib/types';

	let now = $state(Date.now());
	let finishing = $state(false);
	let switching = $state(false);
	let difficulty = $state<number | null>(null);
	let note = $state('');
	let erro = $state('');
	let saving = $state(false);

	const s = $derived(app.session);
	const total = $derived(s ? elapsed(Date.parse(s.started_at), now) : 0);
	const doneCount = $derived(s ? s.sets.filter((r) => r.done).length : 0);

	onMount(() => {
		if (!app.session) void goto(resolve('/'));
		const tick = setInterval(() => (now = Date.now()), 250);
		// Keep the screen on during the workout, where the browser allows it.
		let lock: any = null;
		const wake = async () => {
			try {
				if (document.visibilityState === 'visible' && 'wakeLock' in navigator) lock = await (navigator as any).wakeLock.request('screen');
			} catch {
				lock = null;
			}
		};
		void wake();
		document.addEventListener('visibilitychange', wake);
		return () => {
			clearInterval(tick);
			document.removeEventListener('visibilitychange', wake);
			void lock?.release?.();
		};
	});

	const edit = (item_key: string, set_no: number, patch: SetPatch) => s && app.update(markSet(s, item_key, set_no, patch));
	const unmark = (item_key: string, set_no: number) => s && app.update(unmarkSet(s, item_key, set_no));
	const all = () => s && app.update(completeAll(s));

	async function finish() {
		if (!difficulty) return;
		saving = true;
		erro = '';
		try {
			await app.finish(difficulty, note.trim());
			await goto(resolve('/'));
		} catch (e) {
			erro = errorText(e);
		} finally {
			saving = false;
		}
	}

	async function switchTo(w: Workout) {
		try {
			await app.switchTo(w);
			switching = false;
		} catch (e) {
			erro = errorText(e);
			await goto(resolve('/'));
		}
	}

	async function cancel() {
		if (!confirm('Cancelar este treino? O que foi marcado não fica no histórico.')) return;
		await app.abandon();
		await goto(resolve('/'));
	}
</script>

{#if s}
	<header class="sticky top-0 z-10 border-b border-line bg-ground/95 px-4 pt-4 pb-3 backdrop-blur">
		<div class="flex items-center gap-2">
			<a href={resolve('/')} class="-ml-2 p-2" aria-label="Início"><ArrowLeft size={22} /></a>
			<div class="min-w-0 flex-1">
				<p class="label-caps text-muted">Treino {s.workout_code}</p>
				<h1 class="truncate text-lg font-bold">{s.workout_title}</h1>
			</div>
			<p class="num flex items-center gap-1 text-xl font-bold" aria-label="Tempo total"><Timer size={18} />{formatClock(total)}</p>
		</div>
		<div class="mt-3 flex gap-2">
			<button class="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-ink text-sm font-semibold text-white" onclick={all}>
				<CheckCheck size={18} /> Concluir tudo
			</button>
			{#if !hasProgress(s) && app.workouts.length > 1}
				<button class="flex h-10 items-center gap-1 rounded-xl border border-line px-3 text-sm" onclick={() => (switching = !switching)}>
					<Repeat size={16} /> Trocar
				</button>
			{/if}
		</div>
		{#if switching}
			<ul class="mt-2 flex flex-col gap-1">
				{#each app.workouts.filter((w) => w.id !== s.workout) as w (w.id)}
					<li><button class="w-full rounded-xl bg-surface px-4 py-3 text-left" onclick={() => switchTo(w)}><b>{w.code}</b> · {w.title}</button></li>
				{/each}
			</ul>
		{/if}
	</header>

	<main class="flex flex-col gap-3 px-4 pt-4 {s.rest ? 'pb-32' : 'pb-10'}">
		{#each s.items as item, pos (item.item_key)}
			{@const rows = s.sets.filter((r) => r.item_key === item.item_key)}
			<article class="rounded-2xl bg-surface p-4">
				<a href={resolve('/exercicio/[pos]', { pos: String(pos) })} class="flex gap-3">
					{#if item.images[0]}
						<img src={item.images[0]} alt="" class="h-16 w-16 shrink-0 rounded-xl bg-ground object-cover" loading="lazy" />
					{:else}
						<span class="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-ground text-muted"><Dumbbell /></span>
					{/if}
					<span class="min-w-0">
						<span class="block font-semibold">{item.name}</span>
						<span class="block text-sm text-muted">{planLine(item)}</span>
						{#if item.notes}<span class="block text-xs text-muted">{item.notes}</span>{/if}
					</span>
				</a>
				<div class="mt-3">
					<SetRow
						sets={rows}
						onMark={(n) => app.mark(item.item_key, n)}
						onEdit={(n, p) => edit(item.item_key, n, p)}
						onUnmark={(n) => unmark(item.item_key, n)}
					/>
				</div>
			</article>
		{/each}

		{#if s.items.length === 0}
			<p class="text-sm text-muted">Este treino foi aberto em outro aparelho. As séries aparecem quando o plano carregar.</p>
		{/if}

		<section class="mt-2 rounded-2xl bg-surface p-4">
			{#if !finishing}
				<p class="mb-3 text-sm text-muted">{doneCount} de {s.sets.length} séries feitas</p>
				<button class="h-12 w-full rounded-xl bg-accent font-semibold text-white" onclick={() => (finishing = true)}>Finalizar treino</button>
				<button class="mt-2 flex h-10 w-full items-center justify-center gap-1 text-sm text-muted" onclick={cancel}><X size={16} /> Cancelar treino</button>
			{:else}
				<DifficultyPicker bind:value={difficulty} />
				<label class="mt-3 flex flex-col gap-1 text-sm">
					Observação (opcional)
					<textarea class="min-h-20 rounded-xl border border-line p-3" maxlength="2000" bind:value={note} placeholder="Ex.: ombro incomodou no supino"></textarea>
				</label>
				<button
					class="mt-3 h-12 w-full rounded-xl bg-accent font-semibold text-white disabled:opacity-50"
					disabled={!difficulty || saving}
					onclick={finish}>Salvar treino</button
				>
				<button class="mt-2 h-10 w-full text-sm text-muted" onclick={() => (finishing = false)}>Voltar</button>
			{/if}
			{#if erro}<p class="mt-2 text-sm text-warn" role="alert">{erro}</p>{/if}
		</section>
	</main>

	{#if s.rest}
		<RestBar
			endsAt={s.rest.endsAt}
			{now}
			onAdd={() => app.setRest({ ...s.rest!, endsAt: addRest(s.rest!.endsAt, 15) })}
			onSkip={() => app.setRest(null)}
			onEnd={() => {
				const ended = s.rest?.endsAt;
				setTimeout(() => app.session?.rest?.endsAt === ended && app.setRest(null), 1500);
			}}
		/>
	{/if}
{/if}
