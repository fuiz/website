<script lang="ts">
	import type { Answer, SlideView } from '$lib/client';
	import InfoSlideContent from '$lib/question-types/info-slide/player/Content.svelte';
	import { answersScreen, ownAnswerIn, resultScreen } from '$lib/question-types/player';
	import Question from './Question.svelte';
	import SlideAnnouncement from './SlideAnnouncement.svelte';
	import WaitingOthers from './WaitingOthers.svelte';

	/**
	 * The player's screen for whatever a slide has got to: the question, its answers, and how
	 * theirs did. The same in a game and in practice.
	 */
	let {
		slide,
		score,
		name,
		showAnswers,
		onanswer
	}: {
		slide: SlideView;
		/** The player's points so far */
		score: number;
		name: string;
		/** Whether the answers may be read on phones before the results. */
		showAnswers: boolean;
		onanswer: (answer: Answer) => void;
	} = $props();
</script>

{#if slide.phase === 'Announced'}
	<SlideAnnouncement {name} {score} coming={slide.coming} pointsAwarded={slide.points_awarded} />
{:else if slide.phase === 'Asked'}
	<Question {name} {score} media={slide.media} questionText={slide.question} />
{:else if slide.phase === 'Info'}
	<InfoSlideContent
		{name}
		{score}
		title={slide.title}
		body={slide.body}
		media={slide.media}
		{showAnswers}
	/>
{:else}
	{const { question: questionText, media } = $derived(slide.asked)}
	<!-- Looks the same while waiting for the others as in the results. It is named as the control
	     it was given with, so it is seen to come from there. -->
	{#snippet ownAnswer()}
		{const OwnAnswer = $derived(ownAnswerIn(slide))}
		<OwnAnswer {slide} {showAnswers} />
	{/snippet}
	{#if slide.phase === 'Results'}
		{const Result = $derived(resultScreen(slide.outcome))}
		<Result
			{name}
			{score}
			{questionText}
			{media}
			outcome={slide.outcome}
			verdict={slide.verdict}
			explanation={slide.explanation}
			{ownAnswer}
		/>
	{:else if slide.task.given !== null}
		<WaitingOthers {name} {score} {questionText} answer={ownAnswer} />
	{:else}
		{const Answers = $derived(answersScreen(slide.task))}
		<Answers
			{name}
			{score}
			{questionText}
			{media}
			{showAnswers}
			task={slide.task}
			{onanswer}
		/>
	{/if}
{/if}
