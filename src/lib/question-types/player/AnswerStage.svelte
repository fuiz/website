<script lang="ts">
	import type { Snippet } from 'svelte';
	import TextBar from '$lib/game/TextBar.svelte';
	import ZoomableImage from '$lib/media/ZoomableImage.svelte';
	import type { Media } from '$lib/types';
	import PlayerLayout from './PlayerLayout.svelte';

	/**
	 * Where a player answers anything but a grid of buttons: the question, and
	 * the controls right under it. The question shows even in a game that keeps
	 * questions off phones, as the player has just been reading it here.
	 */
	let {
		name,
		score,
		questionText,
		media,
		onsubmit,
		children
	}: {
		name: string;
		score: number;
		questionText: string;
		media?: Media | undefined;
		onsubmit?: () => void;
		/** The controls. */
		children: Snippet;
	} = $props();
</script>

<PlayerLayout {name} {score}>
	<div class="stage" class:has-media={media}>
		<div class="question"><TextBar text={questionText} /></div>
		{#if media}
			<div class="media">
				<ZoomableImage {media} />
			</div>
		{/if}
		<form
			onsubmit={(event) => {
				event.preventDefault();
				onsubmit?.();
			}}
		>
			{@render children()}
		</form>
	</div>
</PlayerLayout>

<style>
	.stage {
		height: 100%;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
		gap: 1.2em;
		padding: 0.5em 0 1.2em;
	}

	.media {
		height: 32dvh;
	}

	/* The text is 18px here: big enough to use, and past the 16px under which iPhones
	   zoom in on a field. */
	form {
		flex: none;
		box-sizing: border-box;
		width: min(30em, 100%);
		margin-inline: auto;
		padding-inline: 1em;
		display: flex;
		flex-direction: column;
		gap: 0.7em;
		font-size: 1.2em;
	}

	/* On its side, a phone has no height for both, so they sit next to each other. */
	@media (max-height: 30rem) and (min-width: 40rem) {
		.stage {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			align-content: center;
			align-items: center;
			gap: 0.5em 1em;
			padding-block: 0.4em;
		}

		/* Still at the 16px that keeps iPhones from zooming in. */
		form {
			gap: 0.5em;
			font-size: 1.07em;
		}

		.has-media .question {
			grid-column: 1;
		}

		.has-media .media {
			grid-column: 1;
			height: 45dvh;
		}

		.has-media form {
			grid-column: 2;
			grid-row: 1 / -1;
		}
	}
</style>
