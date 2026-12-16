<script lang="ts">
	import { app } from '$lib/app.svelte';
	import { addRest } from '$lib/timer';
	import RestBar from './RestBar.svelte';

	// The rest bar of the session in progress, the same on the list and on an exercise's page. Its props
	// read plain numbers, never through `rest`, so a rest that just ended can't break the screen.
	let { now }: { now: number } = $props();
	const endsAt = $derived(app.session?.rest?.endsAt ?? null);

	function add() {
		const rest = app.session?.rest;
		if (rest) app.setRest({ ...rest, endsAt: addRest(rest.endsAt, 15) });
	}
	function end() {
		const ended = app.session?.rest?.endsAt;
		setTimeout(() => app.session?.rest?.endsAt === ended && app.setRest(null), 1500);
	}
</script>

{#if endsAt !== null}
	<RestBar {endsAt} {now} onAdd={add} onSkip={() => app.setRest(null)} onEnd={end} />
{/if}
