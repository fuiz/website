<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import ChoiceAnswers from '$lib/question-types/mcq/player/Answers.svelte';

	/** Picking in a poll is picking in a multiple choice question. */
	let {
		answers,
		...rest
	}: Omit<ComponentProps<typeof ChoiceAnswers>, 'answers' | 'answerMode' | 'onarrayanswer'> & {
		answers: string[];
	} = $props();
</script>

<ChoiceAnswers answers={answers.map((answer) => ({ Text: answer }))} {...rest} />
