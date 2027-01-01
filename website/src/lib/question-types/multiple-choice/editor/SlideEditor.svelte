<script lang="ts">
	import { limits } from '$lib/limits';
	import MediaChooser from '$lib/media/MediaChooser.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import ExplanationField from '$lib/question-types/common/editor/ExplanationField.svelte';
	import SlideEditorLayout from '$lib/question-types/common/editor/SlideEditorLayout.svelte';
	import type { MultipleChoiceSlide } from '$lib/types';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Answers from './Answers.svelte';

	let {
		slide = $bindable()
	}: {
		slide: MultipleChoiceSlide;
	} = $props();
</script>

<SlideEditorLayout>
	{#snippet media()}
		<MediaChooser bind:media={slide.media} />
	{/snippet}
	{#snippet title()}
		<Textarea
			bind:value={slide.title}
			placeholder={m.question_text()}
			id="question_title"
			centered
			rich="lines"
			required={false}
			disabled={false}
			maxLength={limits.fuiz.multipleChoice.maxTitleLength}
			maxBytes={limits.fuiz.multipleChoice.maxTitleLength}
		/>
	{/snippet}
	<Answers bind:answers={slide.answers} />
	<ExplanationField bind:value={slide.explanation} />
</SlideEditorLayout>
