<script lang="ts">
	// A centred modal confirmation for removals: unlike a card at the end of the list, it shows up where the
	// person is looking, above the tab bar, whatever the scroll.
	interface Props {
		open: boolean;
		title: string;
		text?: string;
		confirmLabel?: string;
		busy?: boolean;
		error?: string;
		onconfirm: () => void;
		oncancel: () => void;
	}
	let { open, title, text = '', confirmLabel = 'Remover', busy = false, error = '', onconfirm, oncancel }: Props = $props();
	const uid = $props.id();
	let el = $state<HTMLDialogElement>();

	$effect(() => {
		if (!el) return;
		if (open && !el.open) el.showModal();
		else if (!open && el.open) el.close();
	});

	function cancel() {
		if (!busy) oncancel();
	}
</script>

<dialog
	bind:this={el}
	class="m-auto w-[min(22rem,calc(100%-2rem))] rounded-2xl bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
	role="alertdialog"
	aria-labelledby="{uid}-titulo"
	aria-describedby={text ? `${uid}-texto` : undefined}
	oncancel={(e) => {
		e.preventDefault();
		cancel();
	}}
	onclick={(e) => {
		if (e.target === el) cancel();
	}}
>
	<div class="flex flex-col gap-2 p-5">
		<h2 id="{uid}-titulo" class="text-lg font-semibold">{title}</h2>
		{#if text}<p id="{uid}-texto" class="text-sm text-muted">{text}</p>{/if}
		{#if error}<p class="text-sm text-warn" role="alert">{error}</p>{/if}
		<div class="mt-2 grid grid-cols-2 gap-2">
			<button class="h-11 rounded-xl border border-line font-semibold" onclick={cancel} disabled={busy}>Cancelar</button>
			<button class="h-11 rounded-xl bg-warn font-semibold text-white disabled:opacity-60" onclick={onconfirm} disabled={busy}
				>{busy ? 'Removendo…' : confirmLabel}</button
			>
		</div>
	</div>
</dialog>
