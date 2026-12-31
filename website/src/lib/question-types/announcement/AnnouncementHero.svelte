<script lang="ts">
	import McqHero from '$lib/question-types/mcq/shared/AnnouncementHero.svelte';
	import type { FreeTextMode, QuestionType, ScaleStyle } from '$lib/types';
	import SlideArt, { type SlideArtName } from './SlideArt.svelte';

	// Picks the splash drawing for the kind of question that's coming.
	let {
		questionType,
		/** For pin slides: whether there is a target to aim at. */
		scored = true,
		scaleStyle,
		freeTextMode
	}: {
		questionType: QuestionType;
		scored?: boolean;
		scaleStyle?: ScaleStyle;
		freeTextMode?: FreeTextMode;
	} = $props();

	let art = $derived.by((): SlideArtName | undefined => {
		switch (questionType) {
			case 'MultipleChoice':
				return undefined;
			case 'TypeAnswer':
				return 'short-answer';
			case 'Order':
				return 'ranking';
			case 'Slider':
				return 'slider';
			case 'Pin':
				return scored ? 'pin-answer' : 'drop-pin';
			case 'Poll':
				return 'poll';
			case 'Scale':
				return scaleStyle === 'Nps' ? 'nps' : 'scale';
			case 'FreeText':
				return freeTextMode === 'OpenEnded' ? 'open-ended' : 'word-cloud';
			case 'Brainstorm':
				return 'brainstorm';
			case 'InfoSlide':
				return 'info';
		}
	});
</script>

{#if art}
	<SlideArt name={art} />
{:else}
	<McqHero />
{/if}
