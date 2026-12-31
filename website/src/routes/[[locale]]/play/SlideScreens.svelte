<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import type { Answer, PlayerView } from '$lib/client';
	import { placed } from '$lib/feedback/recap/replyParts';
	import { formatSliderValue, isWithinTolerance } from '$lib/game/sliderFormat';
	import { isMcqAnswerCorrect } from '$lib/question-types/mcq/shared/correctness';
	import { symbolsFrom } from '$lib/question-types/order/shared/symbolsFrom';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import { isTypedAnswerCorrect } from '$lib/question-types/type-answer/shared';
	import type { Screens } from './screens';

	/**
	 * The player's screen for whatever a slide has got to: the question, its answers, and how
	 * theirs did. The same in a game and in practice.
	 */
	let {
		view,
		screens,
		name,
		showAnswers,
		onanswer
	}: {
		view: Extract<PlayerView, { kind: 'Slide' }>;
		screens: Screens;
		name: string;
		/** Whether the answers may be read on phones before the results. */
		showAnswers: boolean;
		onanswer: (answer: Answer) => void;
	} = $props();

	const {
		MultipleAnswersResult,
		PinBoard,
		BrainstormIdeas,
		BrainstormVoting,
		FreeTextAnswers,
		InfoSlideContent,
		Answers,
		OrderAnswers,
		PinAnswers,
		PollAnswers,
		ScaleAnswers,
		SliderAnswers,
		TypeAnswerQuestion,
		OrderTiles,
		OwnAnswer,
		AnswerTile,
		Question,
		Recorded,
		Result,
		SlideAnnouncement,
		WaitingOthers
	} = $derived(screens);
	const { slide, score } = $derived(view);
</script>

