<script lang="ts">
	import { onDestroy, onMount, tick } from 'svelte';
	import { call, errorText } from '$lib/api';
	import { app } from '$lib/app.svelte';
	import { POLL_MS, canSend, type ChatView } from '$lib/coach';
	import ChatScreen from '$lib/components/ChatScreen.svelte';

	let view = $state<ChatView | null>(null);
	let text = $state('');
	let erro = $state('');
	let busy = $state(false);
	let timer: ReturnType<typeof setTimeout> | null = null;
	let end = $state<HTMLElement | null>(null);

	async function show(v: ChatView) {
		const grew = (v.entries.length ?? 0) !== (view?.entries.length ?? 0) || v.status !== view?.status;
		view = v;
		schedule();
		if (grew) {
			await tick();
			end?.scrollIntoView({ block: 'end' });
		}
	}

	function schedule() {
		if (timer) clearTimeout(timer);
		timer = view?.status === 'Working' ? setTimeout(poll, POLL_MS) : null;
	}

	async function poll() {
		try {
			await show(await call<ChatView>('coach.state'));
			erro = '';
		} catch (e) {
			erro = errorText(e);
			timer = setTimeout(poll, POLL_MS * 2);
		}
	}

	async function act(method: string, args: object = {}) {
		busy = true;
		erro = '';
		try {
			await show(await call<ChatView>(method, args));
			return true;
		} catch (e) {
			erro = errorText(e);
			return false;
		} finally {
			busy = false;
		}
	}

	async function submit(e?: Event) {
		e?.preventDefault();
		if (!canSend(view, text) || busy) return;
		const sent = text.trim();
		text = '';
		if (!(await act('coach.send', { text: sent }))) text = sent;
	}

	async function answer(id: string, approve: boolean) {
		if (await act('coach.confirm', { id, approve })) void app.refresh();
	}

	async function fresh() {
		if (!view?.entries.length) return;
		if (!confirm('Começar uma nova conversa? Esta conversa sai da tela; seu plano não muda.')) return;
		await act('coach.clear');
	}

	function keydown(e: KeyboardEvent) {
		// Enter sends on a computer; on the phone the keyboard's own key makes a new line.
		if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && window.matchMedia('(pointer: fine)').matches) void submit(e);
	}

	onMount(poll);
	onDestroy(() => {
		if (timer) clearTimeout(timer);
	});
</script>

<ChatScreen
	{view}
	bind:text
	bind:end
	{busy}
	{erro}
	onsubmit={submit}
	onanswer={answer}
	onretry={() => act('coach.retry')}
	onfresh={fresh}
	onkeydown={keydown}
/>
