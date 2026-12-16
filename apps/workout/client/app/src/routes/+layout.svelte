<script lang="ts">
	import '../app.css';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { ChartLine, History, House, Ruler, User } from '@lucide/svelte';
	import { app } from '$lib/app.svelte';

	let { children } = $props();

	const tabs = [
		{ href: '/', label: 'Início', icon: House },
		{ href: '/historico', label: 'Histórico', icon: History },
		{ href: '/medidas', label: 'Medidas', icon: Ruler },
		{ href: '/evolucao', label: 'Evolução', icon: ChartLine },
		{ href: '/perfil', label: 'Perfil', icon: User }
	] as const;

	const path = $derived(page.url.pathname.replace(/^\/treino/, '') || '/');
	const outside = $derived(path.startsWith('/entrar'));
	const focused = $derived(path.startsWith('/sessao') || path.startsWith('/exercicio') || path.startsWith('/assistente'));
	const active = (href: string) => (href === '/' ? path === '/' : path.startsWith(href));

	onMount(() => {
		if (!outside) app.init();
	});
</script>

{#if !outside && app.dropped > 0}
	<div class="flex items-center justify-between gap-3 bg-warn-tint px-4 py-2 text-xs text-warn" role="alert">
		<span>
			{app.dropped === 1 ? '1 alteração não foi aceita pelo servidor.' : `${app.dropped} alterações não foram aceitas pelo servidor.`}
			Confira o treino no Histórico.
		</span>
		<button type="button" class="shrink-0 font-semibold underline" onclick={() => app.dismissDropped()}>Ok</button>
	</div>
{/if}

{#if !outside && app.showPending}
	<p
		class="fixed inset-x-0 top-0 z-20 bg-warn-tint px-4 pt-[calc(env(safe-area-inset-top)+0.375rem)] pb-1.5 text-center text-xs text-warn shadow-sm"
		role="status"
	>
		{app.pending === 1 ? '1 alteração para enviar' : `${app.pending} alterações para enviar`}{app.offline ? ' · sem conexão' : ''}
	</p>
{/if}

<div class="mx-auto max-w-md {outside || focused ? '' : 'pb-24'}">
	<!-- An error on a screen shows here with what went wrong, instead of a blank page. -->
	<svelte:boundary onerror={(e) => console.error('workout: screen failed', e)}>
		{@render children()}
		{#snippet failed(error, reset)}
			<main class="flex flex-col gap-3 px-4 pt-10">
				<p class="label-caps text-muted">Treino</p>
				<h1 class="text-xl font-bold">Esta tela não abriu</h1>
				<p class="text-sm text-muted">O que foi marcado continua salvo neste celular.</p>
				<p class="rounded-xl bg-ground p-3 font-mono text-xs break-words">{error instanceof Error ? `${error.name}: ${error.message}` : String(error)}</p>
				<button class="h-12 rounded-xl bg-ink font-semibold text-white" onclick={reset}>Tentar de novo</button>
				<a class="flex h-12 items-center justify-center rounded-xl border border-line" href={resolve('/')} onclick={reset}>Ir para o início</a>
			</main>
		{/snippet}
	</svelte:boundary>
</div>

{#if !outside && !focused}
	<nav class="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
		<ul class="mx-auto grid max-w-md grid-cols-5">
			{#each tabs as t (t.href)}
				<li>
					<a
						href={resolve(t.href)}
						class="flex h-16 flex-col items-center justify-center gap-1 text-xs {active(t.href) ? 'font-semibold text-accent' : 'text-muted'}"
						aria-current={active(t.href) ? 'page' : undefined}
					>
						<t.icon size={22} />
						{t.label}
					</a>
				</li>
			{/each}
		</ul>
	</nav>
{/if}
