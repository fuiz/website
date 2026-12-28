<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { flip } from 'svelte/animate';
	import { type DndEvent, dndzone } from 'svelte-dnd-action';
	import { limits } from '$lib/clientOnly';
	import ConfirmationDialog from '$lib/feedback/ConfirmationDialog.svelte';
	import Modal from '$lib/feedback/Modal.svelte';
	import * as m from '$lib/paraglide/messages.js';
	import { getTitle, type Slide } from '$lib/types';
	import IconButton from '$lib/ui/IconButton.svelte';
	import QuietButton from '$lib/ui/QuietButton.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import { isolate } from '$lib/util';
	import Add from '~icons/material-symbols/add';
	import ChevronLeft from '~icons/material-symbols/chevron-left';
	import ChevronRight from '~icons/material-symbols/chevron-right';
	import FirstPage from '~icons/material-symbols/first-page';
	import LastPage from '~icons/material-symbols/last-page';
	import { slideGroups, slideTemplates } from './slideTemplates';
	import Thumbnail from './Thumbnail.svelte';

	let {
		slides = $bindable(),
		selectedSlideIndex = $bindable()
	}: {
		slides: Slide[];
		selectedSlideIndex: number;
	} = $props();

	async function handleConsider(e: CustomEvent<DndEvent<Slide>>) {
		const id = slides.at(selectedSlideIndex)?.id ?? 0;
		slides = e.detail.items;
		const newIndex = e.detail.items.findIndex((s) => s.id === id);
		selectedSlideIndex =
			newIndex === -1
				? e.detail.items.findIndex((s) => s.id.toString().startsWith('id'))
				: newIndex;
	}

	async function handleFinalize(e: CustomEvent<DndEvent<Slide>>) {
		const id = slides.at(selectedSlideIndex)?.id ?? 0;

		slides = e.detail.items;

		if (id.toString().startsWith('id')) {
			selectedSlideIndex = e.detail.items.findIndex(
				(s) => s.id.toString() === e.detail.info.id.toString()
			);
		}
	}

	let section = $state<HTMLElement>();

	function clamp(min: number, value: number, max: number): number {
		return Math.min(max, Math.max(value, min));
	}

	async function changeSelected(newValue: number) {
		if (!section) return;

		const clamped = Math.min(Math.max(0, newValue), slides.length - 1);
		selectedSlideIndex = clamped;

		await tick();

		const selectedSlide = document.querySelector(`#slide_${clamped}`);
		if (!selectedSlide) return;

		const selectedRect = selectedSlide.getBoundingClientRect();
		const parentRect = section.getBoundingClientRect();
		section.scrollTo({
			top:
				section.scrollTop +
				clamp(selectedRect.bottom - parentRect.bottom, 0, selectedRect.y - parentRect.y),
			left:
				section.scrollLeft +
				clamp(selectedRect.right - parentRect.right, 0, selectedRect.x - parentRect.x)
		});
	}

	// A slide opened by its number may be far down the list.
	onMount(() => changeSelected(selectedSlideIndex));

	let addModal = $state<Modal>();
	let deleteDialog = $state<ConfirmationDialog>();
	let pendingDeleteIndex = $state<number | null>(null);

	/** What the slide about to go is called, once it has been given a name. */
	let pendingTitle = $derived.by(() => {
		const slide = pendingDeleteIndex === null ? undefined : slides.at(pendingDeleteIndex);
		return slide && getTitle(slide).trim();
	});

	function onDelete(index: number) {
		pendingDeleteIndex = index;
		deleteDialog?.open();
	}

	async function confirmDelete() {
		if (pendingDeleteIndex === null) return;
		const index = pendingDeleteIndex;
		pendingDeleteIndex = null;
		slides.splice(index, 1);
		if (index <= selectedSlideIndex) {
			await changeSelected(selectedSlideIndex - 1);
		}
	}

	/** Offers the kinds of question to add. */
	export function add() {
		addModal?.open();
	}

	function addSlide(create: (id: number) => Slide) {
		addModal?.close();
		// `slides` is a deeply reactive prop, so pushing is enough; no
		// `slides = slides` reassignment is needed to trigger an update.
		slides.push(create(Date.now()));
		changeSelected(slides.length - 1);
	}
