<script lang="ts">
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import MoveButtons from '$lib/question-types/editor/MoveButtons.svelte';
	import type { TextOrMedia } from '$lib/types';
	import Checkbox from '$lib/ui/Checkbox.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import Textbox from '$lib/ui/Textbox.svelte';
	import DeleteOutline from '~icons/material-symbols/delete-outline';

	let {
		correct = $bindable(),
		content = $bindable(),
		index,
		count,
		attention = false,
		onmove = undefined,
		onclick
	}: {
		correct: boolean;
		content: TextOrMedia;
		index: number;
		/** The answers there are */
		count: number;
		attention?: boolean;
		/** Moves the answer to another place. With it, there are arrows for that. */
		onmove?: (to: number) => void;
		onclick?: () => void;
	} = $props();
</script>

<FancyButton palette={index} active={false}>
	<div class="row">
		<div class="check-cell">
			<Checkbox
				{attention}
				label={`${m.correct_answer()}: ${content.Text || index + 1}`}
				bind:value={correct}
			/>
		</div>
		<Textbox
			bind:value={content.Text}
			placeholder={m.answer_text()}
			label={`${m.answer_text()} ${index + 1}`}
			centered={false}
			lightText
			maxLength={limits.fuiz.maxAnswerTextLength}
		/>
		{#if onmove}
			<MoveButtons {index} {count} text={content.Text} {onmove} />
		{:else}
			<IconButton
				alt={m.delete_answer()}
				label={`${m.delete_answer()}: ${content.Text || index + 1}`}
				{onclick}
			>
				<DeleteOutline height="1.25em" />
			</IconButton>
		{/if}
	</div>
</FancyButton>

<style>
	.row {
		display: flex;
		align-items: center;
		padding: 0.15em 0.3em;
		gap: 0.3em;
		/* The answer has a colour, red for one, where a red ring wouldn't show. */
		--icon-ring: currentColor;
	}

	.check-cell {
		height: 1.5em;
		display: flex;
	}

	/* Easier to hit with a finger than the circle alone */
	.check-cell > :global(button) {
		position: relative;
	}

	.check-cell > :global(button)::after {
		content: '';
		position: absolute;
		inset: -0.4em;
	}

	/* More of the bin to hit with a finger than its drawing */
	.row > :global(button:last-child) {
		position: relative;
	}

	.row > :global(button:last-child)::after {
		content: '';
		position: absolute;
		inset: -0.5em -0.3em;
	}
</style>
