<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import { draftTexts, keepDraft } from '$lib/question-types/player/draft';
	import EntryList from '$lib/question-types/player/EntryList.svelte';
	import type { Media } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let {
		questionText,
		name,
		score,
		media,
		maxIdeas,
		maxIdeaLength,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		media: Media | null | undefined;
		maxIdeas: number;
		maxIdeaLength: number;
		onanswer: (ideas: string[]) => void;
	} = $props();

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('Ideas', questionText);
	// svelte-ignore state_referenced_locally
	let ideas = $state<string[]>(draftTexts(draft.read(), maxIdeas) ?? ['']);
	$effect(() => draft.write(ideas));

	let filled = $derived(ideas.map((idea) => idea.trim()).filter((idea) => idea.length > 0));
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	{media}
	onsubmit={() => {
		if (filled.length > 0) onanswer(filled);
	}}
>
	<p class="hint" data-spoken>{m.brainstorm_idea_hint({ count: maxIdeas })}</p>

	<EntryList
		bind:entries={ideas}
		placeholder={m.your_idea()}
		max={maxIdeas}
		maxLength={maxIdeaLength}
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
