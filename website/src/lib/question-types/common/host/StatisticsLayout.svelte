<script lang="ts">
	import { throughButton } from '$lib/animation/throughButton';
	import TextBar from '$lib/game/TextBar.svelte';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { Media } from '$lib/types';
	import StatedIconButton from '$lib/ui/StatedIconButton.svelte';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';
	import BarChart from '~icons/ui/bars';
	import ImageOutline from '~icons/ui/picture';
	import HostLayout from './HostLayout.svelte';
	import type { BindableGameInfo, ResponseSummary, SharedGameInfo } from './types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		media,
		onnext,
		onlock,
		responses = undefined,
		tooLong = undefined,
		smallest = undefined,
		children
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		media?: Media | null | undefined;
		onnext?: () => void;
		onlock?: (locked: boolean) => void;
		responses?: ResponseSummary;
		/** The text's scale when it doesn't fit at any size and the screen has to scroll. */
		tooLong?: number | undefined;
		/** The size of the smallest text to read, in em; see `shrinkToFit`. */
		smallest?: number | undefined;
		children: import('svelte').Snippet;
	} = $props();

	let showMedia = $state(false);
	let button = $state<HTMLElement>();
</script>

<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext} {responses} scrolls>
	{#snippet extraControls()}
		{#if media}
			<span class="switch" data-holds="picture" data-appear bind:this={button}>
				<StatedIconButton
					icons={[
						{ component: ImageOutline, alt: m.show_media() },
						{ component: BarChart, alt: m.show_statistics() }
					]}
					bind:state={showMedia}
				/>
			</span>
		{/if}
	{/snippet}
	<div class="fit" {@attach shrinkToFit(undefined, tooLong, smallest)}>
		<TextBar {onnext} text={questionText} showNext={true} fit />
		{#if gameInfo.explanation}
			<p class="explanation" dir="auto" data-spoken data-appear><Formatted text={gameInfo.explanation} /></p>
		{/if}
		<div class="body">
			{#if showMedia && media}
				<div class="media-area" in:throughButton={{ button }} out:throughButton={{ button, duration: 150 }}>
					<MediaContainer {media} fit="contain" />
				</div>
			{:else}
				<div class="results" in:throughButton out:throughButton={{ duration: 100 }}>{@render children()}</div>
			{/if}
		</div>
	</div>
</HostLayout>

<style>
	/* The room has to see all the answers, so a long slide gets smaller text rather than
	   running past the bottom of the screen. */
	.fit {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		font-size: calc(1em * var(--fit, 1));
	}

	/* The question leaves most of a short screen to the answers. */
	.fit {
		--text-bar-height: 40cqh;
	}

	.explanation {
		align-self: center;
		box-sizing: border-box;
		max-width: min(45em, 100% - 1em);
		margin: 0 0.5em 0.6em;
		font-size: 1.25em;
		line-height: 1.35;
		text-align: center;
		text-wrap: balance;
		overflow-wrap: anywhere;
	}

	.body {
		position: relative;
		flex: 1;
		min-height: 0;
	}

	.results {
		height: 100%;
	}

	/* Over the results while it leaves, so they are where they belong at once. */
	.media-area {
		position: absolute;
		inset: 0;
	}

	.switch {
		display: flex;
	}
</style>
