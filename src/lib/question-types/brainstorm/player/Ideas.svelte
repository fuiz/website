<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Textarea from '$lib/ui/Textarea.svelte';
	import Add from '~icons/material-symbols/add';
	import DeleteOutline from '~icons/material-symbols/delete-outline';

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

	{#each ideas as _idea, index (index)}
		<div class="entry-row">
			<Textarea
				id="idea_{index}"
				placeholder={m.your_idea()}
				required={false}
				disabled={false}
				maxHeight="6em"
				maxLength={maxIdeaLength}
				submitOnEnter
				bind:value={ideas[index]}
			/>
			{#if ideas.length > 1}
				<IconButton
					alt={m.delete_answer()}
					onclick={() => (ideas = ideas.filter((_, i) => i !== index))}
				>
					<DeleteOutline height="1.25em" />
				</IconButton>
			{/if}
		</div>
	{/each}

	{#if ideas.length < maxIdeas}
		<QuietButton onclick={() => (ideas = [...ideas, ''])}>
			<Add height="1em" />
			{m.add_another()}
		</QuietButton>
	{/if}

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

	.entry-row {
		--field-weight: normal;
		display: flex;
		align-items: center;
		gap: 0.4em;
	}

	.entry-row > :global(div) {
		flex: 1;
		min-width: 0;
	}

	.submit {
		padding: 0.2em 0.6em;
	}
</style>
