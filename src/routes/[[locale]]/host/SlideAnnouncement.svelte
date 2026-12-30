<script lang="ts">
	import AnnouncementContent from '$lib/question-types/announcement/AnnouncementContent.svelte';
	import HostLayout from '$lib/question-types/host/HostLayout.svelte';
	import type { BindableGameInfo, SharedGameInfo } from '$lib/question-types/host/types';
	import type { AnswerMode, FreeTextMode, QuestionType, ScaleStyle } from '$lib/types';

	// Splash for the `Unstarted` phase: announces the upcoming question's type and
	// scoring before the question is revealed, with an intro animation.
	let {
		bindableGameInfo = $bindable(),
		gameInfo,
		questionType,
		answerMode,
		scaleStyle,
		freeTextMode,
		scored,
		pointsAwarded,
		onlock,
		onnext
	}: {
		bindableGameInfo: BindableGameInfo;
		gameInfo: SharedGameInfo;
		questionType: QuestionType;
		// Variants worth naming apart on the splash: one answer or several, agreement vs. NPS, word
		// cloud vs. open ended, and a pin answer vs. an unscored drop pin.
		answerMode?: AnswerMode;
		scaleStyle?: ScaleStyle;
		freeTextMode?: FreeTextMode;
		scored?: boolean;
		pointsAwarded: number;
		onlock?: (locked: boolean) => void;
		onnext?: () => void;
	} = $props();

	// Lift the leaving slide to a fixed overlay so it doesn't stack below the
	// incoming question in flow, with no visible change here, so the topbar stays put
	// while the announcement's pieces fly out within it (see Spotlight). Stays
	// fixed long enough to cover the pieces' flight.
	function lift(_node: HTMLElement, { duration = 240 } = {}) {
		// Behind another tab nothing moves, and the slide would still be in the way on coming back.
		if (document.hidden) return { duration: 0 };
		if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return { duration: 0 };
		return { duration };
	}
</script>

<div class="exit-wrap" out:lift|global>
	<HostLayout bind:bindableGameInfo {gameInfo} {onlock} {onnext}>
		<AnnouncementContent {questionType} {answerMode} {scaleStyle} {freeTextMode} {scored} {pointsAwarded} />
	</HostLayout>
</div>

<style>
	.exit-wrap {
		height: 100%;
	}

	/* Only the pieces fly over the question: the splash's background would hide it. By the
	   attribute it has while leaving, which goes again if the splash is wanted anew meanwhile. */
	.exit-wrap:global([inert]) {
		position: fixed;
		inset: var(--safe);
		z-index: 5;
		visibility: hidden;
		pointer-events: none;
	}

	.exit-wrap:global([inert]) :global(.announcement) {
		visibility: visible;
	}
</style>
