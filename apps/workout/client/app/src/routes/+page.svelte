<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { HeartPulse, MessageCircle, Play, Plus, Repeat } from '@lucide/svelte';
	import { app, isSessionOpen } from '$lib/app.svelte';
	import { errorText } from '$lib/api';
	import ChangeNotice from '$lib/components/ChangeNotice.svelte';
	import LineChart from '$lib/components/LineChart.svelte';
	import SessionCard from '$lib/components/SessionCard.svelte';
	import { restEndAlarm } from '$lib/alarm';
	import { activityLabel } from '$lib/cardio';
	import { dayMark, localToday, planLine, weekOf } from '$lib/format';
	import type { Workout } from '$lib/types';

	const ov = $derived(app.overview);
	const next = $derived(app.next);
	let choosing = $state(false);
	let erro = $state('');
	let busy = $state(false);
	let now = $state(Date.now());

	// The clocks of the session in progress tick here too; a rest that ends on Início rings and goes
	// away, as it does on the workout's screen.
	onMount(() => {
		const tick = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(tick);
	});
	let rang = 0;
	$effect(() => {
		const endsAt = app.session?.rest?.endsAt;
		if (endsAt && now >= endsAt && rang !== endsAt) {
			rang = endsAt;
			restEndAlarm();
			setTimeout(() => app.session?.rest?.endsAt === endsAt && app.setRest(null), 1500);
		}
	});

	const today = localToday();
	const week = $derived(
		weekOf(today).map((date) => ({
			date,
			codes: (ov?.week ?? []).filter((w) => w.date === date).map((w) => w.code),
			cardio: (ov?.cardio_week ?? []).filter((c) => c.date === date).map((c) => activityLabel(c.activity)),
			label: ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'][weekOf(today).indexOf(date)]
		}))
	);
	const weight = $derived((ov?.measurements ?? []).filter((m) => m.weight_kg !== null).map((m) => ({ date: m.date, value: m.weight_kg! })));
	const waist = $derived((ov?.measurements ?? []).filter((m) => m.waist_cm !== null).map((m) => ({ date: m.date, value: m.waist_cm! })));

	// The session in progress comes first: opening the app goes back to it once per visit (the flag lives
	// on `app`, so "Início" during the workout stays here).
	$effect(() => {
		if (app.session && app.takeReopen()) void goto(resolve('/sessao'));
	});

	async function start(w: Workout) {
		busy = true;
		erro = '';
		try {
			await app.start(w);
			await goto(resolve('/sessao'));
		} catch (e) {
			erro = isSessionOpen(e)
				? 'Há um treino em andamento em outro aparelho. Abra o app de novo para continuar nele.'
				: errorText(e);
			if (isSessionOpen(e)) void app.refresh();
		} finally {
			busy = false;
		}
	}
</script>

