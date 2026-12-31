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

	/* Three share the screen evenly, so none looks like the one to pick. */
	.grid:has(> :global(:nth-child(3):last-child)) {
		grid-template-columns: minmax(0, 1fr);
	}

	@media (orientation: landscape) {
		.grid:has(> :global(:nth-child(3):last-child)) {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}

	/* Of five or seven, the last takes a row of its own rather than leaving a hole beside it. */
	.grid > :global(:last-child:nth-child(odd):not(:nth-child(3))) {
		grid-column: 1 / -1;

		/* Its symbol stays the size of the others. */
		& :global(.icon) {
			max-width: 32%;
		}
	}
</style>
