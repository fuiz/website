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
		<div class="question"><TextBar text={questionText} fit /></div>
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
		/* Safe, so what doesn't fit even with the question shrunk is scrolled to. */
		justify-content: safe center;
		overflow-y: auto;
		gap: 1.2em;
		padding: 0.5em 0 1.2em;
		/* A long question shrinks to a share of this, so the controls stay in sight. */
		container-type: size;
	}

	.stage.has-media {
		--text-bar-height: 25cqh;
	}

	/* Gives up height before the controls leave the screen. */
	.media {
		flex: 0 1 32dvh;
		min-height: 18dvh;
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
			align-content: safe center;
			align-items: center;
			--text-bar-width: 48cqw;
			--text-bar-height: 85cqh;
			gap: 0.5em 1em;
			padding-block: 0.4em;
		}

		/* Stays whole beside controls that scroll, like a long list to put in order. */
		.stage:not(.has-media) .question {
			position: sticky;
			inset-block: 0;
		}

		/* Still at the 16px that keeps iPhones from zooming in. */
		form {
			gap: 0.5em;
			font-size: 1.07em;
		}

		.stage.has-media {
			--text-bar-height: 35cqh;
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
