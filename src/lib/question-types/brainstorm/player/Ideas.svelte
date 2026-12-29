<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import EntryList from '$lib/question-types/player/EntryList.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';

	let {
		questionText,
		name,
		score,
		maxIdeas,
		maxIdeaLength,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		maxIdeas: number;
		maxIdeaLength: number;
		onanswer: (ideas: string[]) => void;
	} = $props();

	let ideas = $state<string[]>(['']);

	let filled = $derived(ideas.map((idea) => idea.trim()).filter((idea) => idea.length > 0));
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	onsubmit={() => {
		if (filled.length > 0) onanswer(filled);
	}}
>
	<p class="hint">{m.brainstorm_idea_hint({ count: maxIdeas })}</p>

	<EntryList
		bind:entries={ideas}
		placeholder={m.your_idea()}
		max={maxIdeas}
		maxLength={maxIdeaLength}
		multiline
	/>
	<FancyButton disabled={filled.length === 0}>
		<div class="submit">{m.submit()}</div>
	</FancyButton>
</AnswerStage>

<style>
	.hint {
		margin: 0;
		text-align: center;
		font-size: 0.9em;
		opacity: 0.75;
	}

	.submit {
		padding: 0.2em 0.6em;
	}
</style>
