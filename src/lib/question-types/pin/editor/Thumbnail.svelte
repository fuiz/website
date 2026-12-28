<script lang="ts">
	import * as m from '$lib/paraglide/messages.js';
	import ThumbnailLayout from '$lib/question-types/editor/ThumbnailLayout.svelte';
	import { lintPin } from '$lib/question-types/lint';
	import { lintIssueMessage } from '$lib/question-types/lintMessages';
	import type { PinSlide } from '$lib/types';
	import DropPin from '~icons/custom/slide-drop-pin';
	import PinAnswer from '~icons/custom/slide-pin-answer';

	let {
		slide
	}: {
		slide: PinSlide;
	} = $props();

	let Icon = $derived(slide.correct_area ? PinAnswer : DropPin);
	let warning = $derived(lintIssueMessage(lintPin(slide)));
</script>

<ThumbnailLayout title={slide.title} media={slide.media} {warning}>
	<div class="label">
		<Icon height="1.5em" width="1.5em" />
		{slide.correct_area ? m.pin_answer() : m.drop_pin()}
	</div>
</ThumbnailLayout>

<style>
	.label {
		display: flex;
		align-items: center;
		justify-content: center;
		gap: 0.4em;
		font-size: 0.65em;
		padding: 0.3em;
		opacity: 0.7;
	}
</style>
