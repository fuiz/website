<script lang="ts">
	import type { Coming } from '$lib/client';
	import * as m from '$lib/paraglide/messages.js';
	import Spotlight from './scenes/Spotlight.svelte';

	// The `Unstarted`-phase splash: announces the upcoming question's type (and
	// points, when notable) with an intro animation.
	let { coming, pointsAwarded }: { coming: Coming; pointsAwarded: number } = $props();

	// Same labels the create sidebar uses for each slide type.
	const label = $derived.by(() => {
		switch (coming.kind) {
			case 'MultipleChoice':
				return m.multiple_choice();
			case 'TypeAnswer':
				return m.short_answer();
			case 'Order':
				return m.puzzle();
			case 'Slider':
				return m.slider();
			case 'Poll':
				return m.poll();
			case 'Scale':
				return coming.style === 'Nps' ? m.nps_scale() : m.scale();
			case 'Pin':
				return coming.scored ? m.pin_answer() : m.drop_pin();
			case 'FreeText':
				return coming.mode === 'OpenEnded' ? m.open_ended() : m.word_cloud();
			case 'Brainstorm':
				return m.brainstorm();
		}
	});

	// A one-line clarifier under the type label, where the type has a variant
	// worth naming or scoring worth setting expectations about.
	const subtext = $derived.by(() => {
		switch (coming.kind) {
			case 'MultipleChoice':
				return coming.answer_mode === 'MultipleAnswers' ? m.multiple_answers() : m.single_answer();
			case 'Pin':
				return coming.scored ? undefined : m.collect_opinions();
			case 'Poll':
			case 'Scale':
			case 'FreeText':
			case 'Brainstorm':
				return m.collect_opinions();
			default:
				return undefined;
		}
	});
</script>

<div class="announcement">
	<Spotlight
		questionType={coming.kind}
		{label}
		{subtext}
		scored={coming.kind !== 'Pin' || coming.scored}
		scaleStyle={coming.kind === 'Scale' ? coming.style : undefined}
		freeTextMode={coming.kind === 'FreeText' ? coming.mode : undefined}
		{pointsAwarded}
	/>
</div>

<style>
	.announcement {
		height: 100%;
		width: 100%;
		position: relative;
		overflow: hidden;
		color: var(--on-surface);
		/* Size container the scene scales against: full-screen on host/play,
		   thumbnail-sized in the demo grid. */
		container-type: size;
		container-name: announce;
	}
</style>
