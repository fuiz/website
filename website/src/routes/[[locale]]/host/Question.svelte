<script lang="ts">
	import { imagesUrl } from '$lib/addresses';
	import TextBar from '$lib/game/TextBar.svelte';
	import MediaContainer from '$lib/media/MediaContainer.svelte';
	import HostLayout from '$lib/question-types/common/host/HostLayout.svelte';
	import QuestionHeader from '$lib/question-types/common/host/QuestionHeader.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/common/host/types';
	import type { Media } from '$lib/types';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';

	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		timeLeft = null,
		timeStarted,
		answeredCount = undefined,
		media,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		timeLeft?: number | null;
		timeStarted: number | null;
		answeredCount?: number;
		media: Media | null | undefined;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();
</script>

<svelte:head>
	{#if media && 'Corkboard' in media.Image}
		<link
			rel="preload"
			as="image"
			href={imagesUrl('/get/' + media.Image.Corkboard.id)}
		/>
	{/if}
</svelte:head>

<HostLayout
	bind:bindableGameInfo
	{gameInfo}
	{onlock}
	{onnext}
	responses={answeredCount === undefined ? undefined : { count: answeredCount }}
>
	{#if !media && onnext && timeStarted === null}
		<!-- The question is in the middle of the screen, and the button where it always is. -->
		<div class="next"><TextBar {onnext} text="" showNext={true} /></div>
	{/if}
	<div class={['content', { alone: !media }]} data-appear="2" {@attach shrinkToFit()}>
		<QuestionHeader {questionText} {timeLeft} {timeStarted} onnext={media ? onnext : undefined} />
		{#if timeStarted !== null && timeLeft === null}
			<div class="progress" style:--duration="{timeStarted}ms">
				<div class="progress-value"></div>
			</div>
		{/if}
		{#if media}
			<div class="media">
				<MediaContainer {media} fit="contain" />
			</div>
		{/if}
	</div>
</HostLayout>

<style>
	.content {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		justify-content: safe center;
		/* A long question gets smaller text rather than running off the screen. */
		font-size: calc(var(--size) * var(--fit, 1));
		--size: 1em;
	}

	/* Nothing else is on screen yet, so the question takes the stage. */
	.content.alone {
		--size: 1.4em;
	}

	.next {
		z-index: 1;
	}

	.media {
		flex: 1 0 26cqh;
		position: relative;
		margin: 0.5em;
	}

	/* Older iPads have no such unit, and the picture would get no height at all. */
	@supports not (height: 1cqh) {
		.media {
			flex: 1 0 26vh;
		}
	}

	.progress {
		height: 0.15em;
	}

	.progress-value {
		height: 100%;
		background: currentColor;
		transform-origin: left;
		animation: timer var(--duration) linear;
	}

	.progress-value:dir(rtl) {
		transform-origin: right;
	}

	@keyframes timer {
		from {
			transform: scaleX(0);
		}

		to {
			transform: none;
		}
	}
</style>
