<script lang="ts">
	// The assistant's screen as drawn: the header, the conversation and the message box. The route
	// (routes/assistente) holds the calls and the polling.
	import { resolve } from '$app/paths';
	import { Check, ChevronLeft, Database, RotateCcw, Search, SendHorizontal, X } from '@lucide/svelte';
	import { CHANGE_LABEL, MAX_TEXT, SUGGESTIONS, canSend, lines, type ChatView } from '$lib/coach';

	interface Props {
		view: ChatView | null;
		text: string;
		busy: boolean;
		erro: string;
		end?: HTMLElement | null;
		onsubmit: (e?: Event) => void;
		onanswer: (id: string, approve: boolean) => void;
		onretry: () => void;
		onfresh: () => void;
		onkeydown?: (e: KeyboardEvent) => void;
	}

	let { view, text = $bindable(), busy, erro, end = $bindable(null), onsubmit, onanswer, onretry, onfresh, onkeydown }: Props = $props();

	const working = $derived(view?.status === 'Working');
	const waiting = $derived(view?.status === 'Waiting');
</script>

<main class="flex min-h-dvh flex-col">
	<header class="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-ground/95 px-2 pt-[env(safe-area-inset-top)] backdrop-blur">
		<a href={resolve('/')} class="flex h-12 items-center gap-1 px-2 font-medium"><ChevronLeft size={22} /> Início</a>
		<h1 class="font-semibold">Assistente</h1>
		<button
			type="button"
			class="flex h-12 items-center gap-1 px-2 text-sm text-muted disabled:opacity-40"
			disabled={!view?.entries.length || working || busy}
			onclick={onfresh}><RotateCcw size={16} /> Nova</button
		>
	</header>

	<section class="flex flex-1 flex-col gap-3 px-4 pt-4 pb-40" aria-live="polite">
		{#if view && !view.enabled}
			<div class="rounded-2xl bg-surface p-5">
				<p class="font-semibold">O assistente ainda não foi ligado</p>
				<p class="mt-1 text-sm text-muted">Falta a chave da API do Claude no servidor. Depois que ela for colocada, a conversa aparece aqui.</p>
			</div>
		{:else if view && !view.entries.length}
			<div class="rounded-2xl bg-surface p-5">
				<p class="font-semibold">Peça mudanças no seu treino</p>
				<p class="mt-1 text-sm text-muted">
					O assistente vê seu plano, seus treinos, suas medidas e o banco de exercícios. Nada muda no plano sem você tocar em Confirmar.
				</p>
			</div>
			<ul class="flex flex-col gap-2">
				{#each SUGGESTIONS as s (s)}
					<li>
						<button type="button" class="w-full rounded-xl border border-line px-4 py-3 text-left text-sm" onclick={() => (text = s)}>{s}</button>
					</li>
				{/each}
			</ul>
		{/if}

		{#each view?.entries ?? [] as e, i (i)}
			{#if e.kind === 'user'}
				<p class="max-w-[85%] self-end rounded-2xl rounded-br-md bg-accent px-4 py-2 whitespace-pre-wrap text-white">{e.text}</p>
			{:else if e.kind === 'assistant'}
				<div class="max-w-[92%] self-start rounded-2xl rounded-bl-md bg-surface px-4 py-3">
					{#each lines(e.text) as l, j (j)}
						{#if !l.runs.length}
							<div class="h-2"></div>
						{:else}
							<p class={l.bullet ? 'relative pl-4 before:absolute before:left-1 before:content-["•"]' : ''}>
								{#each l.runs as r, k (k)}{#if r.bold}<strong>{r.text}</strong>{:else}{r.text}{/if}{/each}
							</p>
						{/if}
					{/each}
				</div>
			{:else if e.kind === 'tool'}
				<p class="flex items-center gap-1.5 self-start text-xs text-muted">
					{#if e.label.includes('banco')}<Search size={13} />{:else}<Database size={13} />{/if}
					{e.label}
				</p>
			{:else}
				<article class="self-stretch rounded-2xl border {e.status === 'pending' ? 'border-accent' : 'border-line'} bg-surface p-4" aria-label="Alteração no plano">
					<div class="flex items-center justify-between gap-2">
						<p class="label-caps text-muted">Alteração no plano</p>
						<span
							class="flex items-center gap-1 text-xs font-semibold {e.status === 'done'
								? 'text-done'
								: e.status === 'pending'
									? 'text-accent'
									: e.status === 'failed'
										? 'text-warn'
										: 'text-muted'}"
						>
							{#if e.status === 'done'}<Check size={14} />{:else if e.status === 'declined'}<X size={14} />{/if}
							{CHANGE_LABEL[e.status]}
						</span>
					</div>
					<h2 class="mt-1 font-bold">{e.title}</h2>
					{#if e.lines.length}
						<ul class="mt-2 flex flex-col gap-1 text-sm">
							{#each e.lines as l, j (j)}
								<li class={l.startsWith('Sai:') ? 'text-warn' : ''}>{l}</li>
							{/each}
						</ul>
					{/if}
					{#if e.reason}<p class="mt-2 text-sm text-muted">Motivo: {e.reason}</p>{/if}
					{#if e.status === 'pending' && waiting}
						<div class="mt-4 grid grid-cols-2 gap-2">
							<button
								type="button"
								class="flex h-12 items-center justify-center gap-1.5 rounded-xl border border-line font-medium disabled:opacity-60"
								disabled={busy}
								onclick={() => onanswer(e.id, false)}><X size={18} /> Recusar</button
							>
							<button
								type="button"
								class="flex h-12 items-center justify-center gap-1.5 rounded-xl bg-accent font-semibold text-white disabled:opacity-60"
								disabled={busy}
								onclick={() => onanswer(e.id, true)}><Check size={18} /> Confirmar</button
							>
						</div>
					{/if}
				</article>
			{/if}
		{/each}

		{#if working}
			<p class="flex items-center gap-1 self-start rounded-2xl bg-surface px-4 py-3 text-sm text-muted" role="status">
				Pensando<span class="animate-pulse">…</span>
			</p>
		{/if}

		{#if view?.error}
			<div class="rounded-xl bg-warn-tint p-3 text-sm text-warn" role="alert">
				<p>{view.error}</p>
				{#if view.status === 'Failed'}
					<button type="button" class="mt-2 font-semibold underline disabled:opacity-60" disabled={busy} onclick={onretry}>Tentar de novo</button>
				{/if}
			</div>
		{/if}
		{#if erro}<p class="text-sm text-warn" role="alert">{erro}</p>{/if}
		<div bind:this={end}></div>
	</section>

	{#if view?.enabled}
		<form class="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]" {onsubmit}>
			<div class="mx-auto flex max-w-md flex-col gap-1 px-3 py-2">
				{#if waiting}<p class="px-1 text-xs text-muted">Escrever agora recusa a alteração acima.</p>{/if}
				<div class="flex items-end gap-2">
					<textarea
						class="max-h-32 min-h-12 flex-1 resize-none rounded-xl border border-line bg-ground px-3 py-3 text-base"
						rows="1"
						maxlength={MAX_TEXT}
						placeholder={working ? 'Esperando a resposta…' : 'Escreva para o assistente'}
						aria-label="Mensagem para o assistente"
						bind:value={text}
						{onkeydown}
						disabled={working}
					></textarea>
					<button
						type="submit"
						class="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-accent text-white disabled:opacity-40"
						aria-label="Enviar"
						disabled={!canSend(view, text) || busy}><SendHorizontal size={20} /></button
					>
				</div>
			</div>
		</form>
	{/if}
</main>
