<script lang="ts">
	import Counter from '$lib/ui/Counter.svelte';

	let {
		name,
		score,
		duration,
		delay
	}: {
		name: string;
		score: number;
		duration: number;
		delay: number;
	} = $props();
</script>

<div class="entry">
	<div class="name" title={name}>
		<bdi>{name}</bdi>
	</div>
	<div class="score">
		<Counter value={score} {duration} {delay} />
	</div>
</div>

<style>
	.entry {
		background: var(--surface-container);
		height: 100%;
		padding: 0 0.8em;
		font-weight: bold;
		overflow: hidden;
		border-radius: 0.6em;
		box-sizing: border-box;
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: 0.4em;
		min-width: 0;
		max-width: 100%;
	}

	.name {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
		flex: 1;
	}

	.score {
		flex-basis: max-content;
	}
</style>
