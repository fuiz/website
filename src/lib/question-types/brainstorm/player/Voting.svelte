<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import AnswerStage from '$lib/question-types/player/AnswerStage.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import Check from '~icons/custom/check';

	let {
		questionText,
		name,
		score,
		ideas,
		maxVotes,
		onanswer
	}: {
		questionText: string;
		name: string;
		score: number;
		ideas: string[];
		maxVotes: number;
		onanswer: (indices: number[]) => void;
	} = $props();

	let picked = $state<number[]>([]);

	function toggle(index: number) {
		if (picked.includes(index)) {
			picked = picked.filter((i) => i !== index);
		} else if (maxVotes === 1) {
			// With a single vote, picking another idea moves it there.
			picked = [index];
		} else if (picked.length < maxVotes) {
			picked = [...picked, index];
		}
	}
</script>

<AnswerStage
	{name}
	{score}
	{questionText}
	onsubmit={() => {
		if (picked.length > 0) onanswer(picked);
	}}
>
	<p class="hint" data-spoken>{m.brainstorm_vote_hint({ count: maxVotes })}</p>
	<ul class="ideas">
		{#each ideas as idea, index (index)}
			{@const chosen = picked.includes(index)}
			<li>
				<button
					type="button"
					class="idea"
					class:chosen
					aria-pressed={chosen}
					disabled={!chosen && maxVotes > 1 && picked.length >= maxVotes}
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
		<FancyButton disabled={picked.length === 0}>
			<div class="submit">{m.submit()}</div>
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
		padding: 0.2em 0.6em;
	}
</style>