<main class="flex flex-col gap-5 px-4 pt-6 pb-20">
	<header>
		<p class="label-caps text-muted">Treino</p>
		<h1 class="text-2xl font-bold">{ov ? `Olá, ${ov.me.name.split(' ')[0]}` : 'Carregando…'}</h1>
	</header>

	{#if ov}
		<ChangeNotice changes={ov.changes} onSeen={(ids) => app.markChangesSeen(ids)} />

		{#if app.session}
			<SessionCard
				href={resolve('/sessao')}
				code={app.session.workout_code}
				title={app.session.workout_title}
				startedAt={Date.parse(app.session.started_at)}
				restEndsAt={app.session.rest?.endsAt ?? null}
				{now}
			/>
		{:else if !next}
			<section class="rounded-2xl bg-surface p-5">
				<p class="font-medium">Seu plano ainda não tem treinos. Peça ao assistente para montar.</p>
			</section>
		{:else}
			<section class="rounded-2xl bg-surface p-5" aria-label="Próximo treino">
				<p class="label-caps text-muted">Próximo treino</p>
				<h2 class="mt-1 text-xl font-bold">Treino {next.code} · {next.title}</h2>
				<ul class="mt-3 flex flex-col gap-1 text-sm text-muted">
					{#each next.items as i (i.item_key)}
						<li><span class="text-ink">{i.name}</span> · {planLine(i)}</li>
					{/each}
				</ul>
				<div class="mt-4 flex gap-2">
					<button
						class="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-white disabled:opacity-60"
						disabled={busy}
						onclick={() => start(next)}><Play size={18} /> Começar</button
					>
					{#if app.workouts.length > 1}
						<button class="flex h-12 items-center gap-2 rounded-xl border border-line px-4 font-medium" onclick={() => (choosing = !choosing)}>
							<Repeat size={18} /> Trocar
						</button>
					{/if}
				</div>
				{#if choosing}
					<ul class="mt-3 flex flex-col gap-2">
						{#each app.workouts.filter((w) => w.id !== next.id) as w (w.id)}
							<li>
								<button class="flex w-full items-center justify-between rounded-xl bg-ground px-4 py-3 text-left" disabled={busy} onclick={() => start(w)}>
									<span><b>{w.code}</b> · {w.title}</span><Play size={16} />
								</button>
							</li>
						{/each}
					</ul>
				{/if}
				{#if erro}<p class="mt-3 text-sm text-warn" role="alert">{erro}</p>{/if}
			</section>
		{/if}

		<section class="rounded-2xl bg-surface p-4" aria-label="Semana">
			<div class="mb-3 flex items-center justify-between">
				<p class="label-caps text-muted">Esta semana</p>
				<a href={resolve('/cardio')} class="-my-2 flex h-9 items-center gap-1 rounded-full bg-cardio-tint px-3 text-sm font-medium text-cardio">
					<Plus size={16} /> Cardio
				</a>
			</div>
			<ol class="grid grid-cols-7 gap-1 text-center">
				{#each week as d (d.date)}
					{@const said = [d.codes.length ? `treino ${d.codes.join(', ')}` : '', d.cardio.length ? `cardio: ${d.cardio.join(', ')}` : ''].filter(Boolean).join('; ')}
					<li class="flex flex-col items-center gap-1">
						<span class="text-xs {d.date === today ? 'font-bold text-ink' : 'text-muted'}">{d.label}</span>
						<span
							class="flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold {d.codes.length
								? 'bg-done text-white'
								: d.cardio.length
									? 'bg-cardio text-white'
									: d.date === today
										? 'border-2 border-ink'
										: 'bg-ground text-muted'}"
							aria-label="{d.date}{said ? `: ${said}` : ''}"
							>{#if d.codes.length}{dayMark(d.codes)}{:else if d.cardio.length}<HeartPulse size={18} />{:else}·{/if}</span
						>
						<span class="h-1.5 w-1.5 rounded-full {d.codes.length && d.cardio.length ? 'bg-cardio' : ''}" aria-hidden="true"></span>
					</li>
				{/each}
			</ol>
		</section>

		<LineChart points={weight} label="Peso" unit="kg" />
		<LineChart points={waist} label="Cintura" unit="cm" />
		<div class="grid grid-cols-2 gap-2">
			<a href={resolve('/medidas')} class="flex h-12 items-center justify-center rounded-xl border border-line font-medium">Lançar medidas</a>
			<a href={resolve('/musculos')} class="flex h-12 items-center justify-center rounded-xl border border-line font-medium">Grupos musculares</a>
		</div>
	{:else if app.offline}
		<p class="text-muted">Sem conexão. Abra o app com internet uma vez para guardar seu plano.</p>
	{/if}
</main>

<!-- Floating button to the assistant, above the bottom tabs; lines up with the centred column on a wide screen. -->
<a
	href={resolve('/assistente')}
	aria-label="Falar com o assistente"
	class="fixed right-[max(1rem,calc(50vw-13rem))] bottom-[calc(5rem+env(safe-area-inset-bottom))] z-10 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-lg active:scale-95"
>
	<MessageCircle size={26} />
</a>
