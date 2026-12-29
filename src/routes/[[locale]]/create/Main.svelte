<script lang="ts">
	import { setContext, tick, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import type { PictureLoad } from '$lib/media/pictureLoad';
	import * as m from '$lib/paraglide/messages.js';
	import BrainstormOptionsBar from '$lib/question-types/brainstorm/editor/OptionsBar.svelte';
	import { glideOver } from '$lib/question-types/editor/motion';
	import { PROBLEM, type Problem } from '$lib/question-types/editor/problem';
	import FreeTextOptionsBar from '$lib/question-types/free-text/editor/OptionsBar.svelte';
	import InfoSlideOptionsBar from '$lib/question-types/info-slide/editor/OptionsBar.svelte';
	import { type LintIssue, lintSlide } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import McqOptionsBar from '$lib/question-types/mcq/editor/OptionsBar.svelte';
	import OrderOptionsBar from '$lib/question-types/order/editor/OptionsBar.svelte';
	import PinOptionsBar from '$lib/question-types/pin/editor/OptionsBar.svelte';
	import PollOptionsBar from '$lib/question-types/poll/editor/OptionsBar.svelte';
	import ScaleOptionsBar from '$lib/question-types/scale/editor/OptionsBar.svelte';
	import SliderOptionsBar from '$lib/question-types/slider/editor/OptionsBar.svelte';
	import TypeAnswerOptionsBar from '$lib/question-types/type-answer/editor/OptionsBar.svelte';
	import type { FuizConfig, Media, Slide } from '$lib/types';
	import { isDragged, slideBody, slideVariant } from './convert';
	import SettingsRail from './SettingsRail.svelte';
	import Sidebar from './Sidebar.svelte';
	import SlideEditor from './SlideEditor.svelte';

	let {
		config = $bindable(),
		selectedSlideIndex = $bindable(0),
		deleted,
		ondeleted,
		onundo
	}: {
		config: FuizConfig;
		selectedSlideIndex?: number;
		/** Whether a question was just deleted, and can still be brought back */
		deleted: boolean;
		ondeleted: () => Promise<void>;
		onundo: () => void;
	} = $props();

	let sidebar = $state<Sidebar>();

	/** Goes to what is wrong with a question. */
	export async function showProblem(slide: number) {
		await sidebar?.show(slide);
		await tick();
		const problem = document.querySelector<HTMLElement>('[data-problem]');
		// On a phone it can be further down than the screen reaches
		problem?.scrollIntoView({ block: 'nearest' });
		// Read out, and the keyboard goes on from there
		problem?.focus({ preventScroll: true });
	}

	/** Brings the open question into view in the list, and with `focus` the keyboard to it. */
	export async function reveal(focus = false) {
		await sidebar?.reveal(focus);
	}

	/** Offers the kinds of question to add. */
	export function add() {
		sidebar?.add();
	}

	let activeSlide = $derived(config.slides.at(selectedSlideIndex));

	/**
	 * Which editor is open: another for every question and type, and still the same one after
	 * undoing, or while the question is dragged and a stand-in marks its place in the list.
	 */
	let lastEditor = '';
	let editor = $derived.by(() => {
		if (!activeSlide) lastEditor = '';
		else if (!isDragged(activeSlide)) lastEditor = `${activeSlide.id} ${slideVariant(activeSlide)}`;
		return lastEditor;
	});

	let main = $state<HTMLElement>();

	/** What the question shows as its picture */
	let picture = $derived.by(() => {
		const media = activeSlide && slideBody(activeSlide).media;
		return media && ('Base64' in media.Image ? (media.Image.Base64.hash ?? 'some') : 'some');
	});

	let answerCount = $derived.by(() => {
		const body = activeSlide && slideBody(activeSlide);
		return body && 'answers' in body ? body.answers.length : 0;
	});

	/** What is below the answers in their list, which move by themselves */
	const BELOW_ANSWERS = '[data-answers] > :is(.answer, .answer-row) ~ :not(.answer, .answer-row)';

	// The answers move to make room for a picture, or to take that of one that goes, and what is
	// below them does so for an answer.
	let last = untrack(() => ({ editor, picture, answerCount }));
	$effect.pre(() => {
		const isSame = editor === last.editor;
		const moving =
			picture !== last.picture
				? '[data-question] > :not(:first-child)'
				: answerCount !== last.answerCount && BELOW_ANSWERS;
		last = { editor, picture, answerCount };
		if (isSame && moving && main) glideOver(main.querySelectorAll<HTMLElement>(moving));
	});

	/** Problems the slider and pin editors point out themselves, next to the setting at fault */
	const SHOWN_IN_PLACE: LintIssue[] = [
		'empty_range',
		'correct_out_of_range',
		'correct_between_stops',
		'too_many_stops',
		'no_media',
		'no_target'
	];

	/** What is wrong with the slide being edited, shown with its answers */
	let problem = $derived.by((): Problem | undefined => {
		if (!activeSlide) return undefined;
		const issue = lintSlide(activeSlide);
		const inPlace = ('Slider' in activeSlide || 'Pin' in activeSlide) && issue !== undefined;
		const text = lintIssueMessage(issue);
		if (!text || (inPlace && SHOWN_IN_PLACE.includes(issue))) return undefined;
		return { text, inTitle: issue === 'text_too_long' && 'MultipleChoice' in activeSlide };
	});
	setContext(PROBLEM, () => problem);

	/** The pictures being read, by the question each is for */
	const loads = new SvelteMap<Slide['id'], PictureLoad>();

	/** Gives a question its picture, whichever type it has by now. */
	function setPicture(id: Slide['id'], media: Media) {
		const slide = config.slides.find((slide) => slide.id === id);
		if (slide) slideBody(slide).media = media;
	}
</script>

<div id="editor">
	<Sidebar bind:this={sidebar} bind:slides={config.slides} bind:selectedSlideIndex {deleted} {ondeleted} {onundo} />
	<main class="editor-main" bind:this={main}>
		<h1>{config.title || m.fuiz_title()}</h1>
		{#key editor}
			<SlideEditor slide={activeSlide} onadd={() => sidebar?.add()} onundo={deleted ? () => sidebar?.undoDelete() : undefined} {loads} onpicture={setPicture} />
		{/key}
	</main>
	{#if activeSlide}
		<SettingsRail
			slides={config.slides}
			slide={activeSlide}
			onchangetype={() => sidebar?.changeType()}
		>
			{#if 'MultipleChoice' in activeSlide}
				<McqOptionsBar bind:activeSlide={activeSlide.MultipleChoice} />
			{:else if 'Order' in activeSlide}
				<OrderOptionsBar bind:activeSlide={activeSlide.Order} />
			{:else if 'Slider' in activeSlide}
				<SliderOptionsBar bind:activeSlide={activeSlide.Slider} />
			{:else if 'Scale' in activeSlide}
				<ScaleOptionsBar bind:activeSlide={activeSlide.Scale} />
			{:else if 'Poll' in activeSlide}
				<PollOptionsBar bind:activeSlide={activeSlide.Poll} />
			{:else if 'Pin' in activeSlide}
				<PinOptionsBar bind:activeSlide={activeSlide.Pin} />
			{:else if 'FreeText' in activeSlide}
				<FreeTextOptionsBar bind:activeSlide={activeSlide.FreeText} />
			{:else if 'Brainstorm' in activeSlide}
				<BrainstormOptionsBar bind:activeSlide={activeSlide.Brainstorm} />
			{:else if 'InfoSlide' in activeSlide}
				<InfoSlideOptionsBar bind:activeSlide={activeSlide.InfoSlide} />
			{:else}
				<TypeAnswerOptionsBar bind:activeSlide={activeSlide.TypeAnswer} />
			{/if}
		</SettingsRail>
	{/if}
</div>

<style>
	#editor {
		display: flex;
		flex: 1;
		flex-direction: row;
		align-items: stretch;
		background: var(--surface-container-low);
	}

	.editor-main {
		flex: 1;
		/* Narrower with the window, whatever width its picture has now */
		min-width: 0;
		display: flex;
		flex-direction: column;
		background: var(--surface);
		border-radius: 0.7em 0.7em 0 0;
	}

	/* The title is in a field at the top, which is no heading to those who go by them. */
	h1 {
		position: absolute;
		width: 1px;
		height: 1px;
		margin: 0;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}

	@media only screen and (max-width: 900px) {
		#editor {
			flex-direction: column-reverse;
		}

		.editor-main {
			border-radius: 0;
		}
	}
</style>