</script>

<div id="sidebar" class:bare={slides.length === 0}>
	<div class="sidebar-body switched">
		<div class="slides-wrap">
			<section
				bind:this={section}
				use:dndzone={{ items: slides, flipDurationMs: 100, dropTargetStyle: {} }}
				class="slides switched"
				onconsider={handleConsider}
				onfinalize={handleFinalize}
			>
				{#each slides as slide, index (slide.id)}
					<div
						id="slide_{index}"
						class="slide-wrap"
						animate:flip={{ duration: 300 }}
					>
						<Thumbnail
							{slide}
							{index}
							selected={index === selectedSlideIndex}
							onselect={() => changeSelected(index)}
							ondelete={() => onDelete(index)}
							onduplicate={() => {
								const sameSlide = structuredClone($state.snapshot(slide));
								sameSlide.id = Date.now();
								slides.splice(index + 1, 0, sameSlide);
								slides = slides;
								changeSelected(index + 1);
							}}
						/>
					</div>
				{/each}
			</section>
		</div>
		<div id="add-button">
			<QuietButton
				disabled={slides.length >= limits.fuiz.maxSlidesCount}
				onclick={add}
			>
				<div class="add-label">
					<span>
						<Add height="1.2em" title={m.add_slide()} />
						<span class="would-be-hidden">{m.add_slide()}</span>
					</span>
				</div>
			</QuietButton>
		</div>
	</div>
	<div id="controls">
		<div>
			<IconButton alt={m.first_slide()} padding="0.2em" onclick={() => changeSelected(0)}
				><FirstPage height="1.2em" /></IconButton
			>
		</div>
		<div>
			<IconButton
				alt={m.prev_slide()}
				padding="0.2em"
				onclick={() => changeSelected(selectedSlideIndex - 1)}
				><ChevronLeft height="1.2em" /></IconButton
			>
		</div>
		<div>
			<div class="counter">
				{selectedSlideIndex + 1}
			</div>
		</div>
		<div>
			<IconButton
				alt={m.next_slide()}
				padding="0.2em"
				onclick={() => changeSelected(selectedSlideIndex + 1)}
				><ChevronRight height="1.2em" /></IconButton
			>
		</div>
		<div>
			<IconButton
				alt={m.last_slide()}
				padding="0.2em"
				onclick={() => changeSelected(slides.length - 1)}><LastPage height="1.2em" /></IconButton
			>
		</div>
	</div>
</div>

<Modal bind:this={addModal} width="min(72em, calc(100vw - 2em))">
	<h2 class="modal-title">{m.add_slide()}</h2>
	{#each slideGroups as { group, label } (group)}
		{@const templates = slideTemplates.filter((template) => template.group === group)}
		<section class="group">
			<SectionLabel as="h3" --section-label-margin="0 0 0.4em">{label()}</SectionLabel>
			<div class="slide-types">
				{#each templates as template (template.key)}
					<button
						type="button"
						class="slide-type"
						onclick={() => addSlide(template.create)}
					>
						<div class="slide-type-icon"><template.icon height="2em" width="2em" /></div>
						<div class="slide-type-body">
							<div class="slide-type-title">{template.label()}</div>
							<div class="slide-type-desc">{template.description()}</div>
						</div>
					</button>
				{/each}
			</div>
		</section>
	{/each}
</Modal>

<ConfirmationDialog
	bind:this={deleteDialog}
	title={m.delete_forever()}
	message={pendingTitle ? m.delete_quiz_message({ title: isolate(pendingTitle) }) : ''}
	confirmText={m.delete_confirm()}
	onConfirm={confirmDelete}
/>

<style>
	#sidebar {
		width: 12em;
		background: var(--surface-container-low);
		display: flex;
		flex-direction: column;
	}

	.sidebar-body {
		flex: 1;
		display: flex;
		align-items: stretch;
		justify-content: space-between;
		box-sizing: border-box;
		/* Stays beside a slide longer than the window. 5em is the bar above. */
		position: sticky;
		top: 0;
		max-height: calc(100dvh - 5em);
	}

	.slides-wrap {
		flex: 1;
		box-sizing: border-box;
	}

	.slides {
		display: flex;
		width: 0;
		min-width: 100%;
		min-height: 100%;
		gap: 0.2em;
		overflow: auto;
	}

	.slide-wrap {
		padding: 0.4em;
		box-sizing: border-box;
		height: fit-content;
	}

	.counter {
		height: 1.2em;
		aspect-ratio: 1/1;
		padding: 0.2em;
		text-align: center;
		font-weight: bold;
	}

	.switched {
		flex-direction: column;
	}

	#add-button {
		padding: 0.4em;
	}

	#controls {
		display: none;
		padding: 0.4em;

		& > div {
			background: color-mix(in srgb, currentColor 20%, transparent);
			border-radius: 0.2em;
		}
	}

	/* The slides list is a flex child that must not grow past its parent, so it
	   takes its height from the flex box rather than its content. Scoped to
	   `.slides`, since the add-slide dialog has sections of its own. */
	.slides {
		height: 0;
	}

	.add-label {
		padding: 0.2em 0.4em;
		height: 100%;
		box-sizing: border-box;
		display: grid;
		place-items: center;
		text-align: center;
		text-wrap: balance;
		line-height: 1.25;
	}

	/* In the line of the words, so when they wrap it stays beside the first. */
	.add-label > span > :global(svg) {
		vertical-align: -0.25em;
	}

	.modal-title {
		font-family: var(--alternative-font);
		margin: 0 0 0.7em;
		font-size: 1.25em;
	}

	.group + .group {
		margin-top: 1em;
	}

	.slide-types {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(16em, 100%), 1fr));
		gap: 0.4em;
	}

	.slide-type {
		appearance: none;
		font: inherit;
		color: inherit;
		text-align: start;
		background: var(--surface-container-high);
		/* Only visible in forced-colors mode, where the fill is dropped. */
		border: 1px solid transparent;
		border-radius: 0.5em;
		padding: 0.6em 0.7em;
		cursor: pointer;
		display: grid;
		grid-template-columns: 2em 1fr;
		gap: 0.8em;
		align-items: center;
		transition: background 100ms ease-out;
	}

	.slide-type:hover {
		background: color-mix(in srgb, var(--primary) 14%, var(--surface-container-high));
	}

	.slide-type:focus-visible {
		outline: 2px solid var(--primary);
		outline-offset: 1px;
	}

	.slide-type-icon {
		display: flex;
		align-items: center;
		justify-content: center;
		transition: color 100ms ease-out;
	}

	.slide-type:where(:hover, :focus-visible) .slide-type-icon {
		color: var(--primary-ink);
	}

	.slide-type-title {
		font-family: var(--alternative-font);
		font-weight: 700;
		font-size: 0.95em;
	}

	.slide-type-desc {
		font-size: 0.75em;
		opacity: 0.65;
		line-height: 1.3;
		margin-top: 0.1em;
	}

	.slide-type:where(:hover, :focus-visible) .slide-type-desc {
		opacity: 0.85;
	}

	/* On a phone the drawings say enough for every type to be in view at once. */
	@media (max-width: 36em) {
		.slide-types {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}

		.group + .group {
			margin-top: 0.7em;
		}

		.slide-type {
			grid-template-columns: minmax(0, 1fr);
			gap: 0.15em;
			align-content: center;
			padding: 0.4em 0.15em;
			/* smaller on the narrowest phones, for "Schieberegler" */
			font-size: min(0.8em, 3.7vw);
			line-height: 1.15;
			text-align: center;
			overflow-wrap: break-word;
		}

		.slide-type-desc {
			display: none;
		}
	}

	@media only screen and (max-width: 900px) {
		.sidebar-body {
			position: static;
			max-height: none;
		}

		.slides {
			height: unset;
		}

		#controls {
			display: flex;
			justify-content: center;
			align-items: center;
			gap: 0.2em;
		}

		#sidebar {
			width: unset;
			height: unset;
		}

		/* Nothing to list or go through yet: the button in the middle does it all */
		#sidebar.bare {
			display: none;
		}

		.switched {
			flex-direction: row;
		}

		.would-be-hidden {
			display: none;
		}
	}
</style>
