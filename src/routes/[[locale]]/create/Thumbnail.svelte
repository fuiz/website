<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import BrainstormThumbnail from '$lib/question-types/brainstorm/editor/Thumbnail.svelte';
	import FreeTextThumbnail from '$lib/question-types/free-text/editor/Thumbnail.svelte';
	import InfoSlideThumbnail from '$lib/question-types/info-slide/editor/Thumbnail.svelte';
	import McqThumbnail from '$lib/question-types/mcq/editor/Thumbnail.svelte';
	import OrderThumbnail from '$lib/question-types/order/editor/Thumbnail.svelte';
	import PinThumbnail from '$lib/question-types/pin/editor/Thumbnail.svelte';
	import PollThumbnail from '$lib/question-types/poll/editor/Thumbnail.svelte';
	import ScaleThumbnail from '$lib/question-types/scale/editor/Thumbnail.svelte';
	import { slideTypeLabel } from '$lib/question-types/slideLabel';
	import SliderThumbnail from '$lib/question-types/slider/editor/Thumbnail.svelte';
	import TypeAnswerThumbnail from '$lib/question-types/type-answer/editor/Thumbnail.svelte';
	import type { Slide } from '$lib/types';
	import IconButton from '$lib/ui/IconButton.svelte';
	import DeleteOutline from '~icons/ui/bin';
	import ContentCopyOutline from '~icons/ui/copy';

	let {
		slide,
		index,
		selected,
		full,
		ondelete,
		onduplicate,
		onselect
	}: {
		slide: Slide;
		index: number;
		selected: boolean;
		/** Whether there is no room for another question */
		full: boolean;
		ondelete: () => void;
		onduplicate: () => void;
		onselect: () => void;
	} = $props();

	let name = $derived(m.question_number({ number: index + 1 }));

	/** Tab stops at the open question only, and the arrow keys go through the others. */
	let tabindex = $derived(selected ? 0 : -1);
</script>

<div class="row">
	<div class={['meta', { selected }]}>
		<div aria-hidden="true">{index + 1}</div>
		<div class="actions">
			<IconButton
				onclick={ondelete}
				{tabindex}
				alt={m.delete_confirm()}
				label="{m.delete_confirm()}: {name}"
			>
				<DeleteOutline height="1em" />
			</IconButton>
			<IconButton
				onclick={onduplicate}
				{tabindex}
				disabled={full}
				alt={m.duplicate()}
				label="{m.duplicate()}: {name}"
			>
				<ContentCopyOutline height="1em" />
			</IconButton>
		</div>
	</div>
	<button
		type="button"
		class={['thumb', { selected }]}
		aria-current={selected ? 'true' : undefined}
		aria-keyshortcuts="Delete Alt+ArrowUp Alt+ArrowDown"
		{tabindex}
		onclick={onselect}
	>
		<span class="sr-only">{name}, {slideTypeLabel(slide)}.</span>
		<span class="number" aria-hidden="true">{index + 1}</span>
		{#if 'MultipleChoice' in slide}
			<McqThumbnail slide={slide.MultipleChoice} />
		{:else if 'Order' in slide}
			<OrderThumbnail slide={slide.Order} />
		{:else if 'Slider' in slide}
			<SliderThumbnail slide={slide.Slider} />
		{:else if 'Scale' in slide}
			<ScaleThumbnail slide={slide.Scale} />
		{:else if 'Poll' in slide}
			<PollThumbnail slide={slide.Poll} />
		{:else if 'Pin' in slide}
			<PinThumbnail slide={slide.Pin} />
		{:else if 'FreeText' in slide}
			<FreeTextThumbnail slide={slide.FreeText} />
		{:else if 'Brainstorm' in slide}
			<BrainstormThumbnail slide={slide.Brainstorm} />
		{:else if 'InfoSlide' in slide}
			<InfoSlideThumbnail slide={slide.InfoSlide} />
		{:else}
			<TypeAnswerThumbnail slide={slide.TypeAnswer} />
		{/if}
	</button>
</div>

<style>
	.row {
		display: flex;
		gap: 0.3em;
		box-sizing: border-box;
	}

	.meta {
		display: flex;
		flex-direction: column;
		text-align: center;
		align-items: center;
		gap: 0.1em;
		width: 1.6em;
		--icon-pad: 0.15em;
	}

	.actions {
		display: flex;
		flex-direction: column;
		/* Only there for the open question and the one pointed at */
		opacity: 0;
		transition: opacity var(--quick) var(--ease-out);
	}

	.selected .actions,
	.row:focus-within .actions {
		opacity: 1;
	}

	@media (hover: hover) {
		.row:hover .actions {
			opacity: 1;
		}
	}

	.thumb {
		position: relative;
		flex: 1;
		min-width: 0;
		min-height: 4.2em;
		padding: 0;
		appearance: none;
		background: var(--surface);
		font: inherit;
		color: inherit;
		border: none;
		border-radius: 0.5em;
		overflow: hidden;
		cursor: pointer;
	}

	@media (hover: hover) {
		.thumb:where(:hover) {
			outline: 3px solid var(--outline);
		}
	}

	.number {
		display: none;
	}

	.thumb.selected {
		outline: 3px solid var(--primary);
	}

	/* The open one is outlined already, so the keyboard's ring goes around that */
	.thumb:focus-visible {
		outline: 3px solid var(--on-surface);
	}

	@media only screen and (max-width: 900px) {
		.meta {
			display: none;
		}

		.number {
			display: inline;
		}

		.thumb {
			flex: none;
			width: 2.2em;
			height: 2.2em;
			min-height: 0;
			font-weight: 700;
			font-variant-numeric: tabular-nums;
		}
	}
</style>
