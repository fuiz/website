<script lang="ts">
	import think from '$lib/assets/music/kevin_macleod_thinking_music.mp3';
	import Audio from '$lib/media/Audio.svelte';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import type { Media } from '$lib/types';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';
	import HostLayout from './HostLayout.svelte';
	import QuestionHeader from './QuestionHeader.svelte';
	import type { BindableGameInfo, SharedGameInfo } from './types';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		timeLeft,
		timeStarted,
		answeredCount,
		media,
		onlock,
		onnext,
		tooLong = undefined,
		smallest = undefined,
		children
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		timeLeft: number | null;
		timeStarted: number | null;
		/** Left out while it isn't known. */
		answeredCount: number | undefined;
		media: Media | null | undefined;
		/** The text's scale when it doesn't fit at any size and the screen has to scroll. */
		tooLong?: number | undefined;
		/** The size of the smallest text to read, in em; see `shrinkToFit`. */
		smallest?: number | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
		children: import('svelte').Snippet;
	} = $props();
</script>

<Audio audioUrl={think} volumeOn={bindableGameInfo.volumeOn} />
<HostLayout
	bind:bindableGameInfo
	{gameInfo}
	{onlock}
	{onnext}
	responses={answeredCount === undefined ? undefined : { count: answeredCount }}
	scrolls
>
	<div class="fit" {@attach shrinkToFit(undefined, tooLong, smallest)}>
		<QuestionHeader {questionText} {timeLeft} {timeStarted} {onnext} />
		<div class="body">
			{#if media}
				<div class="media-area">
					<MediaContainer {media} showFallback={false} />
				</div>
			{/if}
			{@render children()}
		</div>
	</div>
</HostLayout>

<style>
	/* The room has to see the question and all the answers, so when they are long they get
	   smaller text rather than running over each other. */
	.fit {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		font-size: calc(1em * var(--fit, 1));
	}

	.body {
		flex: 1 0 auto;
		display: flex;
		flex-direction: column;
		justify-content: safe flex-end;
	}

	/* Text gives way before the picture gets too small to make out. */
	.media-area {
		flex: 1 0 26cqh;
		display: flex;
		align-items: center;
		justify-content: center;
		position: relative;
	}

	/* Older iPads have no such unit, and the picture would get no height at all. */
	@supports not (height: 1cqh) {
		.media-area {
			flex: 1 0 26vh;
		}
	}
</style>
