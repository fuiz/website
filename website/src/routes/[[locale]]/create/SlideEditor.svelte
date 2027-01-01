<script lang="ts">
	import { untrack } from 'svelte';
	import EmptyState from '$lib/feedback/EmptyState.svelte';
	import { type PictureLoad, setPictureSlot } from '$lib/media/pictureLoad';
	import * as m from '$lib/paraglide/messages.js';
	import { editorOf } from '$lib/question-types/editor';
	import { getQuestionType, type Media, type Slide } from '$lib/types';
	import FancyButton from '$lib/ui/FancyButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import Add from '~icons/ui/add';
	import QuestionCards from '~icons/ui/question-cards';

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
	const [first, variant] = [last, last && getQuestionType(last)];
	const slide = $derived.by(() => {
		if (selected && first && selected.id === first.id && getQuestionType(selected) === variant) {
			last = selected;
		}
		return last;
	});

	/**
	 * A picture still being read goes to the question it was picked for, whichever is open by
	 * then, and also when that has got another type or was put together anew by undoing.
	 */
	const id = first?.id ?? -1;
	setPictureSlot({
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
						<span class="add"><Add height="1.2em" width="1.2em" />{m.add_slide()}</span>
					</FancyButton>
				</div>
				{#if onundo}
					<div><QuietButton onclick={onundo}>{m.undo()}</QuietButton></div>
				{/if}
			{/snippet}
		</EmptyState>
	</div>
{:else}
	{const { SlideEditor } = $derived(editorOf(slide))}
	<SlideEditor bind:slide={(slide as Record<string, any>)[getQuestionType(slide)]} />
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
