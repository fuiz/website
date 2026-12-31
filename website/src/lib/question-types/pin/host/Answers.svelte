<script lang="ts">
	import think from '$lib/assets/music/kevin_macleod_thinking_music.mp3';
	import PinBoard from '$lib/game/PinBoard.svelte';
	import Audio from '$lib/media/Audio.svelte';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import QuestionHeader from '$lib/question-types/host/QuestionHeader.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { Media } from '$lib/types';
	import { shrinkToFit } from '$lib/ui/shrinkToFit';

	// Unlike other types the image *is* the answer surface, so this doesn't use
	// AnswersLayout: the board needs the whole body, not a media strip above it.
	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionText,
		media,
		timeLeft,
		timeStarted,
		answeredCount,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionText: string;
		media: Media | null | undefined;
		timeLeft: number | null;
		timeStarted: number | null;
		answeredCount: number;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();
</script>

<Audio audioUrl={think} volumeOn={bindableGameInfo.volumeOn} />
<HostLayout
	bind:bindableGameInfo
	{gameInfo}
	{onlock}
	{onnext}
	responses={{ count: answeredCount }}
	scrolls
>
	<div class="fit" {@attach shrinkToFit()}>
		<QuestionHeader {questionText} {timeLeft} {timeStarted} {onnext} />
		<div class="board">
			<PinBoard {media} />
		</div>
	</div>
</HostLayout>

<style>
	.fit {
		flex: 1;
		min-height: 0;
		display: flex;
		flex-direction: column;
		font-size: calc(1em * var(--fit, 1));
	}

	/* A long question gets smaller before the picture does. */
	.board {
		flex: 1 0 45cqh;
		min-height: 0;
		/* Until the picture is measured it's at its own size, which says nothing of the room. */
		overflow: clip;
		padding: 0.5em;
		box-sizing: border-box;
	}

	/* Older iPads have no such unit, and the picture would get no height at all. */
	@supports not (height: 1cqh) {
		.board {
			flex: 1 0 45vh;
		}
	}
</style>
