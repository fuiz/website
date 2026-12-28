<script lang="ts">
	import EmptyAnswerButton from './EmptyAnswerButton.svelte';

	let {
		indices,
		onanswer
	}: {
		indices: number[];
		onanswer?: (index: number) => void;
	} = $props();
</script>

<div class="grid">
	{#each indices as index (index)}
		<EmptyAnswerButton
			{index}
			onclick={() => {
				if (onanswer) onanswer(index);
			}}
		/>
	{/each}
</div>

<style>
	.grid {
		display: grid;
		height: 100%;
		/* Fills the screen but never adds to its height. */
		contain: size;
		box-sizing: border-box;
		/* The icons are as wide as they are tall, so on a phone's tall tiles a plain 1fr
		   grows to fit them and pushes the second column off the screen. */
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: 1fr;
		gap: 0.8em;
		padding: 0.8em;
	}
</style>
