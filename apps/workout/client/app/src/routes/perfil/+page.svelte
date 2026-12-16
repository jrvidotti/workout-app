<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { onMount } from 'svelte';
	import { Copy, LogOut, Plug } from '@lucide/svelte';
	import { call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import { dayLabel } from '$lib/format';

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
</script>

<main class="flex flex-col gap-5 px-4 pt-6">
	<h1 class="text-2xl font-bold">Perfil</h1>

	<section class="rounded-2xl bg-surface p-4">
		<p class="font-semibold">{app.overview?.me.name ?? ''}</p>
		<p class="text-sm text-muted">{app.overview?.me.email ?? ''}</p>
		<button class="mt-3 flex h-10 items-center gap-2 text-sm font-medium text-warn" onclick={signOut}><LogOut size={16} /> Sair</button>
	</section>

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
				<p class="mt-2 text-xs text-muted">
					No Claude, troque o nome que ele sugere a partir do domínio por <strong>Treino</strong>, para você achar o
					conector fácil.
				</p>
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
