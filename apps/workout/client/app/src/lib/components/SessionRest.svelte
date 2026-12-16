<script lang="ts">
	import { app } from '$lib/app.svelte';
	import { addRest } from '$lib/timer';
	import RestBar from './RestBar.svelte';

	// The rest bar of the session in progress, the same on the list and on an exercise's page.
	let { now }: { now: number } = $props();
	const rest = $derived(app.session?.rest ?? null);
</script>

{#if rest}
	<RestBar
		endsAt={rest.endsAt}
		{now}
		onAdd={() => app.setRest({ ...rest, endsAt: addRest(rest.endsAt, 15) })}
		onSkip={() => app.setRest(null)}
		onEnd={() => {
			const ended = rest.endsAt;
			setTimeout(() => app.session?.rest?.endsAt === ended && app.setRest(null), 1500);
		}}
	/>
{/if}
