<script lang="ts">
	import { limits } from '$lib/limits';
	import * as m from '$lib/paraglide/messages.js';
	import OptionsBarLayout from '$lib/question-types/editor/OptionsBarLayout.svelte';
	import { pointsMap, timeMap } from '$lib/question-types/editor/optionMaps';
	import type { TypeAnswer } from '$lib/types';
	import OptionsField from '$lib/ui/OptionsField.svelte';
	import SectionLabel from '$lib/ui/SectionLabel.svelte';
	import Switch from '$lib/ui/Switch.svelte';
	import SportsScore from '~icons/material-symbols/sports-score';
	import TimerOutline from '~icons/material-symbols/timer-outline';

	let {
		activeSlide = $bindable()
	}: {
		activeSlide: TypeAnswer;
	} = $props();
</script>

<OptionsBarLayout>
	<OptionsField
		id="type-answer-intro"
		label={m.time_before_answers()}
		options={limits.fuiz.typeAnswer.allowedIntroduceQuestion}
		map={timeMap}
		bind:selected={activeSlide.introduce_question}
	>
		{#snippet leading()}<TimerOutline height="1em" />{/snippet}
	</OptionsField>
	<OptionsField
		id="type-answer-limit"
		label={m.time_limit()}
		options={limits.fuiz.typeAnswer.allowedTimeLimits}
		map={timeMap}
		bind:selected={activeSlide.time_limit}
	>
		{#snippet leading()}<TimerOutline height="1em" />{/snippet}
	</OptionsField>
	<OptionsField
		id="type-answer-points"
		label={m.points()}
		options={limits.fuiz.typeAnswer.allowedPointsAwarded}
		map={pointsMap}
		bind:selected={activeSlide.points_awarded}
	>
		{#snippet leading()}<SportsScore height="1em" />{/snippet}
	</OptionsField>
	<div class="case">
		<Switch bind:checked={activeSlide.case_sensitive} id="case-sensitive">
			<SectionLabel as="span">{m.case_sensitive()}</SectionLabel>
		</Switch>
	</div>
</OptionsBarLayout>

<style>
	/* A long word breaks rather than pushing the switch off the page */
	.case :global(:is(.text, .section-label)) {
		min-width: 0;
		overflow-wrap: anywhere;
		hyphens: auto;
	}

	/* Two to a row there is no room for its words in most languages */
	@media only screen and (max-width: 30em) {
		.case,
		:global(.options > .trigger:has(+ * + .case)) {
			grid-column: 1 / -1;
		}
	}
</style>
