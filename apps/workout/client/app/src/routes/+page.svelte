<script lang="ts">
	// Placeholder until the home screen (plan Task 7): proves the session reaches the server.
	import { onMount } from 'svelte';
	import { call, errorText } from '$lib/api';
	import type { Overview } from '$lib/types';

	let ov = $state<Overview | null>(null);
	let erro = $state('');
	onMount(() => {
		call<Overview>('overview').then((o) => (ov = o), (e) => (erro = errorText(e)));
	});
</script>

<main class="mx-auto max-w-sm px-6 py-10">
	{#if ov}<p>Olá, {ov.me.name}.</p>{:else if erro}<p role="alert">{erro}</p>{:else}<p>Carregando…</p>{/if}
</main>
