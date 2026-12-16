<script lang="ts">
	import { Sparkles } from '@lucide/svelte';
	import type { PlanChange } from '$lib/types';

	let { changes, onSeen }: { changes: PlanChange[]; onSeen: (ids: string[]) => void } = $props();
</script>

{#if changes.length}
	<section class="rounded-2xl border border-accent/30 bg-accent-tint p-4" aria-label="Mudanças no plano">
		<div class="mb-2 flex items-center gap-2 text-accent-dark">
			<Sparkles size={18} />
			<h2 class="font-semibold">O Claude mudou seu plano</h2>
		</div>
		<ul class="flex flex-col gap-3">
			{#each changes as c (c.id)}
				<li>
					<p class="text-sm font-medium">{c.summary}</p>
					{#if c.reason}<p class="text-sm text-muted">Motivo: {c.reason}</p>{/if}
				</li>
			{/each}
		</ul>
		<button
			class="mt-3 h-10 rounded-xl bg-accent px-5 text-sm font-semibold text-white"
			onclick={() => onSeen(changes.map((c) => c.id))}>Ok</button
		>
	</section>
{/if}
