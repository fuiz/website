<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import Answers from '$lib/game/Answers.svelte';
	import EmptyAnswers from '$lib/game/EmptyAnswers.svelte';
	import TextBar from '$lib/game/TextBar.svelte';
	import ZoomableImage from '$lib/media/ZoomableImage.svelte';
	import { ignoreEarlyTaps } from '$lib/question-types/common/player/earlyTaps';
	import { numberKeys } from '$lib/question-types/common/player/numberKeys';
	import PlayerLayout from '$lib/question-types/common/player/PlayerLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/player/types';
	import MultiSelectAnswers from './MultiSelectAnswers.svelte';

	let {
		name,
		score,
		questionText,
		media,
		showAnswers,
		task,
		onanswer
	}: AnswersProps<'MultipleChoice' | 'Poll'> = $props();

	// Picking in a poll is picking in a multiple choice question with one answer
	let { choices } = $derived(task);

	let isMultiSelect = $derived('answer_mode' in task && task.answer_mode === 'MultipleAnswers');
</script>

<PlayerLayout {name} {score}>
	<div class={['stack', { 'has-media': media && showAnswers }]}>
		{#if showAnswers}
			<div class="about">
				<TextBar text={questionText} fit />
				{#if media}
					<div class="media">
						<ZoomableImage {media} hug />
					</div>
				{/if}
			</div>
		{/if}
		<div class="choices" {@attach numberKeys} {@attach isMultiSelect ? undefined : ignoreEarlyTaps}>
			{#if isMultiSelect}
				<MultiSelectAnswers
					{questionText}
					answers={choices}
					{showAnswers}
					onsubmit={(Picks) => onanswer({ Picks })}
				/>
			{:else if !showAnswers}
				<EmptyAnswers indices={[...new Array(choices.length).keys()]} onanswer={(Pick) => onanswer({ Pick })} />
			{:else}
				<div class="answers">
					<Answers
						answers={choices.map((answer, i) => ({
							text: undefined,
							...(answer && shownAnswer(answer, i)),
							correct: undefined
						}))}
						fill
						onanswer={(Pick) => onanswer({ Pick })}
					/>
				</div>
			{/if}
		</div>
	</div>
</PlayerLayout>

<style>
	/* Scrolls only when the question, the image and the answers can't all fit at their
	   minimum sizes, as on a short phone with a long question. */
	.stack {
		height: 100%;
		display: flex;
		flex-direction: column;
		overflow-y: auto;
		/* The question shrinks to fit a share of this; see TextBar's fit. */
		container-type: size;
	}

	/* What the keyboard moves to comes to a stop above the button to send, not under it. */
	.stack:has(:global(.dock)) {
		scroll-padding-bottom: 4.5em;
	}

	.stack.has-media {
		--text-bar-height: 22cqh;
	}

	.about,
	.choices {
		display: contents;
	}

	/* As tall as the image is at full width (so a wide image leaves no empty bands),
	   between 20dvh and 40dvh. It gives up height before the answers drop below their
	   minimum row size; tapping it opens the full-size viewer. */
	.media {
		flex: 0 1 auto;
		min-height: 20dvh;
		/* Where the browser can tell, a wide picture isn't held open past its own height. */
		min-height: calc-size(max-content, min(size, 20dvh));
		max-height: 40dvh;
		/* In line with the answers. */
		padding: 0.2em;
	}

	.answers {
		flex: 1;
		font-size: 1.1em;
	}

	/* With symbols for some of the answers, as in a team, all of them fit any height. */
	.answers:has(:global(.mixed)) {
		min-height: 7em;
	}

	/* On its side, a phone has room for the picture next to the answers, not above them. */
	@media (max-height: 30rem) and (min-width: 25rem) and (min-aspect-ratio: 3 / 2) {
		/* Eight answers and the button to send them fit under a long question. */
		.stack:has(:global(.dock)) {
			--text-bar-height: 22cqh;
		}

		.stack.has-media {
			display: grid;
			grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
			--text-bar-width: 48cqw;
			--text-bar-height: 35cqh;
		}

		.has-media .about {
			position: sticky;
			top: 0;
			height: 100cqh;
			box-sizing: border-box;
			padding-bottom: 0.4em;
			display: flex;
			flex-direction: column;
			justify-content: center;
			gap: 0.4em;
		}

		.has-media .media {
			min-height: 0;
			max-height: none;
			padding-inline: 0.6em;
		}
	}
</style>
