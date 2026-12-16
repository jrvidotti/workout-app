<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { googleStartUrl, request } from '$lib/api';
	import { enterApp } from '$lib/app.svelte';

	// Only Google signs in, and only the addresses in DDCORE_APP_TRAINEE_EMAILS have an account (no
	// self sign-up). A failed sign-in comes back here with ?sso_error=<code> (`ddcore docs auth`).
	const ssoError: Record<string, string> = {
		state: 'O login expirou ou terminou em outro navegador. Toque em "Entrar com Google" de novo, por aqui.',
		provider: 'O login com o Google foi cancelado ou não foi concluído. Tente de novo.',
		server: 'Algo deu errado do nosso lado. Tente de novo em instantes.',
		unverified_email: 'O Google não confirmou este e-mail.',
		no_account: 'Este e-mail não tem acesso a este app.',
		disabled: 'Esta conta foi desativada.',
		domain: 'Este e-mail não pode entrar aqui.',
		throttled: 'Muitas tentativas. Espere um pouco e tente de novo.'
	};

	let erro = $state('');

	onMount(() => {
		const code = page.url.searchParams.get('sso_error');
		if (code) {
			erro = ssoError[code] ?? 'Não foi possível entrar com o Google.';
			return;
		}
		// Back from Google, or a tab reopened with a live session: go straight in.
		request('overview').then(
			() => enterApp(() => goto(resolve('/'))),
			() => {}
		);
	});
</script>

<main class="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-8 px-6 py-10">
	<div class="flex flex-col gap-2">
		<span class="label-caps text-muted">Treino</span>
		<h1 class="text-[40px] leading-none font-bold">Entrar</h1>
		<p class="text-sm leading-relaxed text-muted">Entre com sua conta Google.</p>
	</div>

	<a
		href={googleStartUrl}
		class="flex h-[54px] items-center justify-center rounded-[14px] bg-accent font-bold text-white"
	>
		Entrar com Google
	</a>

	{#if erro}<p class="text-sm text-warn" role="alert">{erro}</p>{/if}
</main>
