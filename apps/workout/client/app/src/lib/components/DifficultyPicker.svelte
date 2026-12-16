<script lang="ts">
	import { DIFFICULTY } from '$lib/format';

	let { value = $bindable<number | null>(null) }: { value?: number | null } = $props();
</script>

<fieldset class="flex flex-col gap-2">
	<legend class="mb-2 font-semibold">Como foi o treino?</legend>
	<div class="grid grid-cols-5 gap-2">
		{#each DIFFICULTY as label, i (i)}
			<button
				type="button"
				class="flex h-14 flex-col items-center justify-center rounded-xl border text-lg font-bold {value === i + 1
					? 'border-accent bg-accent text-white'
					: 'border-line bg-surface'}"
				aria-pressed={value === i + 1}
				aria-label="{i + 1}: {label}"
				onclick={() => (value = i + 1)}>{i + 1}</button
			>
		{/each}
	</div>
	<p class="h-5 text-center text-sm text-muted">{value ? DIFFICULTY[value - 1] : '1 é muito fácil, 5 é muito difícil'}</p>
</fieldset>
