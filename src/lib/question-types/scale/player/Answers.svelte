<script lang="ts">
	import ScalePicker from '$lib/game/ScalePicker.svelte';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import type { Media, ScaleLabels, ScaleStyle } from '$lib/types';

	let {
		questionText,
		name,
		score,
		media,
		points,
		labels,
		style,
		showAnswers,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		media: Media | undefined;
		points: number[];
		labels: ScaleLabels;
		style: ScaleStyle;
		showAnswers: boolean;
		onanswer: (value: number) => void;
	} = $props();

	let selected = $state<number | undefined>(undefined);
</script>

<AnswerStage {name} {score} {questionText} media={showAnswers ? media : undefined}>
	<ScalePicker
		{points}
		{labels}
		{style}
		{selected}
		interactive
		onpick={(value) => {
			selected = value;
			onanswer(value);
		}}
	/>
</AnswerStage>
