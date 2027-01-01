<script lang="ts">
	import HelpTip from '$lib/help/HelpTip.svelte';
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import OptionsBarLayout from '$lib/question-types/common/editor/OptionsBarLayout.svelte';
	import { pointsMap, timeMap } from '$lib/question-types/common/editor/optionMaps';
	import { isTrueFalse } from '$lib/question-types/multiple-choice/shared/trueFalse';
	import type { MultipleChoiceSlide } from '$lib/types';
	import OptionsField from '$lib/ui/OptionsField.svelte';
	import SportsScore from '~icons/ui/cup';
	import TimerOutline from '~icons/ui/stopwatch';

	let {
		activeSlide = $bindable()
	}: {
		activeSlide: MultipleChoiceSlide;
	} = $props();

	/** With only true and false there is one to pick, unless it was set otherwise before */
	let hasMode = $derived(
		activeSlide.answer_mode === 'MultipleAnswers' ||
			!isTrueFalse(activeSlide.answers.map(({ content }) => content.Text ?? ''))
	);

	function answerModeMap(v: 'SingleAnswer' | 'MultipleAnswers') {
		return v === 'MultipleAnswers' ? m.multiple_answers() : m.single_answer();
	}
</script>

<OptionsBarLayout>
	<OptionsField
		id="multiple-choice-intro"
		label={m.time_before_answers()}
		options={limits.fuiz.multipleChoice.allowedIntroduceQuestion}
		map={timeMap}
		bind:selected={activeSlide.introduce_question}
	>
		{#snippet leading()}<TimerOutline height="1em" />{/snippet}
	</OptionsField>
	<OptionsField
		id="multiple-choice-limit"
		label={m.time_limit()}
		options={limits.fuiz.multipleChoice.allowedTimeLimits}
		map={timeMap}
		bind:selected={activeSlide.time_limit}
	>
		{#snippet leading()}<TimerOutline height="1em" />{/snippet}
	</OptionsField>
	<OptionsField
		id="multiple-choice-points"
		label={m.points()}
		options={limits.fuiz.multipleChoice.allowedPointsAwarded}
		map={pointsMap}
		bind:selected={activeSlide.points_awarded}
	>
		{#snippet leading()}<SportsScore height="1em" />{/snippet}
	</OptionsField>
	{#if hasMode}
	<OptionsField
		id="multiple-choice-answer-mode"
		label={m.answer_mode()}
		options={['SingleAnswer', 'MultipleAnswers'] as const}
		map={answerModeMap}
		bind:selected={
			() => activeSlide.answer_mode ?? 'SingleAnswer', (mode) => (activeSlide.answer_mode = mode)
		}
	>
		{#snippet help()}
			<HelpTip
				id="answer-mode"
				about={m.answer_mode()}
				to="/help/points#more-than-one-right-answer"
				link={m.how_points_work()}>{m.help_answer_mode()}</HelpTip
			>
		{/snippet}
	</OptionsField>
	{/if}
</OptionsBarLayout>
