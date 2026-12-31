<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import type { RecapEntry } from '$lib/feedback/recap/context';
	import { placed } from '$lib/feedback/recap/replyParts';
	import { formatSliderValue } from '$lib/game/sliderFormat';
	import { isMcqAnswerCorrect } from '$lib/question-types/mcq/shared/correctness';
	import { symbolsFrom } from '$lib/question-types/order/shared/symbolsFrom';
	import { isPinOnTarget } from '$lib/question-types/pin/shared/correctness';
	import { isTypedAnswerCorrect } from '$lib/question-types/type-answer/shared';
	import Formatted from '$lib/text/Formatted.svelte';
	import type { PinPoint } from '$lib/types';
	import { zip } from '$lib/util';
	import type { State } from '.';
	import { hasPodium } from './podiumWait';
	import type { Screens } from './screens';

	/**
	 * The player's screen for whatever a slide has got to: the question, its answers, and how
	 * theirs did. The same in a game and in practice.
	 */
	let {
		current,
		screens,
		name,
		showAnswers,
		recap = [],
		send
	}: {
		current: Extract<State, { Slide: unknown }>;
		screens: Screens;
		name: string;
		/** Whether the answers may be read on phones before the results. */
		showAnswers: boolean;
		/** For how much the last question brought. */
		recap?: RecapEntry[];
		/** What to do with an answer, by what it holds. */
		send: {
			choice: (index: number) => void;
			choices: (indices: number[]) => void;
			text: (text: string) => void;
			order: (texts: string[]) => void;
			number: (value: number) => void;
			point: (point: PinPoint) => void;
			poll: (index: number) => void;
			entries: (entries: string[]) => void;
			ideas: (ideas: string[]) => void;
			votes: (indices: number[]) => void;
		};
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
		AwaitPodium,
		Leaderboard,
		OrderTiles,
		OwnAnswer,
		AnswerTile,
		Question,
		Recorded,
		Result,
		SlideAnnouncement,
		WaitingOthers
	} = $derived(screens);
	const { Slide: slide, index, count, score, explanation } = $derived(current);
</script>

