<script lang="ts">
	import AnswerTile from '$lib/question-types/common/player/AnswerTile.svelte';
	import { symbolsFrom } from '../shared/symbolsFrom';

	/** The items of an order from first to last, as they looked while they were being sorted. */
	let {
		items,
		shown,
		mine = false
	}: {
		items: string[];
		/** The order they were given in, which has their colours. */
		shown: string[] | undefined;
		/** Whether it is the player's own order. */
		mine?: boolean;
	} = $props();

	let symbols = $derived(symbolsFrom(shown, items));
</script>

<ol role="list">
	{#each items as text, index (index)}
		<li><AnswerTile index={symbols[index]} answer={{ text }} {mine} /></li>
	{/each}
</ol>

<style>
	/* All as wide as the longest, so they read as one list. */
	ol {
		display: inline-grid;
		max-width: 100%;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		min-width: 0;
	}
</style>
