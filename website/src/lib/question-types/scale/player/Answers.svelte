<script lang="ts">
	import ScalePicker from '$lib/game/ScalePicker.svelte';
	import AnswerStage from '$lib/question-types/common/player/AnswerStage.svelte';
	import { numberKeys } from '$lib/question-types/common/player/numberKeys';
	import type { AnswersProps } from '$lib/question-types/common/player/types';

	let { name, score, questionText, media, showAnswers, task, onanswer }: AnswersProps<'Scale'> =
		$props();

	let { points, labels, style } = $derived(task);

	let selected = $state<number | undefined>(undefined);
</script>

<AnswerStage {name} {score} {questionText} media={showAnswers ? media : undefined}>
	<div {@attach numberKeys}>
		<ScalePicker
			{points}
			{labels}
			{style}
			{selected}
			interactive
			onpick={(value) => {
				selected = value;
				onanswer({ Number: value });
			}}
		/>
	</div>
</AnswerStage>
