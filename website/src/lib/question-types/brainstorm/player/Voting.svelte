<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/common/player/AnswerStage.svelte';
	import { draftPicks, keepDraft } from '$lib/question-types/common/player/draft';
	import { ignoreDoubleTaps } from '$lib/question-types/common/player/earlyTaps';
	import type { AnswersProps } from '$lib/question-types/common/player/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import Check from '~icons/ui/check';

	let { name, score, questionText, task, onanswer }: AnswersProps<'Votes'> = $props();

	let { ideas, max_votes } = $derived(task);

	// svelte-ignore state_referenced_locally
	const draft = keepDraft('Voting', questionText);
	// svelte-ignore state_referenced_locally
	let picked = $state<number[]>(draftPicks(draft.read(), ideas.length).slice(0, max_votes));
	$effect(() => draft.write(picked));

	/** Nobody can give more votes than there are ideas. */
	let votes = $derived(Math.min(max_votes, ideas.length));

	function toggle(index: number) {
		if (picked.includes(index)) {
			picked = picked.filter((i) => i !== index);
		} else if (max_votes === 1) {
			// With a single vote, picking another idea moves it there.
			picked = [index];
		} else if (picked.length < max_votes) {
			picked = [...picked, index];
		}
	}
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	onsubmit={() => {
		if (picked.length > 0) onanswer({ Picks: picked });
	}}
>
	<p class="hint" data-spoken>{m.brainstorm_vote_hint({ count: votes })}</p>
	<ul class="ideas" {@attach ignoreDoubleTaps}>
		{#each ideas as idea, index (index)}
			{const chosen = $derived(picked.includes(index))}
			<li data-keep="idea-{index}">
				<button
					type="button"
					class={['idea', { chosen }]}
					aria-pressed={chosen}
					disabled={!chosen && max_votes > 1 && picked.length >= max_votes}
					onclick={() => toggle(index)}
				>
					<span class="text" dir="auto">{idea}</span>
					<!-- Always there, so the text doesn't wrap anew when picked. -->
					<span class="mark" aria-hidden="true">
						{#if chosen}
							<Check height="1.1em" width="1.1em" />
						{/if}
					</span>
				</button>
			</li>
		{/each}
	</ul>
	{#snippet footer()}
		<FancyButton type="submit" disabled={picked.length === 0}>
			<span class="submit">
				{m.submit()}
				{#if votes > 1 && picked.length > 0}
					<!-- The hint that says how many is out of sight down a long list. -->
					<span dir="ltr">({picked.length}/{votes})</span>
				{/if}
			</span>
		</FancyButton>
	{/snippet}
</AnswerStage>

<style>
	.hint {
		margin: 0;
		text-align: center;
		font-size: 0.85em;
		opacity: 0.75;
	}

	.ideas {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 0.4em;
	}

	.idea {
		width: 100%;
		box-sizing: border-box;
		appearance: none;
		font: inherit;
		color: inherit;
		text-align: start;
		display: flex;
		align-items: center;
		gap: 0.5em;
		padding: 0.6em 0.8em;
		border-radius: 0.6em;
		border: 0.14em solid var(--outline);
		background: var(--surface-container-high);
		cursor: pointer;
		overflow-wrap: anywhere;
	}

	.idea:focus-visible {
		outline: 3px solid var(--on-surface);
		outline-offset: 2px;
	}

	.idea:disabled {
		opacity: 0.55;
		cursor: not-allowed;
	}

	.idea.chosen {
		border-color: var(--primary);
		background: color-mix(in srgb, var(--primary) 15%, var(--surface-container-high));
	}

	.text {
		flex: 1;
		min-width: 0;
	}

	.mark {
		flex: none;
		width: 1.1em;
		height: 1.1em;
	}

	.submit {
		display: block;
		padding: 0.2em 0.6em;
	}
</style>
