<script lang="ts">
	import { Check, Minus, Plus } from '@lucide/svelte';
	import { num } from '$lib/format';
	import { plannedReps, type SetPatch } from '$lib/session';
	import type { SessionSet } from '$lib/types';

	// One line per set of an exercise: repetitions with − and +, the load used (optional) and a check.
	// Values can be changed before or after the check; the check marks the set done.
	let {
		sets,
		minutes = null,
		onEdit,
		onCheck,
		onUncheck
	}: {
		sets: SessionSet[];
		/** The planned minutes of a timed exercise, shown until changed. */
		minutes?: number | null;
		onEdit: (set_no: number, patch: SetPatch) => void;
		onCheck: (set_no: number) => void;
		onUncheck: (set_no: number) => void;
	} = $props();

	const timed = $derived(sets[0]?.kind === 'time');
	const reps = (r: SessionSet) => r.reps_done ?? plannedReps(r.planned_reps) ?? 0;
	const mins = (r: SessionSet) => r.minutes_done ?? minutes ?? 0;

	function step(r: SessionSet, by: number) {
		if (r.kind === 'time') onEdit(r.set_no, { minutes_done: Math.max(0, mins(r) + by) });
		else onEdit(r.set_no, { reps_done: Math.max(0, reps(r) + by) });
	}

	function load(r: SessionSet, e: Event) {
		const raw = (e.currentTarget as HTMLInputElement).value.replace(',', '.').trim();
		const n = raw === '' ? null : Number(raw);
		onEdit(r.set_no, { load_kg_done: n !== null && Number.isFinite(n) && n >= 0 ? n : null });
	}
</script>

<div class="flex flex-col gap-2">
	<div class="flex items-center gap-2 px-1 text-xs text-muted">
		<span class="w-7"></span>
		<span class="w-[8.5rem] text-center">{timed ? 'Minutos' : 'Repetições'}</span>
		{#if !timed}<span class="flex-1 text-center">Carga (kg)</span>{:else}<span class="flex-1"></span>{/if}
		<span class="w-11"></span>
	</div>
	{#each sets as r (r.set_no)}
		<div class="flex items-center gap-2 rounded-xl px-1 py-1 {r.done ? 'bg-done/10' : 'bg-surface'}">
			<span class="num w-7 text-center text-sm font-semibold text-muted">{r.kind === 'time' ? '' : r.set_no}</span>
			<div class="flex w-[8.5rem] items-center justify-between rounded-lg border border-line bg-surface">
				<button class="flex h-11 w-11 items-center justify-center" aria-label="Menos" onclick={() => step(r, -1)}><Minus size={18} /></button>
				<span class="num text-lg font-bold" aria-label="{r.kind === 'time' ? 'Minutos' : 'Repetições'} da série {r.set_no}"
					>{r.kind === 'time' ? mins(r) : reps(r)}</span
				>
				<button class="flex h-11 w-11 items-center justify-center" aria-label="Mais" onclick={() => step(r, 1)}><Plus size={18} /></button>
			</div>
			{#if r.kind !== 'time'}
				<input
					class="num h-11 w-0 min-w-0 flex-1 rounded-lg border border-line bg-surface px-2 text-center text-base"
					inputmode="decimal"
					aria-label="Carga da série {r.set_no} em kg"
					placeholder={r.planned_load_kg === null ? 'kg' : num(r.planned_load_kg)}
					value={num(r.load_kg_done)}
					onchange={(e) => load(r, e)}
				/>
			{:else}
				<span class="flex-1"></span>
			{/if}
			<button
				class="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 {r.done ? 'border-done bg-done text-white' : 'border-line text-muted'}"
				aria-pressed={r.done}
				aria-label="Série {r.set_no} {r.done ? 'feita. Desmarcar' : 'feita'}"
				onclick={() => (r.done ? onUncheck(r.set_no) : onCheck(r.set_no))}><Check size={20} /></button
			>
		</div>
	{/each}
</div>
