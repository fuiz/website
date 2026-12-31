<script lang="ts">
	import AnnouncementContent from '$lib/question-types/announcement/AnnouncementContent.svelte';
	import PlayerLayout from '$lib/question-types/player/PlayerLayout.svelte';
	import type { AnswerMode, FreeTextMode, QuestionType, ScaleStyle } from '$lib/types';

	// Splash for the `Unstarted` phase: announces the upcoming question's type and
	// scoring before the question is revealed, with an intro animation.
	let {
		name,
		score,
		questionType,
		answerMode,
		scaleStyle,
		freeTextMode,
		scored,
		pointsAwarded
	}: {
		name: string;
		score: number;
		questionType: QuestionType;
		// For multiple choice: whether players pick one or several answers.
		answerMode?: AnswerMode;
		// Variants worth naming apart on the splash: agreement vs. NPS, word
		// cloud vs. open ended, and a pin answer vs. an unscored drop pin.
		scaleStyle?: ScaleStyle;
		freeTextMode?: FreeTextMode;
		scored?: boolean;
		pointsAwarded: number;
	} = $props();

	// Lifts the leaving splash over the incoming question, which would otherwise come below it.
	// Its pieces set off (see Spotlight) and are gone at once, so nobody waits for the question.
	function lift(_node: HTMLElement, { duration = 150 } = {}) {
		// On a phone that is locked the exit would wait, and cover the question on coming back.
		if (document.hidden) return { duration: 0 };
		if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
		return {
			duration,
			css: (t: number) => `opacity: ${t};`
		};
	}
</script>

<div class="exit-wrap" out:lift|global>
	<PlayerLayout {name} {score}>
		<AnnouncementContent {questionType} {answerMode} {scaleStyle} {freeTextMode} {scored} {pointsAwarded} />
	</PlayerLayout>
</div>

<style>
	.exit-wrap {
		height: 100%;
	}

	/* Only the pieces: its background would hide the question. By the attribute it has while
	   leaving, which goes again when messages come in a burst and the splash is wanted anew. */
	.exit-wrap:global([inert]) {
		position: fixed;
		inset: var(--safe);
		z-index: 5;
		visibility: hidden;
	}

	.exit-wrap:global([inert]) :global(.announcement) {
		visibility: visible;
	}
</style>
