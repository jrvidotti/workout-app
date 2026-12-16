<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { Copy, LogOut, Plug } from '@lucide/svelte';
	import { Offline, call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import { FITNESS, ROUTINE, SEX, bmiBand } from '$lib/body';
	import { dayLabel, localToday, num } from '$lib/format';
	import { queue } from '$lib/queue';
	import type { Profile } from '$lib/types';

	interface TokenRow {
		id: string;
		label: string;
		created: string;
		last_used_at: string | null;
		revoked: boolean;
	}

	let tokens = $state<TokenRow[] | null>(null);
	let fresh = $state<{ label: string; url: string } | null>(null);
	let copied = $state(false);
	let label = $state('Claude');
	let erro = $state('');

	async function load() {
		try {
			tokens = await call<TokenRow[]>('tokens.list');
		} catch (e) {
			erro = errorText(e);
		}
	}
	onMount(load);

	async function create() {
		erro = '';
		copied = false;
		try {
			const r = await call<{ label: string; url: string }>('tokens.create', { label: label.trim() || 'Claude' });
			fresh = { label: r.label, url: r.url };
			await load();
		} catch (e) {
			erro = errorText(e);
		}
	}

	async function copy() {
		if (!fresh) return;
		try {
			await navigator.clipboard.writeText(fresh.url);
			copied = true;
		} catch {
			erro = 'Não deu para copiar. Selecione o endereço e copie à mão.';
		}
	}

	async function revoke(t: TokenRow) {
		if (!confirm(`Desconectar "${t.label}"? O Claude perde o acesso na hora.`)) return;
		try {
			await call('tokens.revoke', { id: t.id });
			await load();
		} catch (e) {
			erro = errorText(e);
		}
	}

	async function signOut() {
		await app.signOut();
		await goto(resolve('/entrar'));
	}

	const day = (s: string | null) => (s ? dayLabel(s.slice(0, 10)) : 'nunca');

	// About you: read by Claude when it builds or changes the plan, and the height for the BMI.
	const p0 = app.overview?.profile;
	let birth = $state(p0?.birth_date ?? '');
	let sex = $state<string>(p0?.sex ?? '');
	let height = $state(num(p0?.height_cm));
	let fitness = $state<string>(p0?.fitness_level ?? '');
	let routine = $state<string>(p0?.daily_routine ?? '');
	let days = $state<number | null>(p0?.training_days ?? null);
	let notes = $state(p0?.notes ?? '');
	let saved = $state<Profile | null>(p0 ?? null);
	let perfilErro = $state('');
	let perfilAviso = $state('');
	let saving = $state(false);

	async function saveProfile(e: SubmitEvent) {
		e.preventDefault();
		perfilErro = perfilAviso = '';
		const h = height.trim() === '' ? null : Number(height.replace(',', '.'));
		if (h !== null && (!Number.isFinite(h) || h < 100 || h > 250)) {
			perfilErro = 'Informe a altura em centímetros, como 178.';
			return;
		}
		const args = {
			birth_date: birth || null,
			sex: sex || null,
			height_cm: h,
			fitness_level: fitness || null,
			daily_routine: routine || null,
			training_days: days,
			notes: notes.trim() || null
		};
		saving = true;
		try {
			saved = await call<Profile>('saveProfile', args);
			perfilAviso = 'Perfil salvo.';
			await app.refresh();
		} catch (err) {
			if (err instanceof Offline) {
				queue.enqueue({ method: 'saveProfile', args, key: 'profile' });
				perfilAviso = 'Sem conexão: o perfil vai ser enviado quando a internet voltar.';
			} else perfilErro = errorText(err);
		} finally {
			saving = false;
		}
	}
</script>

<main class="flex flex-col gap-5 px-4 pt-6">
	<h1 class="text-2xl font-bold">Perfil</h1>

	<section class="rounded-2xl bg-surface p-4">
		<p class="font-semibold">{app.overview?.me.name ?? ''}</p>
		<p class="text-sm text-muted">{app.overview?.me.email ?? ''}</p>
		<button class="mt-3 flex h-10 items-center gap-2 text-sm font-medium text-warn" onclick={signOut}><LogOut size={16} /> Sair</button>
	</section>

	<form class="flex flex-col gap-3 rounded-2xl bg-surface p-4" onsubmit={saveProfile} aria-label="Sobre você">
		<h2 class="font-semibold">Sobre você</h2>
		<p class="text-sm text-muted">O Claude usa estes dados quando monta ou ajusta seus treinos. A altura serve para o IMC.</p>
		<div class="grid grid-cols-2 gap-3">
			<label class="flex flex-col gap-1 text-sm">
				Nascimento
				<input type="date" class="h-11 rounded-lg border border-line px-3" max={localToday()} bind:value={birth} />
			</label>
			<label class="flex flex-col gap-1 text-sm">
				Sexo
				<select class="h-11 rounded-lg border border-line bg-surface px-3" bind:value={sex}>
					<option value="">Não informar</option>
					{#each Object.entries(SEX) as [v, l] (v)}<option value={v}>{l}</option>{/each}
				</select>
			</label>
			<label class="flex flex-col gap-1 text-sm">
				Altura (cm)
				<input class="num h-11 rounded-lg border border-line px-3" inputmode="decimal" placeholder="178" bind:value={height} />
			</label>
			<div class="flex flex-col gap-1 text-sm">
				<span>Idade e IMC</span>
				<p class="flex h-11 items-center text-muted">
					{saved?.age != null ? `${saved.age} anos` : '–'}{saved?.bmi != null ? ` · IMC ${num(saved.bmi)}` : ''}
				</p>
			</div>
		</div>
		{#if saved?.bmi != null}
			<p class="-mt-1 text-xs text-muted">IMC {num(saved.bmi)} ({bmiBand(saved.bmi)}), com o peso de {dayLabel(saved.bmi_date ?? '')}.</p>
		{/if}
		<label class="flex flex-col gap-1 text-sm">
			Condicionamento atual
			<select class="h-11 rounded-lg border border-line bg-surface px-3" bind:value={fitness}>
				<option value="">Não informar</option>
				{#each Object.entries(FITNESS) as [v, l] (v)}<option value={v}>{l}</option>{/each}
			</select>
		</label>
		<label class="flex flex-col gap-1 text-sm">
			Rotina do dia a dia
			<select class="h-11 rounded-lg border border-line bg-surface px-3" bind:value={routine}>
				<option value="">Não informar</option>
				{#each Object.entries(ROUTINE) as [v, l] (v)}<option value={v}>{l}</option>{/each}
			</select>
		</label>
		<div class="flex flex-col gap-1 text-sm">
			<span>Dias de treino por semana</span>
			<div class="grid grid-cols-7 gap-1" role="group" aria-label="Dias de treino por semana">
				{#each [1, 2, 3, 4, 5, 6, 7] as d (d)}
					<button
						type="button"
						class="num h-11 rounded-lg text-sm {days === d ? 'bg-ink font-semibold text-white' : 'border border-line'}"
						aria-pressed={days === d}
						onclick={() => (days = days === d ? null : d)}>{d}</button
					>
				{/each}
			</div>
		</div>
		<label class="flex flex-col gap-1 text-sm">
			Observações
			<textarea
				class="min-h-20 rounded-lg border border-line px-3 py-2"
				maxlength="1000"
				placeholder="Lesões, limitações, objetivo"
				bind:value={notes}
			></textarea>
		</label>
		<button class="h-12 rounded-xl bg-accent font-semibold text-white disabled:opacity-50" disabled={saving}>Salvar perfil</button>
		{#if perfilErro}<p class="text-sm text-warn" role="alert">{perfilErro}</p>{/if}
		{#if perfilAviso}<p class="text-sm text-done" role="status">{perfilAviso}</p>{/if}
	</form>

	<section class="flex flex-col gap-3 rounded-2xl bg-surface p-4">
		<div class="flex items-center gap-2"><Plug size={18} /><h2 class="font-semibold">Conectar ao Claude</h2></div>
		<p class="text-sm text-muted">
			Gere um endereço e adicione-o no Claude como conector personalizado. Com ele, o Claude lê seus treinos e medidas e
			ajusta o plano. Quem tiver o endereço tem esse mesmo acesso, então guarde-o só no Claude.
		</p>
		{#if fresh}
			<div class="rounded-xl bg-accent-tint p-3">
				<p class="text-sm font-medium">Endereço de "{fresh.label}" (aparece só agora):</p>
				<p class="mt-1 text-xs break-all select-all">{fresh.url}</p>
				<button class="mt-2 flex h-10 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-semibold text-white" onclick={copy}>
					<Copy size={16} />{copied ? 'Copiado' : 'Copiar'}
				</button>
			</div>
		{:else}
			<div class="flex gap-2">
				<input class="h-11 flex-1 rounded-lg border border-line px-3" aria-label="Nome do acesso" bind:value={label} maxlength="60" />
				<button class="h-11 rounded-lg bg-accent px-4 font-semibold text-white" onclick={create}>Gerar</button>
			</div>
		{/if}
		{#if tokens?.length}
			<ul class="flex flex-col divide-y divide-line-2">
				{#each tokens as t (t.id)}
					<li class="flex items-center justify-between py-2">
						<span class="text-sm">
							<span class="block font-medium {t.revoked ? 'text-muted line-through' : ''}">{t.label}</span>
							<span class="block text-xs text-muted">criado {day(t.created)} · usado {day(t.last_used_at)}</span>
						</span>
						{#if !t.revoked}
							<button class="h-9 rounded-lg px-3 text-sm text-warn" onclick={() => revoke(t)}>Desconectar</button>
						{/if}
					</li>
				{/each}
			</ul>
		{/if}
		{#if erro}<p class="text-sm text-warn" role="alert">{erro}</p>{/if}
	</section>
</main>
