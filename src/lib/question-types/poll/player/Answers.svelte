<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import ChoiceAnswers from '$lib/question-types/mcq/player/Answers.svelte';

	/** Picking in a poll is picking in a multiple choice question. */
	let props: Omit<ComponentProps<typeof ChoiceAnswers>, 'answerMode' | 'onarrayanswer'> = $props();
</script>

<ChoiceAnswers {...props} />
