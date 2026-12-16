<script lang="ts">
	import { Check } from '@lucide/svelte';
	import { kg, num } from '$lib/format';
	import type { SetPatch } from '$lib/session';
	import type { SessionSet } from '$lib/types';

	// One exercise's sets as chips: tapping a pending chip marks it as planned; tapping a done one opens
	// it to record what was really done (reps, load or minutes) or to unmark it.
	let {
		sets,
		onMark,
		onEdit,
		onUnmark
	}: {
		sets: SessionSet[];
		onMark: (set_no: number) => void;
		onEdit: (set_no: number, patch: SetPatch) => void;
		onUnmark: (set_no: number) => void;
	} = $props();

	let open = $state<number | null>(null);
	const current = $derived(sets.find((r) => r.set_no === open));

	function tap(r: SessionSet) {
		if (!r.done) {
			onMark(r.set_no);
			open = null;
		} else open = open === r.set_no ? null : r.set_no;
	}

	function read(e: Event): number | null {
		const raw = (e.currentTarget as HTMLInputElement).value.replace(',', '.').trim();
		if (raw === '') return null;
		const n = Number(raw);
		return Number.isFinite(n) && n >= 0 ? n : null;
	}
</script>

<div class="flex flex-wrap gap-2">
	{#each sets as r (r.set_no)}
		<button
			class="flex h-11 min-w-11 items-center justify-center gap-1 rounded-full border px-3 text-sm font-semibold {r.done
				? 'border-done bg-done text-white'
				: 'border-line bg-surface'} {open === r.set_no ? 'ring-2 ring-accent ring-offset-2' : ''}"
			aria-pressed={r.done}
			aria-label="Série {r.set_no}{r.done ? ', feita' : ''}"
			onclick={() => tap(r)}
		>
			{#if r.done}<Check size={16} />{/if}{r.kind === 'time' ? 'Feito' : r.set_no}
		</button>
	{/each}
</div>

{#if current && current.done}
	<div class="mt-3 flex flex-wrap items-end gap-3 rounded-xl bg-ground p-3">
		{#if current.kind === 'time'}
			<label class="flex flex-col text-xs text-muted">
				Minutos
				<input
					class="num mt-1 h-11 w-20 rounded-lg border border-line bg-surface px-2 text-base text-ink"
					inputmode="numeric"
					value={num(current.minutes_done)}
					onchange={(e) => onEdit(current.set_no, { minutes_done: read(e) })}
				/>
			</label>
		{:else}
			<label class="flex flex-col text-xs text-muted">
				Repetições
				<input
					class="num mt-1 h-11 w-20 rounded-lg border border-line bg-surface px-2 text-base text-ink"
					inputmode="numeric"
					placeholder={current.planned_reps ?? ''}
					value={num(current.reps_done)}
					onchange={(e) => onEdit(current.set_no, { reps_done: read(e) })}
				/>
			</label>
			<label class="flex flex-col text-xs text-muted">
				Carga (kg)
				<input
					class="num mt-1 h-11 w-24 rounded-lg border border-line bg-surface px-2 text-base text-ink"
					inputmode="decimal"
					placeholder={current.planned_load_kg === null ? 'corporal' : num(current.planned_load_kg)}
					value={num(current.load_kg_done)}
					onchange={(e) => onEdit(current.set_no, { load_kg_done: read(e) })}
				/>
			</label>
		{/if}
		<button
			class="h-11 rounded-lg px-3 text-sm font-medium text-warn"
			onclick={() => {
				onUnmark(current.set_no);
				open = null;
			}}>Desmarcar</button
		>
		<p class="w-full text-xs text-muted">
			Série {current.set_no}{current.kind !== 'time' ? `: planejado ${current.planned_reps ?? '?'} × ${kg(current.planned_load_kg)}` : ''}
		</p>
	</div>
{/if}
