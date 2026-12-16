<script lang="ts">
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { Offline, call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import { bmiBand, bmiPoints, constancy } from '$lib/body';
	import { cardioSummary, minutesText } from '$lib/cardio';
	import LineChart from '$lib/components/LineChart.svelte';
	import WeekBars from '$lib/components/WeekBars.svelte';
	import { localToday, num } from '$lib/format';
	import { readJSON, writeJSON } from '$lib/local';
	import type { Cardio, Progress } from '$lib/types';

	// The last answer per period, so the page opens at once and without internet.
	const CACHE = 'workout.progress';
	const cached = (w: number) => readJSON<Record<string, Progress>>(CACHE, {})[String(w)] ?? null;

	const PERIODS = [
		{ weeks: 13, label: '3 meses' },
		{ weeks: 26, label: '6 meses' },
		{ weeks: 52, label: '1 ano' }
	] as const;

	let weeks = $state<number>(13);
	let data = $state<Progress | null>(cached(13));
	let erro = $state('');
	let cardio = $state<Cardio[] | null>(null);
	const cs = $derived(cardioSummary(cardio ?? []));

	async function load() {
		erro = '';
		const from = localToday(new Date(Date.now() - weeks * 7 * 86_400_000));
		call<Cardio[]>('listCardio', { from, limit: 500 }).then((r) => (cardio = r), () => {});
		try {
			data = await call<Progress>('progress', { from, weeks });
			writeJSON(CACHE, { ...readJSON<Record<string, Progress>>(CACHE, {}), [String(weeks)]: data });
		} catch (e) {
			const o = app.overview;
			if (o && !data) data = { measurements: o.measurements, weeks: [], profile: o.profile ?? (null as never) };
			erro = e instanceof Offline ? 'Sem conexão: mostrando o que está guardado no celular.' : errorText(e);
		}
	}
	onMount(load);

	function pick(w: number) {
		weeks = w;
		data = cached(w) ?? data;
		load();
	}

	const profile = $derived(data?.profile ?? app.overview?.profile ?? null);
	const list = $derived(data?.measurements ?? []);
	const weight = $derived(list.flatMap((m) => (m.weight_kg === null ? [] : [{ date: m.date, value: m.weight_kg }])));
	const waist = $derived(list.flatMap((m) => (m.waist_cm === null ? [] : [{ date: m.date, value: m.waist_cm }])));
	const bmis = $derived(bmiPoints(list, profile?.height_cm));
	const target = $derived(profile?.training_days ?? null);
	const c = $derived(constancy(data?.weeks ?? [], target));
</script>

<main class="flex flex-col gap-4 px-4 pt-6">
	<h1 class="text-2xl font-bold">Evolução</h1>

	<div class="flex gap-2" role="group" aria-label="Período">
		{#each PERIODS as p (p.weeks)}
			<button
				class="h-9 rounded-full px-4 text-sm {weeks === p.weeks ? 'bg-ink font-semibold text-white' : 'bg-surface text-muted'}"
				aria-pressed={weeks === p.weeks}
				onclick={() => pick(p.weeks)}>{p.label}</button
			>
		{/each}
	</div>
	{#if erro}<p class="text-sm text-warn" role="alert">{erro}</p>{/if}

	<section class="rounded-2xl bg-surface p-4" aria-label="Constância">
		<p class="label-caps text-muted">Constância</p>
		{#if data?.weeks.length}
			<div class="mt-2 grid grid-cols-3 gap-2 text-center">
				<div>
					<p class="num text-2xl font-bold">{c.total}</p>
					<p class="text-xs text-muted">{c.cardio ? `${c.sessions} treinos + ${c.cardio} cardio` : 'treinos'}</p>
				</div>
				<div>
					<p class="num text-2xl font-bold">{num(c.avg)}</p>
					<p class="text-xs text-muted">por semana</p>
				</div>
				<div>
					<p class="num text-2xl font-bold">{c.hit === null ? '–' : `${c.hit}/${c.weeks}`}</p>
					<p class="text-xs text-muted">{c.hit === null ? 'sem meta' : 'semanas na meta'}</p>
				</div>
			</div>
			<div class="mt-3"><WeekBars weeks={data.weeks} {target} /></div>
			<p class="text-xs text-muted">
				{target ? `A linha tracejada é a sua meta de ${target} treinos por semana; cardio conta. ` : ''}A última barra é a semana atual.
			</p>
			{#if !target}
				<a href={resolve('/perfil')} class="mt-1 block text-sm font-medium text-accent">Defina quantos dias por semana você treina</a>
			{/if}
		{:else}
			<p class="mt-2 text-sm text-muted">Sem treinos nem cardio no período.</p>
		{/if}
	</section>

	{#if cardio?.length}
		<section class="rounded-2xl bg-surface p-4" aria-label="Cardio">
			<p class="label-caps text-muted">Cardio</p>
			<div class="mt-2 grid grid-cols-3 gap-2 text-center">
				<div>
					<p class="num text-2xl font-bold">{cs.count}</p>
					<p class="text-xs text-muted">vezes</p>
				</div>
				<div>
					<p class="num text-lg leading-8 font-bold whitespace-nowrap">{minutesText(cs.minutes)}</p>
					<p class="text-xs text-muted">no total</p>
				</div>
				<div>
					<p class="truncate text-lg leading-8 font-bold">{cs.top}</p>
					<p class="text-xs text-muted">mais tempo</p>
				</div>
			</div>
		</section>
	{/if}

	<LineChart points={weight} label="Peso" unit="kg" />
	<LineChart points={waist} label="Cintura" unit="cm" />
	{#if profile?.height_cm}
		<LineChart points={bmis} label="IMC" unit="" />
		{#if bmis.length}
			<p class="-mt-2 px-1 text-xs text-muted">
				IMC {num(bmis[bmis.length - 1].value)}: {bmiBand(bmis[bmis.length - 1].value)}, pela faixa da OMS para adultos. O IMC não separa
				músculo de gordura.
			</p>
		{/if}
	{:else}
		<section class="rounded-2xl bg-surface p-4">
			<p class="label-caps text-muted">IMC</p>
			<p class="mt-2 text-sm text-muted">Informe sua altura no Perfil para ver o IMC.</p>
			<a href={resolve('/perfil')} class="mt-2 block text-sm font-medium text-accent">Abrir o Perfil</a>
		</section>
	{/if}

	<a href={resolve('/musculos')} class="flex h-12 items-center justify-center rounded-xl border border-line font-medium">Grupos musculares do plano</a>
</main>
