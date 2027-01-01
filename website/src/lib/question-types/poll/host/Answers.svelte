<script lang="ts">
	import { shownAnswer } from '$lib/answers';
	import Answers from '$lib/game/Answers.svelte';
	import AnswersLayout from '$lib/question-types/common/host/AnswersLayout.svelte';
	import type { AnswersProps } from '$lib/question-types/common/host/types';

	let { bindableGameInfo = $bindable(), task, ...shared }: AnswersProps<'Poll'> = $props();
</script>

<AnswersLayout
	bind:bindableGameInfo
	{...shared}
	tooLong={0.7}
	smallest={1.5}
>
	<div class={['answers-large', { media: shared.media }]}>
		<Answers answers={task.choices.map((choice, i) => ({ ...shownAnswer(choice, i), correct: undefined }))} />
	</div>
</AnswersLayout>

<style>
	.answers-large {
		font-size: 1.5em;
	}

	/* Room for the question's own picture */
	.media {
		--picture-height: 26cqh;
		--picture-height-in-rows: 18cqh;
	}
</style>
