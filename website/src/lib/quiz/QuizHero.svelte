<script lang="ts">
	import type { Snippet } from 'svelte';

	/** The top of the page of somebody else's quiz: its picture, what it is and what to do with it. */
	let { cover, info, actions }: { cover: Snippet; info: Snippet; actions?: Snippet } = $props();
</script>

<div class="hero">
	<div class="image-container" data-transition="cover">{@render cover()}</div>
	<div class="info">{@render info()}</div>
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</div>

<style>
	/* Picture, details and actions; the details always keep room to read */
	.hero {
		flex: 1;
		min-width: 0;
		display: grid;
		grid-template-columns: min(15em, 30%) minmax(0, 1fr) 13em;
		grid-template-areas: 'image info actions';
		gap: 1.5em;
		align-items: start;
	}

	.image-container {
		grid-area: image;
		aspect-ratio: 1;
		display: flex;
		overflow: hidden;
		border-radius: 0.8em;
		background: var(--surface-container);
	}

	.info {
		grid-area: info;
		flex: 1;
		min-width: 0;
		padding: 0.2em 0 0;
		display: flex;
		flex-direction: column;
		gap: 0.8em;
	}

	.actions {
		grid-area: actions;
		display: flex;
		flex-direction: column;
		gap: 0.6em;
	}

	/* not enough width for three columns: the buttons go under the details */
	@media (max-width: 64em) {
		.hero {
			grid-template-columns: min(13em, 35%) minmax(0, 1fr);
			grid-template-areas:
				'image info'
				'image actions';
			row-gap: 1em;
		}

		.actions {
			flex-direction: row;
			flex-wrap: wrap;
		}

		.actions > :global(*) {
			flex: 1 1 9em;
			max-width: 14em;
		}
	}

	@media (max-width: 40em) {
		.hero {
			grid-template-columns: minmax(0, 1fr);
			grid-template-areas: 'image' 'info' 'actions';
			gap: 1em;
		}

		.image-container {
			aspect-ratio: 16 / 9;
		}

		.actions > :global(*) {
			max-width: none;
		}
	}

	@media print {
		/* Nothing on paper can be tapped */
		.actions {
			display: none;
		}
	}
</style>
