<script lang="ts">
	import TimeLeft from '$lib/game/TimeLeft.svelte';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import HostLayout from '$lib/question-types/common/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/common/host/types';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';

	// An info slide asks nothing, so it drops the question header and answer grid
	// entirely and gives the whole screen to the content.
	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		title,
		body,
		media,
		timeLeft,
		timeStarted,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		title: string;
		body: string | null | undefined;
		media: Media | null | undefined;
		timeLeft: number | null;
		timeStarted: number | null;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();
</script>

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} scrolls>
	<div
		class={['slide', {
			'with-media': media !== undefined,
			'with-body': Boolean(body),
			long: (body?.length ?? 0) > 400,
			'long-title': title.length > 90
		}]}
		data-appear="2"
		{@attach shrinkToFit(undefined, 0.7)}
	>
		{#if timeLeft !== null && timeStarted !== null}
			<div class="timer"><TimeLeft {timeLeft} {timeStarted} /></div>
		{:else if onnext}
			<!-- Nothing moves this slide on but the host. -->
			<div class="next" data-next>
				<FancyButton onclick={onnext}>
					<span class="next-padding">{m.next()}</span>
				</FancyButton>
			</div>
		{/if}
		<div class="text">
			<h1 dir="auto" data-spoken><Formatted text={title} /></h1>
			{#if body}
				<p dir="auto" data-spoken><Formatted text={body} /></p>
			{/if}
		</div>
		{#if media}
			<div class="media">
				<MediaContainer {media} fit="contain" showFallback={false} />
			</div>
		{/if}
	</div>
</HostLayout>

<style>
	.slide {
		position: relative;
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: safe center;
		gap: 1em;
		padding: 1.5em clamp(1em, 6vw, 5em);
		box-sizing: border-box;
		text-align: center;
	}

	/* A long text can fill the slide, up to the button or timer in the corner. */
	.with-body:not(.with-media),
	.long-title:not(.with-media) {
		padding-top: 4em;
	}

	/* With an image the text starts at the top, level with that corner. */
	.with-media .text {
		max-width: calc(100% - 7em);
	}

	.timer {
		position: absolute;
		top: 0.5em;
		inset-inline-start: calc(0.4em / 1.4);
		font-size: 1.4em;
	}

	.next {
		position: absolute;
		/* Where the other slides have it */
		top: calc(0.4em / 1.2);
		inset-inline-end: calc(0.6em / 1.2);
		font-size: 1.2em;
		font-family: var(--alternative-font);
	}

	.next-padding {
		display: block;
		padding: 0.2em 0.4em;
	}

	.text {
		max-width: 100%;
	}

	h1 {
		font-family: var(--alternative-font);
		font-size: calc(clamp(1.8em, 5vw, 3.2em) * var(--fit, 1));
		/* Room for the marks over and under Arabic and Thai letters. */
		line-height: 1.25;
		margin: 0 0 0.3em;
		text-wrap: balance;
		/* A single long word at this size would otherwise run off the slide. */
		overflow-wrap: anywhere;
	}

	.long-title h1 {
		font-size: calc(clamp(1.3em, 3vw, 1.9em) * var(--fit, 1));
	}

	p {
		margin: 0 auto;
		max-width: 40ch;
		font-size: calc(clamp(1em, 2.6vw, 1.7em) * var(--fit, 1));
		text-wrap: pretty;
		line-height: 1.5;
		opacity: 0.85;
		white-space: pre-wrap;
	}

	/* A page of text takes the width there is, so it can stay larger. */
	.long p {
		max-width: 80ch;
		line-height: 1.35;
	}

	.media {
		position: relative;
		flex: 1;
		min-height: 0;
		width: 100%;
	}

	/* With an image the text takes the top slot and the picture fills the rest. */
	.slide.with-media {
		justify-content: flex-start;
	}

	/* A phone has no width to spare beside the button, so the text starts below it. */
	@media (max-width: 600px) {
		.slide.with-media {
			padding-top: 4em;
		}

		.with-media .text {
			max-width: 100%;
		}

		.timer {
			top: calc(0.2em / 1.1);
			inset-inline-start: calc(0.4em / 1.1);
			font-size: 1.1em;
		}

		.next {
			top: 0.2em;
			inset-inline-end: 0.4em;
			font-size: 1em;
		}
	}
</style>