{#snippet ownAnswerShown()}
	<OwnAnswer {slide} {showAnswers} />
{/snippet}
{#if 'MultipleChoice' in slide}
	{const { MultipleChoice: kind, question, answers, media, results, answered, answer_mode } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement {name} {score} questionType="MultipleChoice" answerMode={answer_mode} pointsAwarded={slide.points_awarded ?? 0} />
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<Answers
				onanswer={send.choice}
				onarrayanswer={send.choices}
				answerMode={answer_mode}
				questionText={question || ''}
				{media}
				{name}
				{score}
				{showAnswers}
				answers={answers || []}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
			{#if answer_mode === 'MultipleAnswers' && answered !== undefined}
				<MultipleAnswersResult
					{name}
					{score}
					{explanation}
					questionText={question || ''}
					answers={answers || []}
					results={results || []}
					{answered}
				/>
			{:else}
				<Result
					{name}
					{score}
					{explanation}
					questionText={question || ''}
					answered={answered !== undefined}
					correct={isMcqAnswerCorrect(answered, results, answer_mode)}
				>
					{@render ownAnswerShown()}
					{#snippet correctAnswer()}
						{#each answers ?? [] as answer, i (i)}
							{#if results?.[i]?.correct}
								<p><AnswerTile index={i} answer={answer && shownAnswer(answer, i)} /></p>
							{/if}
						{/each}
					{/snippet}
				</Result>
			{/if}
	{/if}
{:else if 'Score' in slide}
	{const { points, position, behind, next, tied } = $derived(slide.Score)}
	{const final = $derived(index + 1 === count)}
	{#snippet leaderboard()}
		<Leaderboard {name} score={points} {position} {behind} {next} {tied} {final} earned={recap.find((entry) => entry.index === index)?.points} />
	{/snippet}
	{#if final && hasPodium(slide.Score)}
		<AwaitPodium place={slide.Score.position} {name} score={points}>
			{@render leaderboard()}
		</AwaitPodium>
	{:else}
		{@render leaderboard()}
	{/if}
{:else if 'TypeAnswer' in slide}
	{const {
		TypeAnswer: kind,
		question,
		answers,
		media,
		answered,
		accept_answers,
		case_sensitive
	} = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement {name} {score} questionType="TypeAnswer" pointsAwarded={slide.points_awarded ?? 0} />
	{:else if kind === 'QuestionAnnouncement'}
		{#if answered === undefined}
			{#if accept_answers}
				<TypeAnswerQuestion
					onanswer={send.text}
					{name}
					{score}
					{media}
					questionText={question || ''}
				/>
			{:else}
				<Question {name} {score} {media} questionText={question || ''} />
			{/if}
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Result
			{name}
			{score}
			{explanation}
			questionText={question || ''}
			answered={answered !== undefined}
			correct={isTypedAnswerCorrect(answered, answers, case_sensitive ?? false)}
		>
			{@render ownAnswerShown()}
			{#snippet correctAnswer()}
				{#each answers ?? [] as answer, i (i)}
					<p><bdi>{answer}</bdi></p>
				{/each}
			{/snippet}
		</Result>
	{/if}
{:else if 'Order' in slide}
	{const { Order: kind, question, answers, media, answered, axis_labels, shown } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement {name} {score} questionType="Order" pointsAwarded={slide.points_awarded ?? 0} />
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<OrderAnswers
				onanswer={send.order}
				questionText={question || ''}
				{media}
				{name}
				{score}
				{showAnswers}
				answers={answers || []}
				axisLabels={axis_labels ?? {}}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Result
			{name}
			{score}
			{explanation}
			questionText={question || ''}
			answered={answered !== undefined}
			correct={answered === undefined || answers === undefined
				? false
				: answers.length === answered.length && zip(answers, answered).every(([a, b]) => a === b)}
			order={answered && answers && placed(answered, answers)}
			symbols={answers && symbolsFrom(shown, answers)}
		>
			{@render ownAnswerShown()}
			{#snippet correctAnswer()}
				<OrderTiles items={answers ?? []} {shown} />
			{/snippet}
		</Result>
	{/if}
{:else if 'Slider' in slide}
	{const { Slider: kind, question, media, range, unit, answered, correct, tolerance } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement {name} {score} questionType="Slider" pointsAwarded={slide.points_awarded ?? 0} />
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<SliderAnswers
				onanswer={send.number}
				questionText={question || ''}
				{media}
				{name}
				{score}
				{showAnswers}
				range={range ?? { min: 0, max: 100, step: 1 }}
				{unit}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Result
			{name}
			{score}
			{explanation}
			questionText={question || ''}
			answered={answered !== undefined}
			correct={answered !== undefined &&
				correct !== undefined &&
				Math.abs(answered - correct) <= (tolerance ?? 0) + (range?.step ?? 1) * 1e-6}
			isExact={answered === correct}
		>
			{@render ownAnswerShown()}
			{#snippet correctAnswer()}
				{#if correct !== undefined}
					{formatSliderValue(correct, range ?? { min: 0, max: 100, step: 1 }, unit)}
					{#if tolerance}
						± {formatSliderValue(tolerance, range ?? { min: 0, max: 100, step: 1 }, unit)}
					{/if}
				{/if}
			{/snippet}
		</Result>
	{/if}
{:else if 'Scale' in slide}
	{const { Scale: kind, question, media, points, labels, style, answered } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement
			{name}
			{score}
			questionType="Scale"
			scaleStyle={style}
			pointsAwarded={slide.points_awarded ?? 0}
		/>
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<ScaleAnswers
				onanswer={send.number}
				questionText={question || ''}
				{media}
				{name}
				{score}
				{showAnswers}
				points={points ?? []}
				labels={labels ?? {}}
				style={style ?? 'Agreement'}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Recorded
			{name}
			{score}
			questionText={question || ''}
			answered={answered !== undefined}
			answer={ownAnswerShown}
		/>
	{/if}
{:else if 'Poll' in slide}
	{const { Poll: kind, question, media, answers, answered } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement {name} {score} questionType="Poll" pointsAwarded={slide.points_awarded ?? 0} />
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<PollAnswers
				onanswer={send.poll}
				questionText={question || ''}
				{media}
				{name}
				{score}
				{showAnswers}
				answers={answers ?? []}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Recorded
			{name}
			{score}
			questionText={question || ''}
			answered={answered !== undefined}
			answer={ownAnswerShown}
		/>
	{/if}
{:else if 'Pin' in slide}
	{const { Pin: kind, question, media, answered, scored, correct_area } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement
			{name}
			{score}
			questionType="Pin"
			{scored}
			pointsAwarded={slide.points_awarded ?? 0}
		/>
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<PinAnswers
				onanswer={send.point}
				questionText={question || ''}
				{media}
				{name}
				{score}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		{#if correct_area}
			<!-- A wrong pin is shown against the target, so the target only gets
			     a board of its own when there is no pin. -->
			{#snippet pinTarget()}
				<div class="pin-answer">
					<PinBoard {media} shape={correct_area} showShape hug />
				</div>
			{/snippet}
			<Result
				{name}
				{score}
				{explanation}
				questionText={question || ''}
				answered={answered !== undefined}
				correct={isPinOnTarget(answered, correct_area)}
				correctAnswer={answered === undefined ? pinTarget : undefined}
			>
				{@render ownAnswerShown()}
			</Result>
		{:else}
			<Recorded
				{name}
				{score}
				questionText={question || ''}
				answered={answered !== undefined}
				answer={ownAnswerShown}
			/>
		{/if}
	{/if}
{:else if 'FreeText' in slide}
	{const { FreeText: kind, question, media, mode, answered } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement
			{name}
			{score}
			questionType="FreeText"
			freeTextMode={mode}
			pointsAwarded={slide.points_awarded ?? 0}
		/>
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'AnswersAnnouncement'}
		{#if answered === undefined}
			<FreeTextAnswers
				onanswer={send.entries}
				questionText={question || ''}
				{media}
				{name}
				{score}
				{showAnswers}
				mode={mode ?? 'WordCloud'}
				maxEntries={slide.max_entries ?? 1}
				maxEntryLength={slide.max_entry_length ?? 200}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Recorded
			{name}
			{score}
			questionText={question || ''}
			answered={answered !== undefined}
			answer={ownAnswerShown}
		/>
	{/if}
{:else if 'Brainstorm' in slide}
	{const { Brainstorm: kind, question, media, ideas, answered, contributed } = $derived(slide)}
	{#if kind === 'SlideAnnouncement'}
		<SlideAnnouncement {name} {score} questionType="Brainstorm" pointsAwarded={slide.points_awarded ?? 0} />
	{:else if kind === 'QuestionAnnouncement'}
		<Question {name} {score} {media} questionText={question || ''} />
	{:else if kind === 'IdeasAnnouncement'}
		{#if contributed === undefined}
			<BrainstormIdeas
				onanswer={send.ideas}
				questionText={question || ''}
				media={showAnswers ? media : undefined}
				{name}
				{score}
				maxIdeas={slide.max_ideas ?? 1}
				maxIdeaLength={slide.max_idea_length ?? 200}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'VotingAnnouncement'}
		{#if answered === undefined}
			<BrainstormVoting
				onanswer={send.votes}
				questionText={question || ''}
				{name}
				{score}
				ideas={ideas ?? []}
				maxVotes={slide.max_votes ?? 1}
			/>
		{:else}
			<WaitingOthers {name} {score} questionText={question || ''} answer={ownAnswerShown} />
		{/if}
	{:else if kind === 'AnswersResults'}
		<Recorded
			{name}
			{score}
			questionText={question || ''}
			answered={contributed !== undefined || answered !== undefined}
			answer={ownAnswerShown}
		/>
	{/if}
{:else if 'InfoSlide' in slide}
	<InfoSlideContent
		{name}
		{score}
		title={slide.title ?? ''}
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