{#if slide.phase === 'Announced'}
	<SlideAnnouncement {name} {score} coming={slide.coming} pointsAwarded={slide.points_awarded} />
{:else if slide.phase === 'Asked'}
	<Question {name} {score} media={slide.media} questionText={slide.question} />
{:else if slide.phase === 'Open'}
	{const { task, asked: { question: questionText, media } } = $derived(slide)}
	{#if task.given !== null}
		<WaitingOthers {name} {score} {questionText}>
			{#snippet answer()}
				<OwnAnswer {slide} {showAnswers} />
			{/snippet}
		</WaitingOthers>
	{:else if task.kind === 'MultipleChoice'}
		<Answers
			onanswer={(Pick) => onanswer({ Pick })}
			onarrayanswer={(Picks) => onanswer({ Picks })}
			answerMode={task.answer_mode}
			{questionText}
			{media}
			{name}
			{score}
			{showAnswers}
			answers={task.choices}
		/>
	{:else if task.kind === 'Poll'}
		<PollAnswers
			onanswer={(Pick) => onanswer({ Pick })}
			{questionText}
			{media}
			{name}
			{score}
			{showAnswers}
			answers={task.choices}
		/>
	{:else if task.kind === 'TypeAnswer'}
		<TypeAnswerQuestion onanswer={(Text) => onanswer({ Text })} {name} {score} {media} {questionText} />
	{:else if task.kind === 'Order'}
		<OrderAnswers
			onanswer={(Texts) => onanswer({ Texts })}
			{questionText}
			{media}
			{name}
			{score}
			{showAnswers}
			answers={task.items}
			axisLabels={task.axis_labels}
		/>
	{:else if task.kind === 'Slider'}
		<SliderAnswers
			onanswer={(Number) => onanswer({ Number })}
			{questionText}
			{media}
			{name}
			{score}
			{showAnswers}
			range={task.range}
			unit={task.unit}
		/>
	{:else if task.kind === 'Scale'}
		<ScaleAnswers
			onanswer={(Number) => onanswer({ Number })}
			{questionText}
			{media}
			{name}
			{score}
			{showAnswers}
			points={task.points}
			labels={task.labels}
			style={task.style}
		/>
	{:else if task.kind === 'Pin'}
		<PinAnswers onanswer={(Point) => onanswer({ Point })} {questionText} {media} {name} {score} />
	{:else if task.kind === 'FreeText'}
		<FreeTextAnswers
			onanswer={(Texts) => onanswer({ Texts })}
			{questionText}
			{media}
			{name}
			{score}
			{showAnswers}
			mode={task.mode}
			maxEntries={task.max_entries}
			maxEntryLength={task.max_entry_length}
		/>
	{:else if task.kind === 'Ideas'}
		<BrainstormIdeas
			onanswer={(Texts) => onanswer({ Texts })}
			{questionText}
			media={showAnswers ? media : null}
			{name}
			{score}
			maxIdeas={task.max_ideas}
			maxIdeaLength={task.max_idea_length}
		/>
	{:else if task.kind === 'Votes'}
		<BrainstormVoting
			onanswer={(Picks) => onanswer({ Picks })}
			{questionText}
			{name}
			{score}
			ideas={task.ideas}
			maxVotes={task.max_votes}
		/>
	{/if}
{:else if slide.phase === 'Results'}
	{const { outcome, explanation, asked: { question: questionText, media } } = $derived(slide)}
	{#snippet ownAnswer()}
		<OwnAnswer {slide} {showAnswers} />
	{/snippet}
	{#snippet recorded(answered: boolean)}
		<Recorded {name} {score} {questionText} {answered} answer={ownAnswer} />
	{/snippet}
	{#if outcome.kind === 'MultipleChoice'}
		{const { choices, answer_mode, given } = $derived(outcome)}
		{#if answer_mode === 'MultipleAnswers' && given !== null}
			<MultipleAnswersResult {name} {score} {explanation} {questionText} {choices} picked={given} />
		{:else}
			<Result
				{name}
				{score}
				{explanation}
				{questionText}
				answered={given !== null}
				correct={isMcqAnswerCorrect(given, choices, answer_mode)}
			>
				{@render ownAnswer()}
				{#snippet correctAnswer()}
					{#each choices as { content, correct }, i (i)}
						{#if correct}
							<p><AnswerTile index={i} answer={shownAnswer(content, i)} /></p>
						{/if}
					{/each}
				{/snippet}
			</Result>
		{/if}
	{:else if outcome.kind === 'TypeAnswer'}
		{const { answers, case_sensitive, given } = $derived(outcome)}
		<Result
			{name}
			{score}
			{explanation}
			{questionText}
			answered={given !== null}
			correct={isTypedAnswerCorrect(given, answers, case_sensitive)}
		>
			{@render ownAnswer()}
			{#snippet correctAnswer()}
				{#each answers as answer, i (i)}
					<p><bdi>{answer}</bdi></p>
				{/each}
			{/snippet}
		</Result>
	{:else if outcome.kind === 'Order'}
		{const { items, shown, given } = $derived(outcome)}
		<Result
			{name}
			{score}
			{explanation}
			{questionText}
			answered={given !== null}
			correct={given !== null && given.length === items.length && given.every((item, i) => item === items[i])}
			order={given === null ? undefined : placed(given, items)}
			symbols={symbolsFrom(shown, items)}
		>
			{@render ownAnswer()}
			{#snippet correctAnswer()}
				<OrderTiles {items} {shown} />
			{/snippet}
		</Result>
	{:else if outcome.kind === 'Slider'}
		{const { range, unit, correct, tolerance, given } = $derived(outcome)}
		<Result
			{name}
			{score}
			{explanation}
			{questionText}
			answered={given !== null}
			correct={given !== null && isWithinTolerance(given, correct, tolerance, range)}
			isExact={given === correct}
		>
			{@render ownAnswer()}
			{#snippet correctAnswer()}
				{formatSliderValue(correct, range, unit)}
				{#if tolerance}
					± {formatSliderValue(tolerance, range, unit)}
				{/if}
			{/snippet}
		</Result>
	{:else if outcome.kind === 'Pin' && outcome.correct_area}
		{const { correct_area: target, given } = $derived(outcome)}
		<!-- A wrong pin is shown against the target, so the target only gets
		     a board of its own when there is no pin. -->
		{#snippet pinTarget()}
			<div class="pin-answer">
				<PinBoard {media} shape={target} showShape hug />
			</div>
		{/snippet}
		<Result
			{name}
			{score}
			{explanation}
			{questionText}
			answered={given !== null}
			correct={isPinOnTarget(given, target)}
			correctAnswer={given === null ? pinTarget : undefined}
		>
			{@render ownAnswer()}
		</Result>
	{:else if outcome.kind === 'Brainstorm'}
		{@render recorded(outcome.ideas !== null || outcome.votes !== null)}
	{:else}
		{@render recorded(outcome.given !== null)}
	{/if}
{:else}
	<InfoSlideContent
		{name}
		{score}
		title={slide.title}
		body={slide.body}
		media={slide.media}
		{showAnswers}
	/>
{/if}

<style>
	.pin-answer {
		--board-max-height: 30dvh;
		margin-top: 0.4em;
	}
</style>
