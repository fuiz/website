<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/common/player/AnswerStage.svelte';
	import { draftTexts, keepDraft } from '$lib/question-types/common/player/draft';
	import EntryList from '$lib/question-types/common/player/EntryList.svelte';
	import type { AnswersProps } from '$lib/question-types/common/player/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let { name, score, questionText, media, showAnswers, task, onanswer }: AnswersProps<'Ideas'> =
		$props();

	let { max_ideas, max_idea_length } = $derived(task);

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('Ideas', questionText);
	// svelte-ignore state_referenced_locally
	let ideas = $state<string[]>(draftTexts(draft.read(), max_ideas) ?? ['']);
	$effect(() => draft.write(ideas));

	let filled = $derived(ideas.map((idea) => idea.trim()).filter((idea) => idea.length > 0));
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	media={showAnswers ? media : null}
	onsubmit={() => {
		if (filled.length > 0) onanswer({ Texts: filled });
	}}
>
	<p class="hint" data-spoken>{m.brainstorm_idea_hint({ count: max_ideas })}</p>

	<EntryList
		bind:entries={ideas}
		placeholder={m.your_idea()}
		max={max_ideas}
		maxLength={max_idea_length}
		multiline
	/>
	{#snippet footer()}
		<FancyButton type="submit" disabled={filled.length === 0}>
			<span class="submit">{m.submit()}</span>
		</FancyButton>
	{/snippet}
</AnswerStage>

<style>
	.hint {
		/* The field's name stands out above it. */
		margin: 0 0 0.35em;
		text-align: center;
		font-size: 0.85em;
		opacity: 0.75;
	}

	.submit {
		display: block;
		padding: 0.2em 0.6em;
	}
</style>
