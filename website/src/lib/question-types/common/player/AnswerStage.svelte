<script lang="ts">
	import type { Snippet } from 'svelte';
	import TextBar from '$lib/game/TextBar.svelte';
	import ZoomableImage from '$lib/media/ZoomableImage.svelte';
	import type { Media } from '$lib/types';
	import { ignoreEarlyTaps } from './earlyTaps';
	import PlayerLayout from './PlayerLayout.svelte';
	import { readyToType } from './readyToType';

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
		footer,
		children
	}: {
		name: string;
		score: number;
		questionText: string;
		media?: Media | null | undefined;
		onsubmit?: () => void;
		/** The controls. */
		children: Snippet;
		/** The way to send the answer, kept in sight below controls longer than the screen. */
		footer?: Snippet;
	} = $props();
</script>

<PlayerLayout {name} {score}>
	<div class={['stage', { 'has-media': media }]}>
		<div class="about">
			<div class="question"><TextBar text={questionText} fit /></div>
			{#if media}
				<div class="media">
					<ZoomableImage {media} hug />
				</div>
			{/if}
		</div>
		<form
			{@attach readyToType}
			{@attach ignoreEarlyTaps}
			onsubmit={(event) => {
				event.preventDefault();
				onsubmit?.();
			}}
		>
			{@render children()}
			{#if footer}
				<div class="footer">
					<div class="footer-content">{@render footer()}</div>
				</div>
			{/if}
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

	.about {
		display: contents;
	}

	/* No taller than a wide picture needs. Gives up height before the controls leave the
	   screen. */
	.media {
		flex: 0 1 auto;
		max-height: 32dvh;
		min-height: 18dvh;
		/* Where the browser can tell, a wide picture isn't held open past its own height. */
		min-height: calc-size(max-content, min(size, 18dvh));
		padding-inline: 1em;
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

	.stage:has(.footer) {
		padding-bottom: 0;
		/* What the keyboard moves to comes to a stop above the footer, not under it. */
		scroll-padding-bottom: 5.5em;
	}

	.footer {
		position: sticky;
		bottom: 0;
		z-index: 1;
		/* The padding below is there to cover what scrolls by, not to set the button apart. */
		margin: -0.2em -1em 0;
	}

	/* Covers what scrolls by under it. */
	.footer-content {
		padding: 0.2em 1em 1em;
		background: var(--surface);
	}

	/* Where the browser can tell, only while something does. */
	@supports (container-type: scroll-state) {
		.footer {
			container-type: scroll-state;
		}

		.footer-content {
			background: none;
		}

		@container scroll-state(stuck: bottom) {
			.footer-content {
				background: var(--surface);
			}
		}
	}

	/* On its side, a phone has no height for both, so they sit next to each other. */
	@media (max-height: 30rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		.stage {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			--text-bar-width: 48cqw;
			--text-bar-height: 85cqh;
			gap: 0.5em 1em;
			padding-block: 0.4em;
		}

		/* Stays whole beside controls that scroll, like a long list to put in order. */
		.about {
			position: sticky;
			top: 0;
			height: 100cqh;
			display: flex;
			flex-direction: column;
			justify-content: center;
			gap: 0.5em;
		}

		/* Still at the 16px that keeps iPhones from zooming in. */
		form {
			align-self: center;
			gap: 0.5em;
			font-size: 1.07em;
		}

		.footer-content {
			padding-bottom: 0.4em;
		}

		.stage.has-media {
			--text-bar-height: 35cqh;
		}

		.media {
			max-height: 50dvh;
			min-height: 0;
			padding-inline: 0.6em;
		}
	}
</style>
