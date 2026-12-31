<script lang="ts">
	import { quartOut } from 'svelte/easing';
	import Counter from '$lib/ui/Counter.svelte';

	let {
		name,
		score,
		from = score,
		duration,
		delay
	}: {
		name: string;
		score: number;
		/** The points to count up from. */
		from?: number;
		duration: number;
		delay: number;
	} = $props();
</script>

<div class="entry">
	<div class="name" title={name}>
		<bdi data-leader={name}>{name}</bdi>
	</div>
	<div class="score">
		<!-- About the same curve as --ease-out, which the rows move by -->
		<Counter value={score} {from} {duration} {delay} easing={quartOut} />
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
		font-variant-numeric: tabular-nums;
	}
</style>
