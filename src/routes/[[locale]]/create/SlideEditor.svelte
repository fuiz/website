<script lang="ts">
	import { setContext, untrack } from 'svelte';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import { PICTURE, type PictureLoad, type PictureSlot } from '$lib/media/pictureLoad';
	import * as m from '$lib/paraglide/messages.js';
	import BrainstormSlideEditor from '$lib/question-types/brainstorm/editor/SlideEditor.svelte';
	import FreeTextSlideEditor from '$lib/question-types/free-text/editor/SlideEditor.svelte';
	import InfoSlideEditor from '$lib/question-types/info-slide/editor/SlideEditor.svelte';
	import McqSlideEditor from '$lib/question-types/mcq/editor/SlideEditor.svelte';
	import OrderSlideEditor from '$lib/question-types/order/editor/SlideEditor.svelte';
	import PinSlideEditor from '$lib/question-types/pin/editor/SlideEditor.svelte';
	import PollSlideEditor from '$lib/question-types/poll/editor/SlideEditor.svelte';
	import ScaleSlideEditor from '$lib/question-types/scale/editor/SlideEditor.svelte';
	import SliderSlideEditor from '$lib/question-types/slider/editor/SlideEditor.svelte';
	import TypeAnswerSlideEditor from '$lib/question-types/type-answer/editor/SlideEditor.svelte';
	import type { Media, Slide } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Add from '~icons/ui/add';
	import QuestionCards from '~icons/ui/question-cards';

	import { slideVariant } from './convert';

	let {
		slide: selected,
		onadd,
		onundo,
		loads,
		onpicture
	}: {
		slide: Slide | undefined;
		/** Offers the kinds of question to start with, while there are none */
		onadd: () => void;
		/** Brings back the question that was deleted, just after it was. */
		onundo?: (() => void) | undefined;
		/** The pictures being read, by the question each is for */
		loads: Map<Slide['id'], PictureLoad>;
		/** Gives a question the picture that was read for it */
		onpicture: (id: Slide['id'], media: Media) => void;
	} = $props();

	/**
	 * Every question gets an editor of its own, which stays with it, also when another one is
	 * open already and this is about to go. Undoing puts another state of it in its place.
	 */
	let last = untrack(() => selected);
	const [first, variant] = [last, last && slideVariant(last)];
	const slide = $derived.by(() => {
		if (selected && first && selected.id === first.id && slideVariant(selected) === variant) {
			last = selected;
		}
		return last;
	});

	/**
	 * A picture still being read goes to the question it was picked for, whichever is open by
	 * then, and also when that has got another type or was put together anew by undoing.
	 */
	const id = first?.id ?? -1;
	setContext<PictureSlot>(PICTURE, {
		get load() {
			return loads.get(id);
		},
		set load(load) {
			if (load) loads.set(id, load);
			else loads.delete(id);
		},
		put: (media) => onpicture(id, media)
	});
</script>

{#if slide === undefined}
	<div class="empty">
		<!-- The list, which says so otherwise, is away while there are none -->
		<EmptyState
			icon={QuestionCards}
			title={m.no_slides()}
			detail={onundo && m.question_deleted()}
		>
			{#snippet actions()}
				<div>
					<FancyButton onclick={onadd}>
						<div class="add"><Add height="1.2em" width="1.2em" />{m.add_slide()}</div>
					</FancyButton>
				</div>
				{#if onundo}
					<div><QuietButton onclick={onundo}>{m.undo()}</QuietButton></div>
				{/if}
			{/snippet}
		</EmptyState>
	</div>
{:else if 'MultipleChoice' in slide}
	<McqSlideEditor bind:slide={slide.MultipleChoice} />
{:else if 'Order' in slide}
	<OrderSlideEditor bind:slide={slide.Order} />
{:else if 'Slider' in slide}
	<SliderSlideEditor bind:slide={slide.Slider} />
{:else if 'Scale' in slide}
	<ScaleSlideEditor bind:slide={slide.Scale} />
{:else if 'Poll' in slide}
	<PollSlideEditor bind:slide={slide.Poll} />
{:else if 'Pin' in slide}
	<PinSlideEditor bind:slide={slide.Pin} />
{:else if 'FreeText' in slide}
	<FreeTextSlideEditor bind:slide={slide.FreeText} />
{:else if 'Brainstorm' in slide}
	<BrainstormSlideEditor bind:slide={slide.Brainstorm} />
{:else if 'InfoSlide' in slide}
	<InfoSlideEditor bind:slide={slide.InfoSlide} />
{:else}
	<TypeAnswerSlideEditor bind:slide={slide.TypeAnswer} />
{/if}

<style>
	.empty {
		flex: 1;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 0.8em;
		padding: 2em 1em;
		text-align: center;
	}

	.add {
		display: flex;
		align-items: center;
		gap: 0.3em;
		padding: 0.1em 0.8em;
	}
</style>
