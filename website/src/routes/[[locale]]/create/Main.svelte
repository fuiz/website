<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import type { PictureLoad } from '$lib/media/pictureLoad';
	import * as m from '$lib/paraglide/messages.js';
	import { glideOver } from '$lib/question-types/common/editor/motion';
	import { type Problem, setProblem } from '$lib/question-types/common/editor/problem';
	import { lintIssueMessage } from '$lib/question-types/common/lintMessages';
	import { editorOf } from '$lib/question-types/editor';
	import { lintSlide } from '$lib/question-types/slides';
	import { type FuizConfig, getQuestionType, type Media, type Slide } from '$lib/types';
	import { isDragged, slideBody } from './convert';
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
		else if (!isDragged(activeSlide))
			lastEditor = `${activeSlide.id} ${getQuestionType(activeSlide)}`;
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

	/** What is wrong with the slide being edited, shown with its answers */
	let problem = $derived.by((): Problem | undefined => {
		if (!activeSlide) return undefined;
		const issue = lintSlide(activeSlide);
		const text = lintIssueMessage(issue);
		if (!issue || !text || editorOf(activeSlide).showsItself?.includes(issue)) return undefined;
		return { text, inTitle: issue === 'text_too_long' && 'MultipleChoice' in activeSlide };
	});
	setProblem(() => problem);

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
		<h1 class="sr-only">{config.title || m.fuiz_title()}</h1>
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
			{const { OptionsBar } = $derived(editorOf(activeSlide))}
			<OptionsBar bind:activeSlide={(activeSlide as Record<string, any>)[getQuestionType(activeSlide)]} />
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

	@media only screen and (max-width: 900px) {
		#editor {
			flex-direction: column-reverse;
		}

		.editor-main {
			border-radius: 0;
		}
	}
</style>
