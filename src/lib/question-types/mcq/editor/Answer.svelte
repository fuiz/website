<script lang="ts">
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import MoveGrip from '$lib/question-types/editor/MoveGrip.svelte';
	import type { TextOrMedia } from '$lib/types';
	import Checkbox from '$lib/ui/Checkbox.svelte';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import IconButton from '$lib/ui/IconButton.svelte';
	import Textbox from '$lib/ui/Textbox.svelte';
	import DeleteOutline from '~icons/ui/bin';

	let {
		correct = $bindable(),
		content = $bindable(),
		index,
		count,
		attention = false,
		fixed = false,
		onmove,
		onclick
	}: {
		correct: boolean;
		content: TextOrMedia;
		index: number;
		/** The answers there are */
		count: number;
		attention?: boolean;
		/** Whether it stays in its place among the answers, and can't be taken away */
		fixed?: boolean;
		/** Moves the answer to another place */
		onmove: (to: number) => void;
		onclick?: () => void;
	} = $props();
</script>

<FancyButton palette={index} active={false} height="100%">
	<span class="row">
		{#if count > 1 && !fixed}
			<MoveGrip {index} {count} text={content.Text} {onmove} />
		{/if}
		<span class="check-cell">
			<Checkbox
				{attention}
				label={`${m.correct_answer()}: ${content.Text || index + 1}`}
				bind:value={correct}
			/>
		</span>
		<Textbox
			bind:value={content.Text}
			placeholder={m.answer_text()}
			label={`${m.answer_text()} ${index + 1}`}
			centered={false}
			lightText
			maxLength={limits.fuiz.maxAnswerTextLength}
		/>
		{#if !fixed}
			<IconButton
				alt={m.delete_answer()}
				label={`${m.delete_answer()}: ${content.Text || index + 1}`}
				{onclick}
			>
				<DeleteOutline height="1.25em" />
			</IconButton>
		{/if}
	</span>
</FancyButton>

<style>
	.row {
		height: 100%;
		box-sizing: border-box;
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
