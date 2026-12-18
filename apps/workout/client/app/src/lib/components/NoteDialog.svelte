<script lang="ts">
	// The note on one exercise, in a centred dialog: typed during the workout, kept on the exercise (in
	// every workout that has it) and read by the assistant when it changes the plan.
	import { NOTE_MAX } from '$lib/notes';

	interface Props {
		open: boolean;
		exercise: string;
		note: string;
		onsave: (text: string) => void;
		onclose: () => void;
	}
	let { open, exercise, note, onsave, onclose }: Props = $props();
	const uid = $props.id();
	let el = $state<HTMLDialogElement>();
	let text = $state('');

	$effect(() => {
		if (!el) return;
		if (open && !el.open) {
			text = note;
			el.showModal();
		} else if (!open && el.open) el.close();
	});

	const changed = $derived(text.trim() !== note.trim());
</script>

<dialog
	bind:this={el}
	class="m-auto w-[min(24rem,calc(100%-2rem))] rounded-2xl bg-surface p-0 text-ink shadow-xl backdrop:bg-black/40"
	aria-labelledby="{uid}-titulo"
	oncancel={(e) => {
		e.preventDefault();
		onclose();
	}}
	onclick={(e) => {
		if (e.target === el) onclose();
	}}
>
	<form
		class="flex flex-col gap-3 p-5"
		onsubmit={(e) => {
			e.preventDefault();
			onsave(text);
		}}
	>
		<div>
			<h2 id="{uid}-titulo" class="text-lg font-semibold">Anotação</h2>
			<p class="truncate text-sm text-muted">{exercise}</p>
		</div>
		<textarea
			class="min-h-32 rounded-xl border border-line p-3 text-base"
			maxlength={NOTE_MAX}
			bind:value={text}
			aria-label="Anotação sobre {exercise}"
			placeholder="Ex.: banco na altura 4; joelho incomodou na última série; subir 2 kg na próxima"
		></textarea>
		<p class="text-xs text-muted">Fica guardada neste exercício, em qualquer treino, e o assistente lê ao ajustar o seu treino.</p>
		<div class="grid grid-cols-2 gap-2">
			<button type="button" class="h-11 rounded-xl border border-line font-semibold" onclick={onclose}>Cancelar</button>
			<button class="h-11 rounded-xl bg-accent font-semibold text-white disabled:opacity-50" disabled={!changed}>Salvar</button>
		</div>
		{#if note}
			<button type="button" class="text-sm font-medium text-warn" onclick={() => onsave('')}>Apagar anotação</button>
		{/if}
	</form>
</dialog>
